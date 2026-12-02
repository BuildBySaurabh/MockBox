package com.mockbox.mapper;

import com.mockbox.config.WebhookProperties;
import com.mockbox.dto.ReplaySummary;
import com.mockbox.dto.WebhookDtos;
import com.mockbox.entity.WebhookEndpoint;
import com.mockbox.entity.WebhookEvent;
import com.mockbox.entity.WebhookReplay;
import com.mockbox.outbound.PayloadText;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Methods that read lazy relationships must run inside a transaction. */
@Component
public class WebhookMapper {

    private final JsonColumns json;
    private final WebhookProperties properties;

    public WebhookMapper(JsonColumns json, WebhookProperties properties) {
        this.json = json;
        this.properties = properties;
    }

    public String url(WebhookEndpoint endpoint) {
        return properties.publicBaseUrl() + "/api/webhooks/inbox/" + endpoint.getPublicId();
    }

    public static String status(WebhookEndpoint e) {
        if (!e.isEnabled()) {
            return "DISABLED";
        }
        return e.getExpiresAt() != null && !e.getExpiresAt().isAfter(Instant.now()) ? "EXPIRED" : "ACTIVE";
    }

    public WebhookDtos.Endpoint endpoint(WebhookEndpoint e, long events, long failed) {
        return new WebhookDtos.Endpoint(e.getId(), e.getPublicId(), url(e), e.getName(), e.getDescription(),
                Arrays.asList(e.getAllowedMethods().split(",")), e.isEnabled(), status(e), e.getExpiresAt(),
                e.getSecretHash() != null, e.getRetentionMaxEvents(), e.getRetentionDays(), events, failed,
                e.getCreatedAt(), e.getUpdatedAt(), e.getLastReceivedAt());
    }

    public WebhookDtos.EventDetail event(WebhookEvent e) {
        var summary = new WebhookDtos.EventSummary(e.getId(), e.getEndpoint().getId(), e.getEndpoint().getName(),
                e.getMethod(), e.getContentType(), e.getBodySize(), e.getOutcome(), e.getResponseStatus(),
                e.getDurationMs(), e.getReceivedAt());
        Map<String, List<String>> headers = json.readMultiMap(e.getRequestHeaders());
        WebhookDtos.Body body = body(e.getBodyBase64(), e.getBodySize());
        return new WebhookDtos.EventDetail(summary, e.getRequestUrl(), json.readMultiMap(e.getQueryParameters()),
                headers, e.getSourceIp(), body, rawRequest(e, headers, body), e.getResponseBody());
    }

    public WebhookDtos.ReplayDetail replay(WebhookReplay r) {
        var summary = new ReplaySummary(r.getId(), r.getEndpoint().getId(), r.getEndpoint().getName(),
                r.getEventId(), r.getMethod(), r.getDestinationUrl(), r.getResponseStatus(), r.getErrorMessage(),
                r.getDurationMs(), r.getCreatedAt());
        return new WebhookDtos.ReplayDetail(summary, json.readMultiMap(r.getRequestHeaders()),
                body(r.getRequestBodyBase64(), -1), json.readMultiMap(r.getResponseHeaders()),
                body(r.getResponseBodyBase64(), -1), r.isResponseTruncated());
    }

    /** @param size the original size, or -1 to use the stored length */
    public static WebhookDtos.Body body(String base64, long size) {
        byte[] bytes = base64 == null ? new byte[0] : Base64.getDecoder().decode(base64);
        long total = size < 0 ? bytes.length : size;
        if (bytes.length == 0) {
            return new WebhookDtos.Body("NONE", null, null, total);
        }
        return PayloadText.decode(bytes)
                .map(text -> new WebhookDtos.Body("TEXT", text, base64, total))
                .orElseGet(() -> new WebhookDtos.Body("BINARY", null, base64, total));
    }

    /** A reconstruction for reading; header order and casing may differ from the wire. */
    private static String rawRequest(WebhookEvent e, Map<String, List<String>> headers, WebhookDtos.Body body) {
        java.net.URI uri = java.net.URI.create(e.getRequestUrl().replace("[REDACTED]", "%5BREDACTED%5D"));
        StringBuilder raw = new StringBuilder(e.getMethod()).append(' ').append(uri.getRawPath());
        if (uri.getRawQuery() != null) {
            raw.append('?').append(uri.getRawQuery().replace("%5BREDACTED%5D", "[REDACTED]"));
        }
        raw.append(" HTTP/1.1\n");
        headers.forEach((name, values) -> values.forEach(v -> raw.append(name).append(": ").append(v).append('\n')));
        raw.append('\n');
        if (body.text() != null) {
            raw.append(body.text());
        } else if (body.base64() != null) {
            raw.append("[").append(body.size()).append(" bytes of binary data; download the body to inspect it]");
        } else if (e.getBodySize() > 0) {
            raw.append("[body not stored because the request was rejected]");
        }
        return raw.toString();
    }
}
