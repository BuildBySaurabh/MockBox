package com.mockbox.dto;

import java.time.Instant;

public record RequestSummary(
        Long id, Long endpointId, String method, String path,
        int responseStatus, long responseTimeMs, Instant createdAt) {
}
