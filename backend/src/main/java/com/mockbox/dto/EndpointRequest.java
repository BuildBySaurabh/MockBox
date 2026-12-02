package com.mockbox.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Map;

public record EndpointRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank String method,
        @NotBlank @Size(max = 512) String path,
        @NotNull @Min(200) @Max(599) Integer statusCode,
        @Size(max = 262144) String responseBody,
        Map<String, String> responseHeaders,
        @Size(max = 1000) String description,
        Boolean enabled) {
}
