package com.mockbox.dto;

import com.mockbox.entity.WebhookOutcome;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Request and response records for the webhook API. */
public final class WebhookDtos {

    private WebhookDtos() {
    }

    /** {@code secret}: null keeps the current one, "" removes it, anything else replaces it. */
    public record EndpointInput(
            @NotBlank @Size(max = 100) String name,
            @Size(max = 1000) String description,
            @NotEmpty List<@NotNull String> allowedMethods,
            Boolean enabled,
            Instant expiresAt,
            @Size(max = 200) String secret,
            @NotNull @Min(1) @Max(1000) Integer retentionMaxEvents,
            @Min(1) @Max(90) Integer retentionDays) {
    }

    public record Endpoint(
            Long id, String publicId, String url, String name, String description, List<String> allowedMethods,
            boolean enabled, String status, Instant expiresAt, boolean hasSecret, int retentionMaxEvents,
            Integer retentionDays, long eventCount, long failedCount, Instant createdAt, Instant updatedAt,
            Instant lastReceivedAt) {
    }

    public record EventSummary(
            Long id, Long endpointId, String endpointName, String method, String contentType, long bodySize,
            WebhookOutcome outcome, int responseStatus, long durationMs, Instant receivedAt) {
    }

    /** {@code kind} is NONE, TEXT or BINARY. {@code text} is null unless TEXT. */
    public record Body(String kind, String text, String base64, long size) {
    }

    public record EventDetail(
            EventSummary summary, String requestUrl, Map<String, List<String>> queryParameters,
            Map<String, List<String>> headers, String sourceIp, Body body, String rawRequest,
            String responseBody) {
    }

    public record CurlExport(String command, String fileName, String bodyFileName, boolean hasRedactedValues) {
    }

    public record HeaderEntry(@NotNull String name, @NotNull String value) {
    }

    public record ReplayInput(
            @NotBlank @Size(max = 4096) String url,
            @NotNull List<@Valid HeaderEntry> headers,
            boolean useOriginalBody,
            @Size(max = 1048576) String body,
            boolean confirmed) {
    }

    public record ReplayDetail(
            ReplaySummary summary, Map<String, List<String>> requestHeaders, Body requestBody,
            Map<String, List<String>> responseHeaders, Body responseBody, boolean responseTruncated) {
    }

    public record EndpointActivity(
            Long endpointId, String name, String status, long events, long failed, Instant lastReceivedAt) {
    }

    public record Stats(
            long totalEndpoints, long totalEvents, long eventsToday, long successful, long failed,
            List<EventSummary> recentEvents, List<EndpointActivity> activity) {
    }
}
