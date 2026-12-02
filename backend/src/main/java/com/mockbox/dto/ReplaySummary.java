package com.mockbox.dto;

import java.time.Instant;

public record ReplaySummary(
        Long id, Long endpointId, String endpointName, Long eventId, String method, String destinationUrl,
        Integer responseStatus, String errorMessage, long durationMs, Instant createdAt) {
}
