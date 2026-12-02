package com.mockbox.dto;

import com.mockbox.chaos.FaultType;
import com.mockbox.chaos.TimeoutBehavior;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class ChaosDtos {

    private ChaosDtos() {
    }

    public record RuleInput(
            @NotBlank @Size(max = 100) String name,
            @Size(max = 1000) String description,
            @NotBlank String targetType,
            Long webhookEndpointId,
            @NotNull List<@NotNull String> methods,
            @Size(max = 512) String pathPattern,
            @Size(max = 128) String headerName,
            @Size(max = 1024) String headerValue,
            @NotNull @Min(0) @Max(100) Integer probability,
            @NotNull @Min(0) @Max(1000) Integer priority,
            @NotNull FaultType faultType,
            @Min(0) int latencyMinMs,
            @Min(0) int latencyMaxMs,
            int statusCode,
            @Size(max = 65535) String responseBody,
            Map<String, String> responseHeaders,
            @Min(0) @Max(100000) int rateLimit,
            @Min(0) @Max(86400) int windowSeconds,
            boolean perClient,
            boolean retryAfterHeader,
            @Min(0) int timeoutMs,
            TimeoutBehavior timeoutBehavior,
            @NotNull @Min(1) Integer durationMinutes) {
    }

    /** {@code state}: INACTIVE, ACTIVE, EXPIRED, or ARMED (enabled while the master switch is off). */
    public record Rule(Long id, RuleInput config, String state, Instant activeUntil, Instant createdAt,
            Instant updatedAt) {
    }

    public record Status(boolean masterEnabled, int activeRules, int maxLatencyMs, int maxTimeoutMs,
            int maxDurationMinutes) {
    }

    public record MasterInput(boolean enabled, boolean confirmed) {
    }

    public record ActivateInput(@Min(1) Integer durationMinutes, boolean confirmed) {
    }

    public record Execution(Long id, String requestId, long ruleId, String ruleName, FaultType faultType,
            String targetType, String method, String path, String originalBehavior, String injectedBehavior,
            long latencyMs, Integer statusCode, String result, Instant createdAt) {
    }

    /** {@code averageLatencyMs} is the mean delay of the latency faults in that hour, or 0 if none. */
    public record Bucket(Instant start, long total, long failures, long averageLatencyMs) {
    }

    public record Stats(int totalRules, int activeRules, long requestsAffected, long failures,
            long averageLatencyMs, long rateLimitEvents, Map<String, Long> byFault, Map<String, Long> byStatus,
            List<Bucket> timeline, List<Execution> recent) {
    }

    public record EndpointRules(Long endpointId, String name, String method, String path, List<Rule> rules,
            long executions, Instant lastExecutionAt) {
    }
}
