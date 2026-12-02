package com.mockbox.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

class EndpointApiTest extends IntegrationTestBase {

    @LocalServerPort int port;

    @Test
    void createsAndReadsAnEndpoint() {
        long id = create(endpoint("GET", "/api/users/1/", 200, "{\"id\":1}"));

        client.get().uri("/api/endpoints/{id}", id).exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.path").isEqualTo("/api/users/1")
                .jsonPath("$.enabled").isEqualTo(true)
                .jsonPath("$.createdAt").isNotEmpty();
        client.get().uri("/api/endpoints").exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(1);
    }

    @Test
    void updatesAnEndpoint() {
        long id = create(endpoint("GET", "/a", 200, "{}"));

        client.put().uri("/api/endpoints/{id}", id).contentType(MediaType.APPLICATION_JSON)
                .bodyValue(endpoint("POST", "/b", 201, "{\"ok\":true}"))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.method").isEqualTo("POST")
                .jsonPath("$.path").isEqualTo("/b")
                .jsonPath("$.statusCode").isEqualTo(201);
        client.get().uri("/mock/a").exchange().expectStatus().isNotFound();
        client.post().uri("/mock/b").exchange().expectStatus().isCreated();
    }

    @Test
    void deletesAnEndpointButKeepsItsHistory() {
        long id = create(endpoint("GET", "/gone", 200, "{}"));
        client.get().uri("/mock/gone").exchange().expectStatus().isOk();
        awaitHistory(1);

        client.delete().uri("/api/endpoints/{id}", id).exchange().expectStatus().isNoContent();

        client.get().uri("/api/endpoints/{id}", id).exchange()
                .expectStatus().isNotFound()
                .expectBody().jsonPath("$.code").isEqualTo("NOT_FOUND");
        client.get().uri("/api/requests").exchange()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.items[0].endpointId").isEmpty();
    }

    @Test
    void rejectsDuplicateMethodAndPath() {
        create(endpoint("GET", "/dup", 200, "{}"));

        client.post().uri("/api/endpoints").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(endpoint("get", "/dup/", 200, "{}"))
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("DUPLICATE_ENDPOINT");

        create(endpoint("POST", "/dup", 200, "{}"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{broken", "{} {}", "not json", "{\"a\":1,}"})
    void rejectsInvalidJson(String body) {
        client.post().uri("/api/endpoints").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(endpoint("GET", "/bad", 200, body))
                .exchange()
                .expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_JSON");
        assertThat(endpoints.count()).isZero();
    }

    @Test
    void rejectsInvalidMethodPathAndHeaders() {
        client.post().uri("/api/endpoints").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(endpoint("TRACE", "/x", 200, null)).exchange()
                .expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_METHOD");
        client.post().uri("/api/endpoints").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(endpoint("GET", "/a/../b", 200, null)).exchange()
                .expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_PATH");
        Map<String, Object> request = endpoint("GET", "/x", 200, null);
        request.put("responseHeaders", Map.of("Set-Cookie", "a=b"));
        client.post().uri("/api/endpoints").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(request).exchange()
                .expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_HEADERS");
    }

    @Test
    void returnsConsistentErrorsForMalformedAndUnknownRequests() {
        client.post().uri("/api/endpoints").contentType(MediaType.APPLICATION_JSON)
                .bodyValue("{nope").exchange()
                .expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_REQUEST");
        client.get().uri("/api/nothing-here").exchange()
                .expectStatus().isNotFound()
                .expectBody().jsonPath("$.code").isEqualTo("NOT_FOUND");
    }

    @Test
    void mockPathCannotOverrideAManagementRoute() {
        create(endpoint("GET", "/api/endpoints", 418, "{\"mock\":true}"));

        client.get().uri("/mock/api/endpoints").exchange().expectStatus().isEqualTo(418);
        client.get().uri("/api/endpoints").exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$[0].path").isEqualTo("/api/endpoints");
    }

    @Test
    void blocksUnknownHostsWhenNoTokenIsConfigured() {
        client.get().uri("/api/endpoints").header(HttpHeaders.HOST, "attacker.example").exchange()
                .expectStatus().isForbidden();
        // A full URI stops the client from re-encoding '%'. "%61" is an encoded "a".
        client.get().uri(URI.create("http://localhost:" + port + "/%61pi/endpoints"))
                .header(HttpHeaders.HOST, "attacker.example").exchange()
                .expectStatus().isForbidden();
    }

    @Test
    void allowsTheFrontendOriginOnly() {
        client.get().uri("/api/endpoints").header(HttpHeaders.ORIGIN, "http://localhost:5173").exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173");
        client.get().uri("/api/endpoints").header(HttpHeaders.ORIGIN, "https://evil.example").exchange()
                .expectStatus().isForbidden();
    }
}
