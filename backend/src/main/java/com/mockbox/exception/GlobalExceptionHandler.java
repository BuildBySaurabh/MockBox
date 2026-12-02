package com.mockbox.exception;

import com.mockbox.dto.ApiError;
import com.mockbox.dto.ApiError.FieldIssue;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.buffer.DataBufferLimitException;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.bind.support.WebExchangeBindException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.ServerWebInputException;

/** Logs never include request content, so secrets cannot leak through error paths. */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiError> handleApi(ApiException ex, ServerWebExchange exchange) {
        return build(ex.getStatus(), ex.getCode(), ex.getMessage(), ex.getDetails(), exchange);
    }

    @ExceptionHandler(WebExchangeBindException.class)
    public ResponseEntity<ApiError> handleBinding(WebExchangeBindException ex, ServerWebExchange exchange) {
        List<FieldIssue> details = ex.getFieldErrors().stream()
                .map(f -> new FieldIssue(f.getField(), f.getDefaultMessage()))
                .toList();
        return build(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "Request validation failed.", details, exchange);
    }

    @ExceptionHandler(DataBufferLimitException.class)
    public ResponseEntity<ApiError> handleTooLarge(DataBufferLimitException ex, ServerWebExchange exchange) {
        return build(HttpStatus.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE",
                "The request body exceeds the size limit.", List.of(), exchange);
    }

    @ExceptionHandler(ServerWebInputException.class)
    public ResponseEntity<ApiError> handleInput(ServerWebInputException ex, ServerWebExchange exchange) {
        for (Throwable cause = ex.getCause(); cause != null; cause = cause.getCause()) {
            if (cause instanceof DataBufferLimitException limit) {
                return handleTooLarge(limit, exchange);
            }
        }
        return build(HttpStatus.BAD_REQUEST, "INVALID_REQUEST",
                "The request could not be read. Check the JSON syntax and parameter types.", List.of(), exchange);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiError> handleStatus(ResponseStatusException ex, ServerWebExchange exchange) {
        HttpStatus status = HttpStatus.valueOf(ex.getStatusCode().value());
        String message = ex.getReason() == null ? status.getReasonPhrase() : ex.getReason();
        return build(status, status.name(), message, List.of(), exchange);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiError> handleIntegrity(DataIntegrityViolationException ex, ServerWebExchange exchange) {
        log.warn("Data integrity violation: {}", ex.getClass().getSimpleName());
        return build(HttpStatus.CONFLICT, "DATA_CONFLICT",
                "The change conflicts with existing data. An endpoint with this method and path may already exist.",
                List.of(), exchange);
    }

    @ExceptionHandler({DataAccessException.class, TransactionException.class})
    public ResponseEntity<ApiError> handleDatabase(RuntimeException ex, ServerWebExchange exchange) {
        log.error("Database error: {}", ex.getClass().getName());
        return build(HttpStatus.SERVICE_UNAVAILABLE, "DATABASE_ERROR",
                "The database is unavailable or rejected the operation.", List.of(), exchange);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleUnexpected(Exception ex, ServerWebExchange exchange) {
        log.error("Unhandled error: {}", ex.getClass().getName());
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                "An unexpected error occurred.", List.of(), exchange);
    }

    private ResponseEntity<ApiError> build(HttpStatusCode status, String code, String message,
            List<FieldIssue> details, ServerWebExchange exchange) {
        return ResponseEntity.status(status)
                .body(ApiError.of(status.value(), code, message, exchange.getRequest().getPath().value(), details));
    }
}
