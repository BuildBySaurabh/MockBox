package com.mockbox.entity;

import java.time.Instant;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "webhook_event")
public class WebhookEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "endpoint_id", nullable = false)
    private WebhookEndpoint endpoint;

    @Column(name = "method", nullable = false, length = 16)
    private String method;

    @Column(name = "request_url", nullable = false, length = 16384)
    private String requestUrl;

    @Column(name = "query_parameters", nullable = false, length = 65535)
    private String queryParameters;

    @Column(name = "request_headers", nullable = false, length = 131072)
    private String requestHeaders;

    @Column(name = "content_type", length = 512)
    private String contentType;

    @Column(name = "source_ip", length = 64)
    private String sourceIp;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "body_base64", length = 1500000)
    private String bodyBase64;

    @Column(name = "body_size", nullable = false)
    private long bodySize;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "outcome", nullable = false, length = 32)
    private WebhookOutcome outcome;

    @Column(name = "response_status", nullable = false)
    private int responseStatus;

    @Column(name = "response_body", nullable = false, length = 2000)
    private String responseBody;

    @Column(name = "duration_ms", nullable = false)
    private long durationMs;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt;

    public Long getId() { return id; }
    public WebhookEndpoint getEndpoint() { return endpoint; }
    public void setEndpoint(WebhookEndpoint endpoint) { this.endpoint = endpoint; }
    public String getMethod() { return method; }
    public void setMethod(String method) { this.method = method; }
    public String getRequestUrl() { return requestUrl; }
    public void setRequestUrl(String requestUrl) { this.requestUrl = requestUrl; }
    public String getQueryParameters() { return queryParameters; }
    public void setQueryParameters(String queryParameters) { this.queryParameters = queryParameters; }
    public String getRequestHeaders() { return requestHeaders; }
    public void setRequestHeaders(String requestHeaders) { this.requestHeaders = requestHeaders; }
    public String getContentType() { return contentType; }
    public void setContentType(String contentType) { this.contentType = contentType; }
    public String getSourceIp() { return sourceIp; }
    public void setSourceIp(String sourceIp) { this.sourceIp = sourceIp; }
    public String getBodyBase64() { return bodyBase64; }
    public void setBodyBase64(String bodyBase64) { this.bodyBase64 = bodyBase64; }
    public long getBodySize() { return bodySize; }
    public void setBodySize(long bodySize) { this.bodySize = bodySize; }
    public WebhookOutcome getOutcome() { return outcome; }
    public void setOutcome(WebhookOutcome outcome) { this.outcome = outcome; }
    public int getResponseStatus() { return responseStatus; }
    public void setResponseStatus(int responseStatus) { this.responseStatus = responseStatus; }
    public String getResponseBody() { return responseBody; }
    public void setResponseBody(String responseBody) { this.responseBody = responseBody; }
    public long getDurationMs() { return durationMs; }
    public void setDurationMs(long durationMs) { this.durationMs = durationMs; }
    public Instant getReceivedAt() { return receivedAt; }
    public void setReceivedAt(Instant receivedAt) { this.receivedAt = receivedAt; }
}
