package com.mockbox.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mockbox.dto.PageResponse;
import com.mockbox.dto.RecordingDtos;
import com.mockbox.entity.RecordedEntry;
import com.mockbox.entity.RecordingSession;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.MockEndpointRepository;
import com.mockbox.repository.RecordedEntryRepository;
import com.mockbox.repository.RecordingSessionRepository;
import com.mockbox.traffic.Masking;
import com.mockbox.validation.SensitiveDataRedactor;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** Records /mock/** traffic into named sessions. Only one session can be open at a time. */
@Service
@Transactional
public class RecordingService {

    public static final int MAX_ENTRIES = 1_000;
    private static final Set<String> OPEN = Set.of("RECORDING", "PAUSED");

    public record Filter(String path, String method, Integer status, Instant from, Instant to) {}

    private final RecordingSessionRepository sessions;
    private final RecordedEntryRepository entries;
    private final MockEndpointRepository endpoints;
    private final EnvironmentService environments;
    private final JsonColumns json;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transaction;

    public RecordingService(RecordingSessionRepository sessions, RecordedEntryRepository entries,
            MockEndpointRepository endpoints, EnvironmentService environments, JsonColumns json,
            ObjectMapper objectMapper, TransactionTemplate transaction) {
        this.transaction = transaction;
        this.sessions = sessions;
        this.entries = entries;
        this.endpoints = endpoints;
        this.environments = environments;
        this.json = json;
        this.objectMapper = objectMapper;
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public synchronized RecordingDtos.Session start(RecordingDtos.StartInput input) {
        // The commit happens inside the lock, so two sessions cannot be started at once.
        return transaction.execute(status -> create(input));
    }

    private RecordingDtos.Session create(RecordingDtos.StartInput input) {
        if (sessions.findFirstByStatusInOrderByIdDesc(OPEN).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "RECORDING_IN_PROGRESS",
                    "Stop the current recording first.");
        }
        RecordingSession session = new RecordingSession();
        session.setName(input.name().trim());
        session.setStatus("RECORDING");
        session.setMaskBodyFields(input.maskBodyFields());
        session.setIncludeBodies(input.includeBodies());
        session.setEnvironmentName(environments.activeName());
        session.setCreatedAt(now());
        return toDto(sessions.saveAndFlush(session));
    }

    public RecordingDtos.Session pause(Long id) {
        return transition(id, "RECORDING", "PAUSED");
    }

    public RecordingDtos.Session resume(Long id) {
        return transition(id, "PAUSED", "RECORDING");
    }

    public RecordingDtos.Session stop(Long id) {
        RecordingSession session = require(id);
        if (!OPEN.contains(session.getStatus())) {
            throw conflict("This recording has already stopped.");
        }
        session.setStatus("STOPPED");
        session.setStoppedAt(now());
        return toDto(sessions.saveAndFlush(session));
    }

    private RecordingDtos.Session transition(Long id, String from, String to) {
        RecordingSession session = require(id);
        if (!session.getStatus().equals(from)) {
            throw conflict("The recording is " + session.getStatus().toLowerCase(Locale.ROOT) + ".");
        }
        session.setStatus(to);
        return toDto(sessions.saveAndFlush(session));
    }

    /** Called from the capture pool for every mock request. */
    public void record(CapturedRequest captured) {
        RecordingSession session = sessions.findFirstByStatusInOrderByIdDesc(OPEN)
                .filter(s -> s.getStatus().equals("RECORDING"))
                // A request received before recording started is not part of it.
                .filter(s -> !captured.receivedAt().isBefore(s.getCreatedAt()))
                .orElse(null);
        if (session == null) {
            return;
        }
        if (session.getEntryCount() >= MAX_ENTRIES) {
            sessions.countDropped(session.getId());
            return;
        }
        RecordedEntry entry = new RecordedEntry();
        entry.setSessionId(session.getId());
        entry.setEndpointId(captured.endpointId());
        if (captured.endpointId() != null) {
            endpoints.findById(captured.endpointId()).ifPresent(e -> entry.setEndpointName(e.getName()));
        }
        entry.setMethod(cut(captured.method(), 16));
        entry.setPath(cut(captured.path(), 2048));
        entry.setQueryParameters(json.write(SensitiveDataRedactor.redact(captured.queryParameters())));
        entry.setRequestHeaders(json.write(SensitiveDataRedactor.redact(captured.headers())));
        String requestType = captured.headers().entrySet().stream()
                .filter(h -> h.getKey().equalsIgnoreCase("content-type"))
                .flatMap(h -> h.getValue().stream()).findFirst().orElse("");
        entry.setRequestBody(body(session, captured.body(), requestType, 1_048_576));
        entry.setResponseStatus(captured.responseStatus());
        Map<String, String> responseHeaders = new LinkedHashMap<>();
        captured.responseHeaders().forEach((name, value) -> responseHeaders.put(name,
                SensitiveDataRedactor.isSensitive(name) ? SensitiveDataRedactor.REDACTED : value));
        entry.setResponseHeaders(json.write(responseHeaders));
        entry.setResponseBody(body(session, captured.responseBody(), "application/json", 262_144));
        entry.setDurationMs(captured.responseTimeMs());
        entry.setRecordedAt(captured.receivedAt().truncatedTo(ChronoUnit.MICROS));
        entries.save(entry);
        sessions.countEntry(session.getId());
    }

    private String body(RecordingSession session, String body, String contentType, int max) {
        if (body == null || !session.isIncludeBodies()) {
            return null;
        }
        String result = body.replace('\u0000', '�');
        if (session.isMaskBodyFields()) {
            if (contentType.toLowerCase(Locale.ROOT).startsWith("application/x-www-form-urlencoded")) {
                result = Masking.maskForm(result);
            } else {
                try {
                    Object tree = objectMapper.readValue(result, Object.class);
                    Object masked = Masking.maskTree(tree);
                    // Keep the original formatting when nothing needed masking.
                    if (!java.util.Objects.equals(tree, masked)) {
                        result = json.write(masked);
                    }
                } catch (JsonProcessingException ex) {
                    // Not JSON: stored as it is. The UI explains this limit.
                }
            }
        }
        return cut(result, max);
    }

    @Transactional(readOnly = true)
    public List<RecordingDtos.Session> findAll() {
        return sessions.findAllByOrderByIdDesc().stream().map(RecordingService::toDto).toList();
    }

    @Transactional(readOnly = true)
    public RecordingDtos.Session findById(Long id) {
        return toDto(require(id));
    }

    @Transactional(readOnly = true)
    public PageResponse<RecordingDtos.EntrySummary> search(Long sessionId, Filter filter, int page, int size) {
        require(sessionId);
        if (page < 0 || size < 1 || size > 100) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                    "page must be 0 or more and size between 1 and 100.");
        }
        var result = entries.findAll(specification(sessionId, filter),
                PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "id")));
        return new PageResponse<>(result.getContent().stream().map(RecordingService::summary).toList(),
                page, size, result.getTotalElements(), result.getTotalPages());
    }

    /** Ids in recorded order, so a whole session can be replayed. */
    @Transactional(readOnly = true)
    public List<Long> entryIds(Long sessionId) {
        require(sessionId);
        return entries.findBySessionIdOrderByIdAsc(sessionId).stream().map(RecordedEntry::getId).toList();
    }

    @Transactional(readOnly = true)
    public RecordingDtos.Entry entry(Long id) {
        RecordedEntry e = entries.findById(id).orElseThrow(() -> ApiException.notFound("Recorded request", id));
        return new RecordingDtos.Entry(summary(e), json.readMultiMap(e.getQueryParameters()),
                json.readMultiMap(e.getRequestHeaders()), e.getRequestBody(),
                json.readStringMap(e.getResponseHeaders()), e.getResponseBody());
    }

    @Transactional(readOnly = true)
    public RecordingDtos.SessionExport export(Long id) {
        RecordingSession session = require(id);
        List<RecordingDtos.ExportedEntry> exported = entries.findBySessionIdOrderByIdAsc(id).stream()
                .map(e -> new RecordingDtos.ExportedEntry(e.getMethod(), e.getPath(),
                        json.readMultiMap(e.getQueryParameters()), json.readMultiMap(e.getRequestHeaders()),
                        e.getRequestBody(), e.getResponseStatus(), json.readStringMap(e.getResponseHeaders()),
                        e.getResponseBody(), e.getDurationMs(), e.getRecordedAt()))
                .toList();
        return new RecordingDtos.SessionExport("mockbox-session/1", session.getName(),
                session.getEnvironmentName(), Instant.now(), exported);
    }

    /** Entries and their replays are removed by the database cascade. */
    public void delete(Long id) {
        sessions.delete(require(id));
    }

    private RecordingSession require(Long id) {
        return sessions.findById(id).orElseThrow(() -> ApiException.notFound("Recording", id));
    }

    private static Specification<RecordedEntry> specification(Long sessionId, Filter filter) {
        return (root, query, builder) -> {
            List<Predicate> where = new ArrayList<>();
            where.add(builder.equal(root.get("sessionId"), sessionId));
            if (filter.path() != null && !filter.path().isBlank()) {
                String like = "%" + filter.path().toLowerCase(Locale.ROOT)
                        .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                where.add(builder.like(builder.lower(root.get("path")), like, '!'));
            }
            if (filter.method() != null && !filter.method().isBlank()) {
                where.add(builder.equal(root.get("method"), filter.method().toUpperCase(Locale.ROOT)));
            }
            if (filter.status() != null) {
                where.add(builder.equal(root.get("responseStatus"), filter.status()));
            }
            if (filter.from() != null) {
                where.add(builder.greaterThanOrEqualTo(root.get("recordedAt"), filter.from()));
            }
            if (filter.to() != null) {
                where.add(builder.lessThan(root.get("recordedAt"), filter.to()));
            }
            return builder.and(where.toArray(Predicate[]::new));
        };
    }

    private static RecordingDtos.EntrySummary summary(RecordedEntry e) {
        return new RecordingDtos.EntrySummary(e.getId(), e.getSessionId(), e.getMethod(), e.getPath(),
                e.getEndpointName(), e.getResponseStatus(), e.getDurationMs(), e.getRecordedAt());
    }

    private static RecordingDtos.Session toDto(RecordingSession s) {
        return new RecordingDtos.Session(s.getId(), s.getName(), s.getStatus(), s.isMaskBodyFields(),
                s.isIncludeBodies(), s.getEnvironmentName(), s.getEntryCount(), s.getDroppedCount(),
                s.getCreatedAt(), s.getStoppedAt());
    }

    private static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, "INVALID_RECORDING_STATE", message);
    }

    private static String cut(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }

    private static Instant now() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }
}
