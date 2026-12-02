package com.mockbox.exception;

import com.mockbox.dto.ApiError.FieldIssue;
import java.util.List;
import org.springframework.http.HttpStatus;

/** A business-rule failure that maps directly to an HTTP error response. */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final transient List<FieldIssue> details;

    public ApiException(HttpStatus status, String code, String message) {
        this(status, code, message, List.of());
    }

    public ApiException(HttpStatus status, String code, String message, List<FieldIssue> details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public static ApiException invalidField(String code, String field, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, code, message, List.of(new FieldIssue(field, message)));
    }

    public static ApiException notFound(String what, Long id) {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", what + " " + id + " was not found.");
    }

    public static ApiException duplicate(String method, String path) {
        String message = "An endpoint for " + method + " " + path + " already exists.";
        return new ApiException(HttpStatus.CONFLICT, "DUPLICATE_ENDPOINT", message,
                List.of(new FieldIssue("path", message)));
    }

    public HttpStatus getStatus() { return status; }
    public String getCode() { return code; }
    public List<FieldIssue> getDetails() { return details; }
}
