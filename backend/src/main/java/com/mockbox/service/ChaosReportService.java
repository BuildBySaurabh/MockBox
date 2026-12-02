package com.mockbox.service;

import com.mockbox.chaos.ChaosEngine;
import com.mockbox.chaos.FaultType;
import com.mockbox.dto.ChaosDtos;
import com.mockbox.dto.PageResponse;
import com.mockbox.entity.ChaosExecution;
import com.mockbox.exception.ApiException;
import com.mockbox.repository.ChaosExecutionRepository;
import com.mockbox.repository.MockEndpointRepository;
import jakarta.persistence.criteria.Predicate;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read side of chaos: logs, statistics and the per-endpoint view. */
@Service
@Transactional(readOnly = true)
public class ChaosReportService {

    private static final Set<FaultType> FAILURES =
            Set.of(FaultType.ERROR, FaultType.TIMEOUT, FaultType.CONNECTION_RESET);

    public record Filter(String path, Long ruleId, FaultType fault, Integer status, Instant from, Instant to) {}

    private final ChaosExecutionRepository executions;
    private final MockEndpointRepository endpoints;
    private final ChaosRuleService rules;

    public ChaosReportService(ChaosExecutionRepository executions, MockEndpointRepository endpoints,
            ChaosRuleService rules) {
        this.executions = executions;
        this.endpoints = endpoints;
        this.rules = rules;
    }

    public PageResponse<ChaosDtos.Execution> search(Filter filter, int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                    "page must be 0 or more and size between 1 and 100.");
        }
        var result = executions.findAll(specification(filter),
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "id")));
        return new PageResponse<>(result.getContent().stream().map(ChaosReportService::toDto).toList(),
                page, size, result.getTotalElements(), result.getTotalPages());
    }

    public ChaosDtos.Execution findById(Long id) {
        return executions.findById(id).map(ChaosReportService::toDto)
                .orElseThrow(() -> ApiException.notFound("Chaos execution", id));
    }

    @Transactional
    public void clear() {
        executions.deleteAllExecutions();
    }

    /** Computed from the retained logs (the newest 2000). */
    public ChaosDtos.Stats stats() {
        List<ChaosExecution> all = executions.findAll(Sort.by(Sort.Direction.DESC, "id"));
        List<ChaosDtos.Rule> allRules = rules.findAll();
        Map<String, Long> byFault = new LinkedHashMap<>();
        for (FaultType type : FaultType.values()) {
            byFault.put(type.name(), 0L);
        }
        Map<String, Long> byStatus = new TreeMap<>();
        long failures = 0;
        long latencyTotal = 0;
        long latencyCount = 0;
        Instant firstHour = Instant.now().truncatedTo(ChronoUnit.HOURS).minus(Duration.ofHours(23));
        long[][] hours = new long[24][4]; // affected, failures, latency sum, latency count
        for (ChaosExecution e : all) {
            byFault.merge(e.getFaultType().name(), 1L, Long::sum);
            if (e.getStatusCode() != null) {
                byStatus.merge(e.getStatusCode().toString(), 1L, Long::sum);
            }
            boolean failure = FAILURES.contains(e.getFaultType());
            if (failure) {
                failures++;
            }
            if (e.getFaultType() == FaultType.LATENCY) {
                latencyTotal += e.getLatencyMs();
                latencyCount++;
            }
            long index = Duration.between(firstHour, e.getCreatedAt()).toHours();
            if (!e.getCreatedAt().isBefore(firstHour) && index < 24) {
                hours[(int) index][0]++;
                hours[(int) index][1] += failure ? 1 : 0;
                if (e.getFaultType() == FaultType.LATENCY) {
                    hours[(int) index][2] += e.getLatencyMs();
                    hours[(int) index][3]++;
                }
            }
        }
        List<ChaosDtos.Bucket> timeline = new ArrayList<>();
        for (int i = 0; i < 24; i++) {
            timeline.add(new ChaosDtos.Bucket(firstHour.plus(Duration.ofHours(i)), hours[i][0], hours[i][1],
                    hours[i][3] == 0 ? 0 : hours[i][2] / hours[i][3]));
        }
        int active = (int) allRules.stream().filter(r -> r.state().equals("ACTIVE")).count();
        return new ChaosDtos.Stats(allRules.size(), active, all.size(), failures,
                latencyCount == 0 ? 0 : latencyTotal / latencyCount, byFault.get(FaultType.RATE_LIMIT.name()),
                byFault, byStatus, timeline, all.stream().limit(10).map(ChaosReportService::toDto).toList());
    }

    /** Each mock endpoint with the rules that can match it, in evaluation order. */
    public List<ChaosDtos.EndpointRules> byEndpoint() {
        List<ChaosDtos.Rule> ordered = rules.findAll();
        List<ChaosExecution> logs = executions.findAll(Sort.by(Sort.Direction.DESC, "id"));
        return endpoints.findAll().stream().map(endpoint -> {
            String method = endpoint.getMethod().name();
            List<ChaosDtos.Rule> matching = ordered.stream().filter(rule -> {
                var config = rule.config();
                return ChaosEngine.MOCK.equals(config.targetType())
                        && (config.methods().isEmpty() || config.methods().contains(method))
                        && ChaosEngine.pathMatches(config.pathPattern(), endpoint.getPath());
            }).toList();
            List<ChaosExecution> mine = logs.stream().filter(log -> log.getMethod().equals(method)
                    && log.getPath().equals("/mock" + endpoint.getPath())).toList();
            return new ChaosDtos.EndpointRules(endpoint.getId(), endpoint.getName(), method, endpoint.getPath(),
                    matching, mine.size(), mine.isEmpty() ? null : mine.get(0).getCreatedAt());
        }).sorted(Comparator.comparing(ChaosDtos.EndpointRules::path)).toList();
    }

    private static ChaosDtos.Execution toDto(ChaosExecution e) {
        return new ChaosDtos.Execution(e.getId(), e.getRequestId(), e.getRuleId(), e.getRuleName(),
                e.getFaultType(), e.getTargetType(), e.getMethod(), e.getPath(), e.getOriginalBehavior(),
                e.getInjectedBehavior(), e.getLatencyMs(), e.getStatusCode(), e.getResult(), e.getCreatedAt());
    }

    private static Specification<ChaosExecution> specification(Filter filter) {
        return (root, query, builder) -> {
            List<Predicate> where = new ArrayList<>();
            if (filter.path() != null && !filter.path().isBlank()) {
                String like = "%" + filter.path().toLowerCase(Locale.ROOT)
                        .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                where.add(builder.like(builder.lower(root.get("path")), like, '!'));
            }
            if (filter.ruleId() != null) {
                where.add(builder.equal(root.get("ruleId"), filter.ruleId()));
            }
            if (filter.fault() != null) {
                where.add(builder.equal(root.get("faultType"), filter.fault()));
            }
            if (filter.status() != null) {
                where.add(builder.equal(root.get("statusCode"), filter.status()));
            }
            if (filter.from() != null) {
                where.add(builder.greaterThanOrEqualTo(root.get("createdAt"), filter.from()));
            }
            if (filter.to() != null) {
                where.add(builder.lessThan(root.get("createdAt"), filter.to()));
            }
            return builder.and(where.toArray(Predicate[]::new));
        };
    }
}
