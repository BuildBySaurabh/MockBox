package com.mockbox.service;

import com.mockbox.config.WebhookProperties;
import com.mockbox.dto.PageResponse;
import com.mockbox.dto.ReplaySummary;
import com.mockbox.dto.WebhookDtos;
import com.mockbox.entity.WebhookEvent;
import com.mockbox.entity.WebhookOutcome;
import com.mockbox.entity.WebhookReplay;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.mapper.WebhookMapper;
import com.mockbox.outbound.DestinationPolicy;
import com.mockbox.outbound.ForwardHeaderRules;
import com.mockbox.outbound.PinnedHttpClient;
import com.mockbox.repository.WebhookEventRepository;
import com.mockbox.repository.WebhookReplayRepository;
import com.mockbox.validation.SensitiveDataRedactor;
import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import javax.net.ssl.SSLException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sends a captured request somewhere, only when a user asks. No database transaction is held open
 * while waiting for the destination.
 */
@Service
public class WebhookReplayService {

    private static final int REPLAYS_KEPT_PER_ENDPOINT = 200;

    private final WebhookEventRepository events;
    private final WebhookReplayRepository replays;
    private final TransactionTemplate transaction;
    private final WebhookMapper mapper;
    private final JsonColumns json;
    private final DestinationPolicy policy;
    private final PinnedHttpClient client;
    private final Semaphore slots = new Semaphore(4);

    public WebhookReplayService(WebhookEventRepository events, WebhookReplayRepository replays,
            TransactionTemplate transaction, WebhookMapper mapper, JsonColumns json,
            WebhookProperties properties, @Value("${server.port:8080}") int serverPort) {
        this.events = events;
        this.replays = replays;
        this.transaction = transaction;
        this.mapper = mapper;
        this.json = json;
        this.policy = new DestinationPolicy(
                DestinationPolicy.parseList(properties.replayAllowedTargets()), serverPort);
        this.client = new PinnedHttpClient(
                Duration.ofSeconds(properties.replayTimeoutSeconds()), properties.replayMaxResponseBytes());
    }

    private record Source(Long endpointId, String method, byte[] body, WebhookOutcome outcome) {}

    public WebhookDtos.ReplayDetail replay(Long eventId, WebhookDtos.ReplayInput input) {
        if (!input.confirmed()) {
            throw ApiException.invalidField("CONFIRMATION_REQUIRED", "confirmed",
                    "Replay sends a real request and must be confirmed.");
        }
        Source source = transaction.execute(status -> {
            WebhookEvent e = events.findById(eventId)
                    .orElseThrow(() -> ApiException.notFound("Webhook event", eventId));
            byte[] body = e.getBodyBase64() == null ? null : Base64.getDecoder().decode(e.getBodyBase64());
            return new Source(e.getEndpoint().getId(), e.getMethod(), body, e.getOutcome());
        });
        if (source.outcome() != WebhookOutcome.RECEIVED) {
            throw new ApiException(HttpStatus.CONFLICT, "NOT_REPLAYABLE",
                    "Rejected requests cannot be replayed because their body was not stored.");
        }

        List<PinnedHttpClient.Header> headers = input.headers().stream()
                .map(h -> new PinnedHttpClient.Header(h.name().trim(), h.value())).toList();
        ForwardHeaderRules.problemWith(headers).ifPresent(problem -> {
            throw ApiException.invalidField("INVALID_HEADERS", "headers", problem);
        });
        if (input.url().contains(SensitiveDataRedactor.REDACTED)) {
            throw ApiException.invalidField("VALIDATION_FAILED", "url",
                    "The URL contains a redacted value. Enter a real value or remove it.");
        }
        byte[] body = input.useOriginalBody() ? source.body()
                : input.body() == null || input.body().isEmpty() ? null : input.body().getBytes(StandardCharsets.UTF_8);
        DestinationPolicy.Target target;
        try {
            target = policy.check(input.url());
        } catch (DestinationPolicy.BlockedException ex) {
            throw ApiException.invalidField("DESTINATION_BLOCKED", "url", ex.getMessage());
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
            response = client.send(target, source.method(), headers, body);
        } catch (IllegalArgumentException ex) {
            throw ApiException.invalidField("VALIDATION_FAILED", "url", ex.getMessage());
        } catch (IOException ex) {
            error = describe(ex);
        } finally {
            slots.release();
        }
        long duration = (System.nanoTime() - started) / 1_000_000;
        return saveResult(eventId, source, input.url().trim(), headers, body, response, error, sentAt, duration);
    }

    public PageResponse<ReplaySummary> search(Long eventId, int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                    "page must be 0 or more and size between 1 and 100.");
        }
        var pageable = PageRequest.of(page, size);
        var result = eventId == null
                ? replays.findSummaries(pageable) : replays.findSummariesByEvent(eventId, pageable);
        return new PageResponse<>(result.getContent(), page, size, result.getTotalElements(), result.getTotalPages());
    }

    public WebhookDtos.ReplayDetail findById(Long id) {
        return transaction.execute(status -> replays.findById(id).map(mapper::replay)
                .orElseThrow(() -> ApiException.notFound("Replay", id)));
    }

    private WebhookDtos.ReplayDetail saveResult(Long eventId, Source source, String url,
            List<PinnedHttpClient.Header> headers, byte[] body, PinnedHttpClient.Response response,
            String error, Instant sentAt, long duration) {
        Map<String, List<String>> sent = new LinkedHashMap<>();
        headers.forEach(h -> sent.computeIfAbsent(h.name(), k -> new ArrayList<>()).add(h.value()));
        int query = url.indexOf('?');
        String storedUrl = query < 0 ? url
                : url.substring(0, query + 1) + SensitiveDataRedactor.redactQuery(url.substring(query + 1));

        return transaction.execute(status -> {
            WebhookEvent event = events.findById(eventId).orElse(null);
            if (event == null) {
                throw new ApiException(HttpStatus.CONFLICT, "EVENT_REMOVED",
                        "The request was sent, but the event was deleted before the result could be saved.");
            }
            WebhookReplay replay = new WebhookReplay();
            replay.setEndpoint(event.getEndpoint());
            replay.setEventId(eventId);
            replay.setMethod(source.method());
            replay.setDestinationUrl(storedUrl);
            replay.setRequestHeaders(json.write(SensitiveDataRedactor.redact(sent)));
            replay.setRequestBodyBase64(encode(body));
            replay.setResponseStatus(response == null ? null : response.status());
            replay.setResponseHeaders(json.write(response == null
                    ? Map.of() : SensitiveDataRedactor.redact(response.headers())));
            replay.setResponseBodyBase64(response == null ? null : encode(response.body()));
            replay.setResponseTruncated(response != null && response.truncated());
            replay.setErrorMessage(error);
            replay.setDurationMs(duration);
            replay.setCreatedAt(sentAt);
            replays.saveAndFlush(replay);
            replays.findIds(source.endpointId(), PageRequest.of(REPLAYS_KEPT_PER_ENDPOINT, 1)).stream()
                    .findFirst().ifPresent(max -> replays.deleteUpTo(source.endpointId(), max));
            return mapper.replay(replay);
        });
    }

    private static String encode(byte[] bytes) {
        return bytes == null || bytes.length == 0 ? null : Base64.getEncoder().encodeToString(bytes);
    }

    private static String describe(IOException ex) {
        if (ex instanceof SocketTimeoutException) {
            return "The destination did not respond in time.";
        }
        if (ex instanceof ConnectException) {
            return "Could not connect to the destination.";
        }
        if (ex instanceof SSLException) {
            return "The TLS connection or certificate check failed.";
        }
        return "The request failed before a complete response was received.";
    }
}
