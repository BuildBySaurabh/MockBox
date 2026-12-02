package com.mockbox.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class EnvironmentDtos {

    private EnvironmentDtos() {
    }

    /** In input, a null or empty secret value keeps the stored one. Responses never contain it. */
    public record Variable(@NotNull @Size(max = 64) String key, @Size(max = 8192) String value, boolean secret,
            boolean hasValue) {
    }

    public record Header(@NotNull @Size(max = 128) String name, @NotNull @Size(max = 4096) String value) {
    }

    /** {@code type}: NONE, BEARER, BASIC or API_KEY. {@code secret} must be a {{variable}} reference. */
    public record Auth(String type, @Size(max = 256) String username, @Size(max = 256) String secret,
            @Size(max = 128) String headerName) {
    }

    public record Input(
            @NotBlank @Size(max = 100) String name,
            @NotBlank String type,
            @NotBlank @Size(max = 2048) String baseUrl,
            @NotNull @Size(max = 100) List<@Valid Variable> variables,
            @NotNull @Size(max = 50) List<@Valid Header> defaultHeaders,
            @NotNull @Valid Auth auth) {
    }

    public record Environment(Long id, String name, String type, String baseUrl, List<Variable> variables,
            List<Header> defaultHeaders, Auth auth, boolean active, Instant updatedAt) {
    }

    public record Listing(List<Environment> environments, Long activeId, boolean secretsAvailable) {
    }

    public record ExportRequest(boolean includeSecrets, boolean confirmed) {
    }

    /** The portable file format. */
    public record Transfer(String format, @NotBlank String name, @NotBlank String type, @NotBlank String baseUrl,
            @NotNull List<@Valid Variable> variables, @NotNull List<@Valid Header> defaultHeaders,
            @NotNull @Valid Auth auth) {
    }
}
