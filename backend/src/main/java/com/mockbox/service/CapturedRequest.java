package com.mockbox.service;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Immutable snapshot taken on the request thread. Headers are redacted by the capture service. */
public record CapturedRequest(
        Long endpointId,
        String method,
        String path,
        Map<String, List<String>> queryParameters,
        Map<String, List<String>> headers,
        String body,
        int responseStatus,
        Map<String, String> responseHeaders,
        String responseBody,
        long responseTimeMs,
        Instant receivedAt) {
}
