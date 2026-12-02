package com.mockbox.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

class MockEngineTest extends IntegrationTestBase {

    @ParameterizedTest
    @ValueSource(strings = {"GET", "POST", "PUT", "PATCH", "DELETE"})
    void servesTheConfiguredResponseForEveryMethod(String method) {
        create(endpoint(method, "/items", 200, "{\"method\":\"" + method + "\"}"));

        client.method(HttpMethod.valueOf(method)).uri("/mock/items").exchange()
                .expectStatus().isOk()
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
                .expectBody().jsonPath("$.method").isEqualTo(method);
    }

    @Test
    void usesCustomStatusAndHeaders() {
        Map<String, Object> request = endpoint("GET", "/teapot", 418, "{\"short\":true}");
        request.put("responseHeaders",
                Map.of("X-Trace-Id", "abc-123", "Content-Type", "application/problem+json"));
        create(request);

        client.get().uri("/mock/teapot").exchange()
                .expectStatus().isEqualTo(418)
                .expectHeader().valueEquals("X-Trace-Id", "abc-123")
                .expectHeader().valueEquals(HttpHeaders.CONTENT_TYPE, "application/problem+json")
                .expectHeader().valueEquals("X-Content-Type-Options", "nosniff")
                .expectBody().json("{\"short\":true}");
    }

    @Test
    void supportsAnEmptyNoContentResponse() {
        create(endpoint("DELETE", "/items/9", 204, null));

        client.delete().uri("/mock/items/9").exchange()
                .expectStatus().isNoContent()
                .expectBody().isEmpty();
    }

    @Test
    void returnsServiceUnavailableForADisabledEndpoint() {
        long id = create(endpoint("GET", "/off", 200, "{}"));
        client.patch().uri("/api/endpoints/{id}/toggle", id).exchange()
                .expectBody().jsonPath("$.enabled").isEqualTo(false);

        client.get().uri("/mock/off").exchange()
                .expectStatus().isEqualTo(503)
                .expectBody().jsonPath("$.code").isEqualTo("ENDPOINT_DISABLED");
    }

    @Test
    void returnsNotFoundForUnknownPathsAndWrongMethods() {
        create(endpoint("GET", "/known", 200, "{}"));

        client.get().uri("/mock/unknown").exchange()
                .expectStatus().isNotFound()
                .expectBody().jsonPath("$.code").isEqualTo("MOCK_NOT_FOUND");
        client.post().uri("/mock/known").exchange().expectStatus().isNotFound();
        awaitHistory(2);
    }

    @Test
    void persistsRequestHistoryWithSecretsRedacted() {
        create(endpoint("POST", "/api/payments", 201, "{\"success\":true}"));

        client.post().uri("/mock/api/payments?currency=inr&access_token=query-secret")
                .header(HttpHeaders.AUTHORIZATION, "Bearer header-secret")
                .header(HttpHeaders.COOKIE, "session=cookie-secret")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue("{\"amount\":10}")
                .exchange().expectStatus().isCreated();
        awaitHistory(1);

        var stored = history.findAll().get(0);
        assertThat(stored.getRequestBody()).isEqualTo("{\"amount\":10}");
        assertThat(stored.getRequestHeaders()).doesNotContain("header-secret", "cookie-secret");
        assertThat(stored.getQueryParameters()).doesNotContain("query-secret").contains("inr");

        client.get().uri("/api/requests/{id}", stored.getId()).exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.method").isEqualTo("POST")
                .jsonPath("$.path").isEqualTo("/api/payments")
                .jsonPath("$.responseStatus").isEqualTo(201)
                .jsonPath("$.responseBody").isEqualTo("{\"success\":true}");
    }

    @Test
    void filtersPaginatesAggregatesAndClearsHistory() {
        create(endpoint("GET", "/ok", 200, "{}"));
        client.get().uri("/mock/ok").exchange();
        client.get().uri("/mock/ok").exchange();
        client.post().uri("/mock/missing_item").exchange();
        awaitHistory(3);

        client.get().uri("/api/requests?method=GET&status=200&size=1").exchange()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(2)
                .jsonPath("$.totalPages").isEqualTo(2)
                .jsonPath("$.items.length()").isEqualTo(1);
        // '_' must be matched literally, not as a LIKE wildcard.
        client.get().uri("/api/requests?path=_").exchange()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1);
        client.get().uri("/api/requests?from=2999-01-01T00:00:00Z").exchange()
                .expectBody().jsonPath("$.totalElements").isEqualTo(0);
        client.get().uri("/api/requests?size=1000").exchange().expectStatus().isBadRequest();
        client.get().uri("/api/dashboard/stats").exchange()
                .expectBody()
                .jsonPath("$.totalEndpoints").isEqualTo(1)
                .jsonPath("$.totalRequests").isEqualTo(3)
                .jsonPath("$.successfulRequests").isEqualTo(2)
                .jsonPath("$.failedRequests").isEqualTo(1);

        client.delete().uri("/api/requests").exchange().expectStatus().isNoContent();
        assertThat(history.count()).isZero();
    }

    @Test
    void rejectsOversizedBodies() {
        create(endpoint("POST", "/big", 200, "{}"));

        client.post().uri("/mock/big").contentType(MediaType.TEXT_PLAIN).bodyValue("x".repeat(2000))
                .exchange()
                .expectStatus().isEqualTo(413)
                .expectBody().jsonPath("$.code").isEqualTo("PAYLOAD_TOO_LARGE");
    }
}
