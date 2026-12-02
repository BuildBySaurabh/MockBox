package com.mockbox.entity;

import java.time.Instant;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "webhook_replay")
public class WebhookReplay {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "endpoint_id", nullable = false)
    private WebhookEndpoint endpoint;

    @Column(name = "event_id")
    private Long eventId;

    @Column(name = "method", nullable = false, length = 16)
    private String method;

    @Column(name = "destination_url", nullable = false, length = 8192)
    private String destinationUrl;

    @Column(name = "request_headers", nullable = false, length = 131072)
    private String requestHeaders;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "request_body_base64", length = 1500000)
    private String requestBodyBase64;

    @Column(name = "response_status")
    private Integer responseStatus;

    @Column(name = "response_headers", nullable = false, length = 131072)
    private String responseHeaders;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "response_body_base64", length = 1500000)
    private String responseBodyBase64;

    @Column(name = "response_truncated", nullable = false)
    private boolean responseTruncated;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "duration_ms", nullable = false)
    private long durationMs;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public Long getId() { return id; }
    public WebhookEndpoint getEndpoint() { return endpoint; }
    public void setEndpoint(WebhookEndpoint endpoint) { this.endpoint = endpoint; }
    public Long getEventId() { return eventId; }
    public void setEventId(Long eventId) { this.eventId = eventId; }
    public String getMethod() { return method; }
    public void setMethod(String method) { this.method = method; }
    public String getDestinationUrl() { return destinationUrl; }
    public void setDestinationUrl(String destinationUrl) { this.destinationUrl = destinationUrl; }
    public String getRequestHeaders() { return requestHeaders; }
    public void setRequestHeaders(String requestHeaders) { this.requestHeaders = requestHeaders; }
    public String getRequestBodyBase64() { return requestBodyBase64; }
    public void setRequestBodyBase64(String requestBodyBase64) { this.requestBodyBase64 = requestBodyBase64; }
    public Integer getResponseStatus() { return responseStatus; }
    public void setResponseStatus(Integer responseStatus) { this.responseStatus = responseStatus; }
    public String getResponseHeaders() { return responseHeaders; }
    public void setResponseHeaders(String responseHeaders) { this.responseHeaders = responseHeaders; }
    public String getResponseBodyBase64() { return responseBodyBase64; }
    public void setResponseBodyBase64(String responseBodyBase64) { this.responseBodyBase64 = responseBodyBase64; }
    public boolean isResponseTruncated() { return responseTruncated; }
    public void setResponseTruncated(boolean responseTruncated) { this.responseTruncated = responseTruncated; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public long getDurationMs() { return durationMs; }
    public void setDurationMs(long durationMs) { this.durationMs = durationMs; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
