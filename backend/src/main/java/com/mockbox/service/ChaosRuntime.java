package com.mockbox.service;

import com.mockbox.chaos.ChaosEngine;
import com.mockbox.entity.ChaosExecution;
import com.mockbox.entity.ChaosRule;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.ChaosExecutionRepository;
import com.mockbox.repository.ChaosRuleRepository;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

/** The request-time side of chaos: picks a fault and records what happened. All methods block. */
@Service
public class ChaosRuntime {

    private static final Logger log = LoggerFactory.getLogger(ChaosRuntime.class);
    private static final long CACHE_MS = 2_000;
    private static final int EXECUTIONS_KEPT = 2_000;

    /** A decision plus the response details the engine does not need. */
    public record Plan(ChaosEngine.Decision decision, String responseBody, Map<String, String> responseHeaders,
            boolean retryAfterHeader) {}

    private record Loaded(ChaosEngine.Rule rule, Instant activeUntil, String body,
            Map<String, String> headers, boolean retryAfter) {}

    private record Snapshot(long loadedAt, List<Loaded> rules) {}

    private final ChaosRuleRepository rules;
    private final ChaosExecutionRepository executions;
    private final SettingsService settings;
    private final JsonColumns json;
    private final TransactionTemplate transaction;
    private final ChaosEngine engine =
            new ChaosEngine(() -> ThreadLocalRandom.current().nextDouble(), System::currentTimeMillis);
    private volatile Snapshot snapshot;
    private volatile long generation;

    public ChaosRuntime(ChaosRuleRepository rules, ChaosExecutionRepository executions,
            SettingsService settings, JsonColumns json, TransactionTemplate transaction) {
        this.rules = rules;
        this.executions = executions;
        this.settings = settings;
        this.json = json;
        this.transaction = transaction;
    }

    /** Call after a committed change so kill switches take effect on the next request. */
    public synchronized void invalidate() {
        generation++;
        snapshot = null;
    }

    public void reset(long ruleId) {
        engine.reset(ruleId);
    }

    public Optional<Plan> plan(ChaosEngine.Request request) {
        Instant now = Instant.now();
        List<Loaded> live = current().stream().filter(l -> l.activeUntil().isAfter(now)).toList();
        if (live.isEmpty()) {
            return Optional.empty();
        }
        return engine.decide(live.stream().map(Loaded::rule).toList(), request).map(decision -> {
            Loaded source = live.stream().filter(l -> l.rule().id() == decision.rule().id())
                    .findFirst().orElseThrow();
            return new Plan(decision, source.body(), source.headers(), source.retryAfter());
        });
    }

    private List<Loaded> current() {
        Snapshot cached = snapshot;
        if (cached != null && System.currentTimeMillis() - cached.loadedAt() < CACHE_MS) {
            return cached.rules();
        }
        long startedAt = generation;
        boolean master = settings.get(SettingsService.CHAOS_MASTER).map(Boolean::parseBoolean).orElse(false);
        List<Loaded> loaded = !master ? List.of()
                : rules.findByEnabledTrueAndActiveUntilAfter(Instant.now()).stream().map(this::load).toList();
        synchronized (this) {
            // Do not cache a result that a concurrent kill switch has already made stale.
            if (startedAt != generation) {
                return List.of();
            }
            snapshot = new Snapshot(System.currentTimeMillis(), loaded);
        }
        return loaded;
    }

    private Loaded load(ChaosRule r) {
        var rule = new ChaosEngine.Rule(r.getId(), r.getName(), r.getTargetType(), r.getWebhookEndpointId(),
                methodSet(r.getMethods()), r.getPathPattern(), r.getHeaderName(), r.getHeaderValue(),
                r.getProbability(), r.getPriority(), r.getFaultType(), r.getLatencyMinMs(), r.getLatencyMaxMs(),
                r.getStatusCode(), r.getRateLimit(), r.getWindowSeconds(), r.isPerClient(), r.getTimeoutMs(),
                r.getTimeoutBehavior());
        return new Loaded(rule, r.getActiveUntil(), r.getResponseBody(),
                new LinkedHashMap<>(json.readStringMap(r.getResponseHeaders())), r.isRetryAfterHeader());
    }

    static Set<String> methodSet(String methods) {
        return methods.isEmpty() ? Set.of()
                : Arrays.stream(methods.split(",")).collect(Collectors.toUnmodifiableSet());
    }

    public void recordAsync(ChaosExecution execution) {
        Mono.fromRunnable(() -> transaction.executeWithoutResult(tx -> {
            executions.save(execution);
            executions.findIdsNewestFirst(PageRequest.of(EXECUTIONS_KEPT, 1)).stream().findFirst()
                    .ifPresent(executions::deleteUpTo);
        })).subscribeOn(Schedulers.boundedElastic())
                .subscribe(null, ex -> log.warn("Could not store chaos log: {}", ex.getClass().getSimpleName()));
    }
}
