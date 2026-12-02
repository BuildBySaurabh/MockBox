package com.mockbox.dto;

import java.time.Instant;
import java.util.List;

/** The single error shape returned by the management API and the mock engine. */
public record ApiError(
        Instant timestamp, int status, String code, String message, String path, List<FieldIssue> details) {

    public record FieldIssue(String field, String message) {}

    public static ApiError of(int status, String code, String message, String path) {
        return new ApiError(Instant.now(), status, code, message, path, List.of());
    }

    public static ApiError of(int status, String code, String message, String path, List<FieldIssue> details) {
        return new ApiError(Instant.now(), status, code, message, path, details);
    }
}
