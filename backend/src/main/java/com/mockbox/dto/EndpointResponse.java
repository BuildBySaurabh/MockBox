package com.mockbox.dto;

import com.mockbox.entity.HttpVerb;
import java.time.Instant;
import java.util.Map;

public record EndpointResponse(
        Long id,
        String name,
        HttpVerb method,
        String path,
        int statusCode,
        String responseBody,
        Map<String, String> responseHeaders,
        String description,
        boolean enabled,
        Instant createdAt,
        Instant updatedAt) {
}
