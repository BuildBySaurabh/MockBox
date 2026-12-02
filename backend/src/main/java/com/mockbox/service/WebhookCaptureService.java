package com.mockbox.service;

import com.mockbox.entity.WebhookEndpoint;
import com.mockbox.entity.WebhookEvent;
import com.mockbox.entity.WebhookOutcome;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.WebhookEndpointRepository;
import com.mockbox.repository.WebhookEventRepository;
import com.mockbox.validation.SensitiveDataRedactor;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Base64;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Stores incoming webhooks and enforces retention. All methods block. */
@Service
public class WebhookCaptureService {

    /** Rejected deliveries have their own small quota so they cannot push out real events. */
    static final int REJECTED_KEPT = 50;

    private static final Set<WebhookOutcome> ACCEPTED = EnumSet.of(WebhookOutcome.RECEIVED);
    private static final Set<WebhookOutcome> REJECTED = EnumSet.complementOf(EnumSet.of(WebhookOutcome.RECEIVED));

    /** What the inbox needs to judge a request, detached from the persistence context. */
    public record Target(Long id, Set<String> methods, boolean enabled, Instant expiresAt, String secretHash) {}

    public record Incoming(
            String method, String requestUrl, Map<String, List<String>> queryParameters,
            Map<String, List<String>> headers, String contentType, String sourceIp, byte[] body, long bodySize,
            WebhookOutcome outcome, int responseStatus, Instant receivedAt, long startedNanos) {}

    private final WebhookEndpointRepository endpoints;
    private final WebhookEventRepository events;
    private final JsonColumns json;

    public WebhookCaptureService(WebhookEndpointRepository endpoints, WebhookEventRepository events,
            JsonColumns json) {
        this.endpoints = endpoints;
        this.events = events;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Optional<Target> findTarget(String publicId) {
        return endpoints.findByPublicId(publicId).map(e -> new Target(e.getId(),
                Set.copyOf(Arrays.asList(e.getAllowedMethods().split(","))), e.isEnabled(), e.getExpiresAt(),
                e.getSecretHash()));
    }

    /**
     * Saves the event and returns its id. {@code responseBodyForId} builds the reply that is sent
     * to the caller, so the stored response matches it exactly.
     */
    @Transactional
    public Saved save(Long endpointId, Incoming in, java.util.function.LongFunction<String> responseBodyForId) {
        WebhookEndpoint endpoint = endpoints.findById(endpointId).orElseThrow();
        WebhookEvent event = new WebhookEvent();
        event.setEndpoint(endpoint);
        event.setMethod(limit(in.method(), 16));
        event.setRequestUrl(limit(in.requestUrl(), 16384));
        event.setQueryParameters(json.write(SensitiveDataRedactor.redact(in.queryParameters())));
        event.setRequestHeaders(json.write(SensitiveDataRedactor.redact(in.headers())));
        event.setContentType(in.contentType() == null ? null : limit(in.contentType(), 512));
        event.setSourceIp(in.sourceIp());
        event.setBodyBase64(in.body() == null || in.body().length == 0
                ? null : Base64.getEncoder().encodeToString(in.body()));
        event.setBodySize(in.bodySize());
        event.setOutcome(in.outcome());
        event.setResponseStatus(in.responseStatus());
        event.setResponseBody("");
        event.setDurationMs((System.nanoTime() - in.startedNanos()) / 1_000_000);
        event.setReceivedAt(in.receivedAt().truncatedTo(ChronoUnit.MICROS));
        events.saveAndFlush(event);

        String responseBody = responseBodyForId.apply(event.getId());
        event.setResponseBody(limit(responseBody, 2000));
        events.flush();

        endpoints.markReceived(endpointId, event.getReceivedAt());
        boolean accepted = in.outcome() == WebhookOutcome.RECEIVED;
        prune(endpointId, accepted ? ACCEPTED : REJECTED,
                accepted ? endpoint.getRetentionMaxEvents() : REJECTED_KEPT);
        if (endpoint.getRetentionDays() != null) {
            events.deleteOlderThan(endpointId, Instant.now().minus(Duration.ofDays(endpoint.getRetentionDays())));
        }
        return new Saved(event.getId(), responseBody);
    }

    public record Saved(long eventId, String responseBody) {}

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 60_000)
    @Transactional
    public void removeExpiredEvents() {
        endpoints.findByRetentionDaysIsNotNull().forEach(e ->
                events.deleteOlderThan(e.getId(), Instant.now().minus(Duration.ofDays(e.getRetentionDays()))));
    }

    private void prune(Long endpointId, Set<WebhookOutcome> outcomes, int keep) {
        // The first id past the quota (offset == keep) and everything older is removed.
        events.findIds(endpointId, outcomes, PageRequest.of(keep, 1)).stream().findFirst()
                .ifPresent(id -> events.deleteUpTo(endpointId, outcomes, id));
    }

    private static String limit(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
