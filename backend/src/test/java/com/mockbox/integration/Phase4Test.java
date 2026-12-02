package com.mockbox.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.mockbox.repository.EnvironmentRepository;
import com.mockbox.repository.OpenApiDocumentRepository;
import com.mockbox.repository.RecordedEntryRepository;
import com.mockbox.repository.RecordingSessionRepository;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;

/** Environments, recording, traffic replay and OpenAPI import. */
class Phase4Test extends IntegrationTestBase {

    @Autowired EnvironmentRepository environments;
    @Autowired RecordingSessionRepository sessions;
    @Autowired RecordedEntryRepository entries;
    @Autowired OpenApiDocumentRepository documents;

    @BeforeEach
    void clean() {
        sessions.deleteAll(); // entries and replays cascade
        environments.deleteAll();
        documents.deleteAll();
    }

    private WebTestClient.ResponseSpec post(String uri, Object body) {
        return client.post().uri(uri).contentType(MediaType.APPLICATION_JSON).bodyValue(body).exchange();
    }

    private static Map<String, Object> object(WebTestClient.ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful()
                .expectBody(new ParameterizedTypeReference<Map<String, Object>>() {})
                .returnResult().getResponseBody();
    }

    private static long id(Map<String, Object> object) {
        return ((Number) object.get("id")).longValue();
    }

    private static Map<String, Object> environment(Map<String, Object> variable) {
        Map<String, Object> environment = new LinkedHashMap<>();
        environment.put("name", "Staging");
        environment.put("type", "STAGING");
        environment.put("baseUrl", "https://staging.example.com");
        environment.put("variables", List.of(variable));
        environment.put("defaultHeaders", List.of());
        environment.put("auth", Map.of("type", "BEARER", "secret", "{{api_token}}"));
        return environment;
    }

    @Test
    void encryptsSecretsAndOnlyExportsThemWhenAskedAndConfirmed() {
        var created = object(post("/api/environments",
                environment(Map.of("key", "api_token", "value", "very-secret-value", "secret", true))));

        assertThat(created.toString()).doesNotContain("very-secret-value");
        assertThat(environments.findAll().get(0).getVariables()).doesNotContain("very-secret-value");

        String path = "/api/environments/" + id(created) + "/export";
        assertThat(object(post(path, Map.of("includeSecrets", false, "confirmed", false))).toString())
                .doesNotContain("very-secret-value");
        post(path, Map.of("includeSecrets", true, "confirmed", false)).expectStatus().isBadRequest();
        assertThat(object(post(path, Map.of("includeSecrets", true, "confirmed", true))).toString())
                .contains("very-secret-value");
    }

    @Test
    void refusesPlainTextSensitiveVariables() {
        post("/api/environments", environment(Map.of("key", "api_token", "value", "x", "secret", false)))
                .expectStatus().isBadRequest();
    }

    @Test
    void recordsOnlyWhileRecordingAndMasksSecrets() {
        create(endpoint("POST", "/api/login", 200, "{\"access_token\":\"response-secret\",\"ok\":true}"));
        long session = id(object(post("/api/recordings",
                Map.of("name", "Login", "maskBodyFields", true, "includeBodies", true))));
        post("/api/recordings", Map.of("name", "Second", "maskBodyFields", true, "includeBodies", true))
                .expectStatus().isEqualTo(409);

        client.post().uri("/mock/api/login").header(HttpHeaders.AUTHORIZATION, "Bearer header-secret")
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{\"user\":\"a\",\"password\":\"body-secret\"}")
                .exchange().expectStatus().isOk();
        awaitHistory(1);
        org.awaitility.Awaitility.await().until(() -> capture.pendingCaptures() == 0);
        post("/api/recordings/" + session + "/pause", Map.of()).expectStatus().isOk();
        client.post().uri("/mock/api/login").exchange().expectStatus().isOk();
        awaitHistory(2);
        org.awaitility.Awaitility.await().until(() -> capture.pendingCaptures() == 0);

        assertThat(entries.count()).isEqualTo(1);
        var export = object(client.get().uri("/api/recordings/{id}/export", session).exchange());
        assertThat(export.toString())
                .contains("[REDACTED]")
                .doesNotContain("header-secret", "body-secret", "response-secret");

        long entry = entries.findAll().get(0).getId();
        Map<String, Object> replay = new LinkedHashMap<>();
        replay.put("target", "LOCAL_MOCKS");
        replay.put("confirmed", false);
        post("/api/recordings/entries/" + entry + "/replay", replay).expectStatus().isBadRequest();
        replay.put("confirmed", true);
        post("/api/recordings/entries/" + entry + "/replay", replay).expectStatus().isOk().expectBody()
                .jsonPath("$.summary.replayStatus").isEqualTo(200)
                .jsonPath("$.statusMatches").isEqualTo(true);
    }

    @Test
    void blocksInternalReplayTargets() {
        create(endpoint("GET", "/api/a", 200, "{}"));
        post("/api/recordings", Map.of("name", "A", "maskBodyFields", true, "includeBodies", true))
                .expectStatus().isCreated();
        client.get().uri("/mock/api/a").exchange().expectStatus().isOk();
        org.awaitility.Awaitility.await().until(() -> entries.count() == 1);

        post("/api/recordings/entries/" + entries.findAll().get(0).getId() + "/replay",
                Map.of("target", "URL", "baseUrl", "http://169.254.169.254", "confirmed", true))
                .expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("DESTINATION_BLOCKED");
    }

    @Test
    void importsOpenApiAndCreatesAWorkingMock() {
        String spec = """
                openapi: 3.0.3
                info: {title: Pets, version: "1"}
                paths:
                  /pets/{petId}:
                    get:
                      parameters: [{name: petId, in: path, required: true, schema: {type: integer}}]
                      responses:
                        "200":
                          description: ok
                          content:
                            application/json:
                              schema: {type: object, properties: {name: {type: string, example: Rex}}}
                """;
        var detail = object(post("/api/openapi/documents", Map.of("content", spec, "fileName", "pets.yaml")));
        @SuppressWarnings("unchecked")
        Map<String, Object> summary = (Map<String, Object>) detail.get("summary");

        post("/api/openapi/documents/" + id(summary) + "/mocks",
                Map.of("operations", List.of(Map.of("method", "GET", "path", "/pets/{petId}"))))
                .expectStatus().isOk().expectBody().jsonPath("$[0].result").isEqualTo("CREATED");

        client.get().uri("/mock/pets/1").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.name").isEqualTo("Rex");
    }

    @Test
    void explainsAnInvalidSpecification() {
        post("/api/openapi/documents", Map.of("content", "swagger: '2.0'")).expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_SPECIFICATION");
    }
}
