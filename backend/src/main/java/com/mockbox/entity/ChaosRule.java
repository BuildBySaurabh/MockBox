package com.mockbox.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "chaos_rule")
public class ChaosRule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "description", length = 1000)
    private String description;

    @Column(name = "enabled", nullable = false)
    private boolean enabled;

    @Column(name = "target_type", nullable = false, length = 16)
    private String targetType;

    @Column(name = "webhook_endpoint_id")
    private Long webhookEndpointId;

    @Column(name = "methods", nullable = false, length = 64)
    private String methods;

    @Column(name = "path_pattern", nullable = false, length = 512)
    private String pathPattern;

    @Column(name = "header_name", length = 128)
    private String headerName;

    @Column(name = "header_value", length = 1024)
    private String headerValue;

    @Column(name = "probability", nullable = false)
    private int probability;

    @Column(name = "priority", nullable = false)
    private int priority;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "fault_type", nullable = false, length = 32)
    private com.mockbox.chaos.FaultType faultType;

    @Column(name = "latency_min_ms", nullable = false)
    private int latencyMinMs;

    @Column(name = "latency_max_ms", nullable = false)
    private int latencyMaxMs;

    @Column(name = "status_code", nullable = false)
    private int statusCode;

    @Column(name = "response_body", length = 65535)
    private String responseBody;

    @Column(name = "response_headers", nullable = false, length = 16384)
    private String responseHeaders;

    @Column(name = "rate_limit", nullable = false)
    private int rateLimit;

    @Column(name = "window_seconds", nullable = false)
    private int windowSeconds;

    @Column(name = "per_client", nullable = false)
    private boolean perClient;

    @Column(name = "retry_after_header", nullable = false)
    private boolean retryAfterHeader;

    @Column(name = "timeout_ms", nullable = false)
    private int timeoutMs;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "timeout_behavior", nullable = false, length = 32)
    private com.mockbox.chaos.TimeoutBehavior timeoutBehavior;

    @Column(name = "duration_minutes", nullable = false)
    private int durationMinutes;

    @Column(name = "active_until")
    private Instant activeUntil;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public String getTargetType() { return targetType; }
    public void setTargetType(String targetType) { this.targetType = targetType; }
    public Long getWebhookEndpointId() { return webhookEndpointId; }
    public void setWebhookEndpointId(Long webhookEndpointId) { this.webhookEndpointId = webhookEndpointId; }
    public String getMethods() { return methods; }
    public void setMethods(String methods) { this.methods = methods; }
    public String getPathPattern() { return pathPattern; }
    public void setPathPattern(String pathPattern) { this.pathPattern = pathPattern; }
    public String getHeaderName() { return headerName; }
    public void setHeaderName(String headerName) { this.headerName = headerName; }
    public String getHeaderValue() { return headerValue; }
    public void setHeaderValue(String headerValue) { this.headerValue = headerValue; }
    public int getProbability() { return probability; }
    public void setProbability(int probability) { this.probability = probability; }
    public int getPriority() { return priority; }
    public void setPriority(int priority) { this.priority = priority; }
    public com.mockbox.chaos.FaultType getFaultType() { return faultType; }
    public void setFaultType(com.mockbox.chaos.FaultType faultType) { this.faultType = faultType; }
    public int getLatencyMinMs() { return latencyMinMs; }
    public void setLatencyMinMs(int latencyMinMs) { this.latencyMinMs = latencyMinMs; }
    public int getLatencyMaxMs() { return latencyMaxMs; }
    public void setLatencyMaxMs(int latencyMaxMs) { this.latencyMaxMs = latencyMaxMs; }
    public int getStatusCode() { return statusCode; }
    public void setStatusCode(int statusCode) { this.statusCode = statusCode; }
    public String getResponseBody() { return responseBody; }
    public void setResponseBody(String responseBody) { this.responseBody = responseBody; }
    public String getResponseHeaders() { return responseHeaders; }
    public void setResponseHeaders(String responseHeaders) { this.responseHeaders = responseHeaders; }
    public int getRateLimit() { return rateLimit; }
    public void setRateLimit(int rateLimit) { this.rateLimit = rateLimit; }
    public int getWindowSeconds() { return windowSeconds; }
    public void setWindowSeconds(int windowSeconds) { this.windowSeconds = windowSeconds; }
    public boolean isPerClient() { return perClient; }
    public void setPerClient(boolean perClient) { this.perClient = perClient; }
    public boolean isRetryAfterHeader() { return retryAfterHeader; }
    public void setRetryAfterHeader(boolean retryAfterHeader) { this.retryAfterHeader = retryAfterHeader; }
    public int getTimeoutMs() { return timeoutMs; }
    public void setTimeoutMs(int timeoutMs) { this.timeoutMs = timeoutMs; }
    public com.mockbox.chaos.TimeoutBehavior getTimeoutBehavior() { return timeoutBehavior; }
    public void setTimeoutBehavior(com.mockbox.chaos.TimeoutBehavior timeoutBehavior) { this.timeoutBehavior = timeoutBehavior; }
    public int getDurationMinutes() { return durationMinutes; }
    public void setDurationMinutes(int durationMinutes) { this.durationMinutes = durationMinutes; }
    public Instant getActiveUntil() { return activeUntil; }
    public void setActiveUntil(Instant activeUntil) { this.activeUntil = activeUntil; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
