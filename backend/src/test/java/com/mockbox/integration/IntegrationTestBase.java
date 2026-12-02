package com.mockbox.integration;

import com.mockbox.repository.MockEndpointRepository;
import com.mockbox.repository.RequestHistoryRepository;
import com.mockbox.service.RequestCaptureService;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.reactive.server.WebTestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureWebTestClient
@ActiveProfiles("test")
abstract class IntegrationTestBase {

    @Autowired WebTestClient client;
    @Autowired MockEndpointRepository endpoints;
    @Autowired RequestHistoryRepository history;
    @Autowired RequestCaptureService capture;

    @BeforeEach
    void cleanDatabase() {
        // Let captures from the previous test finish so they cannot appear in this one.
        Awaitility.await().atMost(Duration.ofSeconds(5)).until(() -> capture.pendingCaptures() == 0);
        history.deleteAll();
        endpoints.deleteAll();
    }

    static Map<String, Object> endpoint(String method, String path, int status, String body) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("name", method + " " + path);
        request.put("method", method);
        request.put("path", path);
        request.put("statusCode", status);
        request.put("responseBody", body);
        request.put("responseHeaders", Map.of());
        return request;
    }

    long create(Map<String, Object> request) {
        Map<String, Object> created = client.post().uri("/api/endpoints")
                .contentType(MediaType.APPLICATION_JSON).bodyValue(request)
                .exchange()
                .expectStatus().isCreated()
                .expectBody(new ParameterizedTypeReference<Map<String, Object>>() {})
                .returnResult().getResponseBody();
        return ((Number) created.get("id")).longValue();
    }

    void awaitHistory(long expected) {
        Awaitility.await().atMost(Duration.ofSeconds(5)).until(() -> history.count() == expected);
    }
}
