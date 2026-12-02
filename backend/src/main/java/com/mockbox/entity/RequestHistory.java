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
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "request_history", indexes = {
        @Index(name = "idx_request_history_created_at", columnList = "created_at"),
        @Index(name = "idx_request_history_method", columnList = "method"),
        @Index(name = "idx_request_history_status", columnList = "response_status"),
        @Index(name = "idx_request_history_endpoint", columnList = "endpoint_id")
})
public class RequestHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Null when nothing matched, or after the endpoint was deleted. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "endpoint_id")
    private MockEndpoint endpoint;

    @Column(nullable = false, length = 16)
    private String method;

    @Column(nullable = false, length = 2048)
    private String path;

    @Column(name = "query_parameters", nullable = false, length = 65535)
    private String queryParameters;

    @Column(name = "request_headers", nullable = false, length = 131072)
    private String requestHeaders;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "request_body", length = 1048576)
    private String requestBody;

    @Column(name = "response_status", nullable = false)
    private int responseStatus;

    /** Snapshot of what was actually sent, so later endpoint edits do not rewrite history. */
    @Column(name = "response_headers", nullable = false, length = 32768)
    private String responseHeaders;

    @Column(name = "response_body", length = 262144)
    private String responseBody;

    @Column(name = "response_time_ms", nullable = false)
    private long responseTimeMs;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public Long getId() { return id; }
    public MockEndpoint getEndpoint() { return endpoint; }
    public void setEndpoint(MockEndpoint endpoint) { this.endpoint = endpoint; }
    public String getMethod() { return method; }
    public void setMethod(String method) { this.method = method; }
    public String getPath() { return path; }
    public void setPath(String path) { this.path = path; }
    public String getQueryParameters() { return queryParameters; }
    public void setQueryParameters(String queryParameters) { this.queryParameters = queryParameters; }
    public String getRequestHeaders() { return requestHeaders; }
    public void setRequestHeaders(String requestHeaders) { this.requestHeaders = requestHeaders; }
    public String getRequestBody() { return requestBody; }
    public void setRequestBody(String requestBody) { this.requestBody = requestBody; }
    public int getResponseStatus() { return responseStatus; }
    public void setResponseStatus(int responseStatus) { this.responseStatus = responseStatus; }
    public String getResponseHeaders() { return responseHeaders; }
    public void setResponseHeaders(String responseHeaders) { this.responseHeaders = responseHeaders; }
    public String getResponseBody() { return responseBody; }
    public void setResponseBody(String responseBody) { this.responseBody = responseBody; }
    public long getResponseTimeMs() { return responseTimeMs; }
    public void setResponseTimeMs(long responseTimeMs) { this.responseTimeMs = responseTimeMs; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
