package com.mockbox.exception;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.boot.web.error.ErrorAttributeOptions;
import org.springframework.boot.web.reactive.error.DefaultErrorAttributes;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.server.ServerRequest;

/** Gives routing-level errors (unknown route, wrong method) the same shape as ApiError. */
@Component
public class ApiErrorAttributes extends DefaultErrorAttributes {

    @Override
    public Map<String, Object> getErrorAttributes(ServerRequest request, ErrorAttributeOptions options) {
        Map<String, Object> defaults = super.getErrorAttributes(request, options);
        int status = (int) defaults.getOrDefault("status", 500);
        HttpStatus resolved = HttpStatus.resolve(status);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("timestamp", defaults.get("timestamp"));
        body.put("status", status);
        body.put("code", resolved == null ? "ERROR" : resolved.name());
        body.put("message", resolved == null ? "Request failed." : resolved.getReasonPhrase());
        body.put("path", request.path());
        body.put("details", List.of());
        return body;
    }
}
