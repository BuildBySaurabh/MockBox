package com.mockbox.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.mockbox.config.WebhookProperties;
import com.mockbox.dto.EnvironmentDtos;
import com.mockbox.dto.PageResponse;
import com.mockbox.dto.RecordingDtos;
import com.mockbox.entity.RecordedEntry;
import com.mockbox.entity.TrafficReplay;
import com.mockbox.env.Variables;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.outbound.DestinationPolicy;
import com.mockbox.outbound.ForwardHeaderRules;
import com.mockbox.outbound.PayloadText;
import com.mockbox.outbound.PinnedHttpClient;
import com.mockbox.repository.RecordedEntryRepository;
import com.mockbox.repository.TrafficReplayRepository;
import com.mockbox.traffic.LocalMockTarget;
import com.mockbox.traffic.Masking;
import com.mockbox.traffic.ResponseDiff;
import com.mockbox.validation.SensitiveDataRedactor;
import jakarta.persistence.criteria.Predicate;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.StringJoiner;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Replays one recorded request per call, only on explicit confirmation. Sequences are driven by
 * the caller, so they can be stopped between requests.
 */
@Service
public class TrafficReplayService {

    private static final int KEPT_PER_SESSION = 2_000;

    private record Recorded(long id, long sessionId, String method, String path, Map<String, List<String>> query,
            Map<String, List<String>> headers, String body) {}

    private record Destination(DestinationPolicy.Target target, String url, String label,
            EnvironmentService.Resolved environment) {}

    private final RecordedEntryRepository entries;
    private final TrafficReplayRepository replays;
    private final EnvironmentService environments;
    private final TransactionTemplate transaction;
    private final JsonColumns json;
    private final ObjectMapper prettyMapper;
    private final DestinationPolicy policy;
    private final PinnedHttpClient client;
    private final int serverPort;
    private final org.springframework.core.env.Environment springEnvironment;
    private final Semaphore slots = new Semaphore(4);

    public TrafficReplayService(RecordedEntryRepository entries, TrafficReplayRepository replays,
            EnvironmentService environments, TransactionTemplate transaction, JsonColumns json,
            ObjectMapper objectMapper, WebhookProperties properties, @Value("${server.port:8080}") int configuredPort,
            org.springframework.core.env.Environment springEnvironment) {
        this.entries = entries;
        this.replays = replays;
        this.environments = environments;
        this.transaction = transaction;
        this.json = json;
        this.prettyMapper = objectMapper.copy()
                .enable(SerializationFeature.INDENT_OUTPUT)
                .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS);
        // With server.port=0 (tests) the real port is only published after startup.
        this.serverPort = configuredPort;
        this.springEnvironment = springEnvironment;
        this.policy = new DestinationPolicy(
                DestinationPolicy.parseList(properties.replayAllowedTargets()), configuredPort);
        this.client = new PinnedHttpClient(
                Duration.ofSeconds(properties.replayTimeoutSeconds()), properties.replayMaxResponseBytes());
    }

    private int localPort() {
        return springEnvironment.getProperty("local.server.port", Integer.class, serverPort);
    }

    public RecordingDtos.Comparison replay(Long entryId, RecordingDtos.ReplayInput input) {
        if (!input.confirmed()) {
            throw ApiException.invalidField("CONFIRMATION_REQUIRED", "confirmed",
                    "Replay sends a real request and must be confirmed.");
        }
        Recorded recorded = transaction.execute(tx -> {
            RecordedEntry e = requireEntry(entryId);
            return new Recorded(e.getId(), e.getSessionId(), e.getMethod(), e.getPath(),
                    json.readMultiMap(e.getQueryParameters()), json.readMultiMap(e.getRequestHeaders()),
                    e.getRequestBody());
        });
        List<String> notes = new ArrayList<>();
        Destination destination = destination(input, recorded, notes);
        Map<String, String> values = destination.environment() == null
                ? Map.of() : destination.environment().values();
        List<String> secrets = destination.environment() == null
                ? List.of() : destination.environment().secrets();

        List<PinnedHttpClient.Header> headers = headers(input, recorded, values, notes);
        if (destination.environment() != null) {
            for (PinnedHttpClient.Header extra : destination.environment().headers()) {
                headers.removeIf(h -> h.name().equalsIgnoreCase(extra.name()));
                headers.add(extra);
            }
        }
        ForwardHeaderRules.problemWith(headers).ifPresent(problem -> {
            throw ApiException.invalidField("INVALID_HEADERS", "headers", problem);
        });
        // Variables are expanded only in text the user typed, never in recorded payloads.
        String body = input.body() == null ? recorded.body() : resolve(input.body(), values, "body");
        if (input.body() == null && body != null && body.contains(SensitiveDataRedactor.REDACTED)) {
            notes.add("The recorded body contains masked values, which were sent as [REDACTED].");
        }

        if (!slots.tryAcquire()) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "REPLAY_BUSY",
                    "Several replays are already running. Try again shortly.");
        }
        PinnedHttpClient.Response response = null;
        String error = null;
        Instant sentAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        long started = System.nanoTime();
        try {
            response = client.send(destination.target(), recorded.method(), headers,
                    body == null || body.isEmpty() ? null : body.getBytes(StandardCharsets.UTF_8));
        } catch (IllegalArgumentException ex) {
            throw ApiException.invalidField("VALIDATION_FAILED", "url", Masking.scrub(ex.getMessage(), secrets));
        } catch (IOException ex) {
            error = "The request failed: " + ex.getClass().getSimpleName() + ".";
        } finally {
            slots.release();
        }
        long duration = (System.nanoTime() - started) / 1_000_000;

        TrafficReplay replay = new TrafficReplay();
        replay.setEntryId(recorded.id());
        replay.setSessionId(recorded.sessionId());
        replay.setRunId(input.runId() == null || input.runId().isBlank() ? UUID.randomUUID().toString() : input.runId());
        replay.setTargetLabel(cut(destination.label(), 200));
        replay.setUrl(cut(maskUrl(Masking.scrub(destination.url(), secrets)), 8192));
        Map<String, List<String>> sent = new LinkedHashMap<>();
        headers.forEach(h -> sent.computeIfAbsent(h.name(), k -> new ArrayList<>())
                .add(Masking.scrub(h.value(), secrets)));
        replay.setRequestHeaders(json.write(SensitiveDataRedactor.redact(sent)));
        replay.setRequestBody(Masking.scrub(body, secrets));
        replay.setResponseStatus(response == null ? null : response.status());
        Map<String, List<String>> received = new LinkedHashMap<>();
        if (response != null) {
            response.headers().forEach((name, list) -> received.put(name,
                    list.stream().map(v -> Masking.scrub(v, secrets)).toList()));
        }
        replay.setResponseHeaders(json.write(SensitiveDataRedactor.redact(received)));
        if (response != null && response.body().length > 0) {
            replay.setResponseBody(PayloadText.decode(response.body())
                    .map(text -> cut(Masking.scrub(text, secrets), 600_000))
                    .orElse("[" + response.body().length + " bytes of binary data]"));
        }
        replay.setResponseTruncated(response != null && response.truncated());
        replay.setErrorMessage(error);
        replay.setNotes(notes.isEmpty() ? null : cut(String.join(" ", notes), 2000));
        replay.setDurationMs(duration);
        replay.setCreatedAt(sentAt);

        return transaction.execute(tx -> {
            RecordedEntry entry = requireEntry(entryId);
            replays.saveAndFlush(replay);
            replays.findIds(recorded.sessionId(), PageRequest.of(KEPT_PER_SESSION, 1)).stream().findFirst()
                    .ifPresent(max -> replays.deleteUpTo(recorded.sessionId(), max));
            return compare(replay, entry);
        });
    }

    public PageResponse<RecordingDtos.ReplaySummary> search(Long sessionId, Long entryId, String runId,
            int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                    "page must be 0 or more and size between 1 and 100.");
        }
        Specification<TrafficReplay> spec = (root, query, builder) -> {
            List<Predicate> where = new ArrayList<>();
            if (sessionId != null) {
                where.add(builder.equal(root.get("sessionId"), sessionId));
            }
            if (entryId != null) {
                where.add(builder.equal(root.get("entryId"), entryId));
            }
            if (runId != null && !runId.isBlank()) {
                where.add(builder.equal(root.get("runId"), runId));
            }
            return builder.and(where.toArray(Predicate[]::new));
        };
        return transaction.execute(tx -> {
            var result = replays.findAll(spec, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "id")));
            return new PageResponse<>(result.getContent().stream()
                    .map(r -> summary(r, requireEntry(r.getEntryId()))).toList(),
                    page, size, result.getTotalElements(), result.getTotalPages());
        });
    }

    public RecordingDtos.Comparison findById(Long id) {
        return transaction.execute(tx -> {
            TrafficReplay r = replays.findById(id).orElseThrow(() -> ApiException.notFound("Replay", id));
            return compare(r, requireEntry(r.getEntryId()));
        });
    }

    private Destination destination(RecordingDtos.ReplayInput input, Recorded recorded, List<String> notes) {
        String query = query(recorded.query(), notes);
        String kind = input.target().toUpperCase(Locale.ROOT);
        if (kind.equals("LOCAL_MOCKS")) {
            try {
                DestinationPolicy.Target target = LocalMockTarget.of(localPort(), recorded.path(), query);
                return new Destination(target, target.uri().toString(), "Local mocks", null);
            } catch (IllegalArgumentException ex) {
                throw ApiException.invalidField("DESTINATION_BLOCKED", "target", ex.getMessage());
            }
        }
        EnvironmentService.Resolved environment = null;
        String base;
        String label;
        if (kind.equals("ENVIRONMENT")) {
            if (input.environmentId() == null) {
                throw ApiException.invalidField("VALIDATION_FAILED", "environmentId", "Choose an environment.");
            }
            environment = environments.resolve(input.environmentId());
            base = environment.baseUrl();
            label = environment.name();
        } else if (kind.equals("URL") && input.baseUrl() != null && !input.baseUrl().isBlank()) {
            base = input.baseUrl().trim();
            label = "Custom URL";
        } else {
            throw ApiException.invalidField("VALIDATION_FAILED", "baseUrl", "Choose a target and enter a base URL.");
        }
        if (base.contains("?") || base.contains("#")) {
            throw ApiException.invalidField("VALIDATION_FAILED", "baseUrl", "A base URL cannot have a query.");
        }
        String url = base.replaceAll("/+$", "") + recorded.path() + (query.isEmpty() ? "" : "?" + query);
        try {
            return new Destination(policy.check(url), url, label, environment);
        } catch (DestinationPolicy.BlockedException ex) {
            // The message may quote the URL, which can contain a secret variable.
            String message = environment == null
                    ? ex.getMessage() : Masking.scrub(ex.getMessage(), environment.secrets());
            throw ApiException.invalidField("DESTINATION_BLOCKED", "baseUrl", message);
        }
    }

    private static String query(Map<String, List<String>> parameters, List<String> notes) {
        StringJoiner joined = new StringJoiner("&");
        parameters.forEach((name, values) -> values.forEach(value -> {
            if (SensitiveDataRedactor.REDACTED.equals(value)) {
                notes.add("Query parameter \"" + name + "\" was masked, so it was left out.");
            } else {
                joined.add(URLEncoder.encode(name, StandardCharsets.UTF_8) + "="
                        + URLEncoder.encode(value, StandardCharsets.UTF_8));
            }
        }));
        return joined.toString();
    }

    private static List<PinnedHttpClient.Header> headers(RecordingDtos.ReplayInput input, Recorded recorded,
            Map<String, String> values, List<String> notes) {
        List<PinnedHttpClient.Header> result = new ArrayList<>();
        if (input.headers() != null) {
            for (EnvironmentDtos.Header h : input.headers()) {
                result.add(new PinnedHttpClient.Header(h.name().trim(), resolve(h.value(), values, "headers")));
            }
            return result;
        }
        recorded.headers().forEach((name, list) -> {
            String lower = name.toLowerCase(Locale.ROOT);
            if (ForwardHeaderRules.isManaged(name) || lower.startsWith("x-forwarded-") || lower.equals("forwarded")
                    || lower.equals("x-mockbox-token")) {
                return;
            }
            if (list.contains(SensitiveDataRedactor.REDACTED)) {
                notes.add("Header \"" + name + "\" was masked, so it was left out.");
                return;
            }
            list.forEach(value -> result.add(new PinnedHttpClient.Header(name, value)));
        });
        return result;
    }

    private static String resolve(String text, Map<String, String> values, String field) {
        try {
            return Variables.resolve(text, values);
        } catch (IllegalArgumentException ex) {
            throw ApiException.invalidField("VALIDATION_FAILED", field, ex.getMessage());
        }
    }

    private static String maskUrl(String url) {
        int query = url.indexOf('?');
        return query < 0 ? url
                : url.substring(0, query + 1) + SensitiveDataRedactor.redactQuery(url.substring(query + 1));
    }

    private RecordedEntry requireEntry(Long id) {
        return entries.findById(id).orElseThrow(() -> ApiException.notFound("Recorded request", id));
    }

    private static RecordingDtos.ReplaySummary summary(TrafficReplay r, RecordedEntry original) {
        return new RecordingDtos.ReplaySummary(r.getId(), r.getEntryId(), r.getSessionId(), r.getRunId(),
                r.getTargetLabel(), r.getUrl(), original.getResponseStatus(), r.getResponseStatus(),
                r.getErrorMessage(), original.getDurationMs(), r.getDurationMs(), r.getCreatedAt());
    }

    private RecordingDtos.Comparison compare(TrafficReplay r, RecordedEntry original) {
        Map<String, List<String>> originalHeaders = new LinkedHashMap<>();
        json.readStringMap(original.getResponseHeaders()).forEach((k, v) -> originalHeaders.put(k, List.of(v)));
        Map<String, List<String>> replayHeaders = json.readMultiMap(r.getResponseHeaders());
        String before = pretty(original.getResponseBody());
        String after = pretty(r.getResponseBody());
        boolean answered = r.getResponseStatus() != null;
        return new RecordingDtos.Comparison(summary(r, original), json.readMultiMap(r.getRequestHeaders()),
                r.getRequestBody(),
                new RecordingDtos.Side(original.getResponseStatus(), originalHeaders, before,
                        original.getDurationMs()),
                new RecordingDtos.Side(r.getResponseStatus(), replayHeaders, after, r.getDurationMs()),
                answered && r.getResponseStatus() == original.getResponseStatus(),
                answered ? ResponseDiff.headers(originalHeaders, replayHeaders) : List.of(),
                ResponseDiff.body(before, after), r.isResponseTruncated(), r.getNotes());
    }

    /** JSON is re-indented with sorted keys, so formatting and key order are not reported. */
    private String pretty(String body) {
        if (body == null) {
            return "";
        }
        try {
            return prettyMapper.writeValueAsString(prettyMapper.readValue(body, Object.class));
        } catch (JsonProcessingException ex) {
            return body;
        }
    }

    private static String cut(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
