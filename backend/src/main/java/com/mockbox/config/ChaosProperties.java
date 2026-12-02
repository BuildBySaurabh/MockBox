package com.mockbox.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Hard safety ceilings. Rules cannot exceed them. */
@ConfigurationProperties(prefix = "mockbox.chaos")
public record ChaosProperties(int maxLatencyMs, int maxTimeoutMs, int maxDurationMinutes) {

    public ChaosProperties {
        if (maxLatencyMs < 1 || maxLatencyMs > 120_000 || maxTimeoutMs < 1 || maxTimeoutMs > 300_000
                || maxDurationMinutes < 1 || maxDurationMinutes > 10_080) {
            throw new IllegalArgumentException("Chaos safety limits are out of range");
        }
    }
}
