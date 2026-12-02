package com.mockbox.validation;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ValidationRulesTest {

    @ParameterizedTest
    @ValueSource(strings = {"/api/users/1", "/v1/items:batch", "/a-b_c.d~e", "/api/endpoints"})
    void acceptsValidPaths(String path) {
        assertThat(PathRules.problemWith(path)).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "/", "api", "/a//b", "/a/../b", "/./a", "/a?x=1", "/a#b", "/a b",
            "/a/*", "/users/{id}", "/%2e%2e", "/mock/a", "/MOCK"})
    void rejectsInvalidPaths(String path) {
        assertThat(PathRules.problemWith(path)).isPresent();
    }

    @Test
    void ignoresOneTrailingSlash() {
        assertThat(PathRules.normalize(" /a/b/ ")).isEqualTo("/a/b");
    }

    @Test
    void rejectsUnsafeHeaders() {
        assertThat(HeaderRules.problemWith(Map.of("X-Ok", "yes", "Content-Type", "text/plain"))).isEmpty();
        assertThat(HeaderRules.problemWith(Map.of("X-Split", "a\r\nEvil: 1"))).isPresent();
        assertThat(HeaderRules.problemWith(Map.of("Bad Name", "v"))).isPresent();
        assertThat(HeaderRules.problemWith(Map.of("Content-Length", "1"))).isPresent();
        assertThat(HeaderRules.problemWith(Map.of("Access-Control-Allow-Origin", "*"))).isPresent();
        assertThat(HeaderRules.problemWith(Map.of("Content-Type", "nonsense"))).isPresent();
    }

    @Test
    void redactsSecretsWithoutMutatingTheInput() {
        var input = Map.of("Authorization", List.of("Bearer s"), "X-API-Key", List.of("k"),
                "Accept", List.of("*/*"));

        var safe = SensitiveDataRedactor.redact(input);

        assertThat(safe.get("Authorization")).containsExactly(SensitiveDataRedactor.REDACTED);
        assertThat(safe.get("X-API-Key")).containsExactly(SensitiveDataRedactor.REDACTED);
        assertThat(safe.get("Accept")).containsExactly("*/*");
        assertThat(input.get("Authorization")).containsExactly("Bearer s");
    }
}
