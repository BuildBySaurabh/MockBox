package com.mockbox.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record RequestDetail(
        Long id,
        Long endpointId,
        String endpointName,
        String method,
        String path,
        Map<String, List<String>> queryParameters,
        Map<String, List<String>> requestHeaders,
        String requestBody,
        int responseStatus,
        Map<String, String> responseHeaders,
        String responseBody,
        long responseTimeMs,
        Instant createdAt) {
}
