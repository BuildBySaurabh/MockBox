package com.mockbox.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.mockbox.repository.WebhookEndpointRepository;
import com.mockbox.repository.WebhookEventRepository;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

class WebhookTest extends IntegrationTestBase {

    private static final HttpServer DESTINATION = start();
    private static final AtomicInteger HITS = new AtomicInteger();
    private static final AtomicReference<String> LAST_BODY = new AtomicReference<>();

    @Autowired WebhookEndpointRepository webhooks;
    @Autowired WebhookEventRepository webhookEvents;

    private static HttpServer start() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/", exchange -> {
                HITS.incrementAndGet();
                LAST_BODY.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                byte[] reply = "accepted".getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Set-Cookie", "s=destination-secret");
                exchange.sendResponseHeaders(202, reply.length);
                exchange.getResponseBody().write(reply);
                exchange.close();
            });
            server.start();
            return server;
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
    }

    @DynamicPropertySource
    static void allowDestination(DynamicPropertyRegistry registry) {
        registry.add("mockbox.webhooks.replay-allowed-targets",
                () -> "127.0.0.1:" + DESTINATION.getAddress().getPort());
    }

    @AfterAll
    static void stop() {
        DESTINATION.stop(0);
    }

    @BeforeEach
    void cleanWebhooks() {
        webhooks.deleteAll(); // events and replays cascade
        HITS.set(0);
    }

    private static Map<String, Object> input(String... methods) {
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("name", "Payments");
        input.put("allowedMethods", List.of(methods));
        input.put("retentionMaxEvents", 100);
        return input;
    }

    private Map<String, Object> createWebhook(Map<String, Object> input) {
        return client.post().uri("/api/webhooks/endpoints").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(input).exchange().expectStatus().isCreated()
                .expectBody(new ParameterizedTypeReference<Map<String, Object>>() {})
                .returnResult().getResponseBody();
    }

    private static Map<String, Object> json(WebTestClient.ResponseSpec response) {
        return response.expectStatus().isOk()
                .expectBody(new ParameterizedTypeReference<Map<String, Object>>() {})
                .returnResult().getResponseBody();
    }

    private static String inbox(Map<String, Object> webhook) {
        return "/api/webhooks/inbox/" + webhook.get("publicId");
    }

    private long onlyEventId() {
        assertThat(webhookEvents.count()).isEqualTo(1);
        return webhookEvents.findAll().get(0).getId();
    }

    @Test
    void createsEndpointsWithUniqueUrls() {
        var first = createWebhook(input("POST"));
        var second = createWebhook(input("POST"));

        assertThat(first.get("publicId")).isNotEqualTo(second.get("publicId"));
        assertThat((String) first.get("url")).endsWith(inbox(first));
        assertThat(first).doesNotContainKey("secretHash");
    }

    @Test
    void capturesAnEventFromAnyOriginAndHostWithSecretsRedacted() {
        var webhook = createWebhook(input("POST"));

        client.post().uri(inbox(webhook) + "?source=a&token=query-secret")
                .header(HttpHeaders.HOST, "hooks.example.com")
                .header(HttpHeaders.ORIGIN, "https://provider.example")
                .header(HttpHeaders.AUTHORIZATION, "Bearer header-secret")
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{\"event\":\"payment.success\"}")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.received").isEqualTo(true);

        long eventId = onlyEventId();
        Map<String, Object> detail = json(client.get().uri("/api/webhooks/events/{id}", eventId).exchange());
        assertThat((String) detail.get("requestUrl")).doesNotContain("query-secret");
        assertThat((String) detail.get("rawRequest")).doesNotContain("header-secret", "query-secret");
        client.get().uri("/api/webhooks/events/{id}", eventId).exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.summary.outcome").isEqualTo("RECEIVED")
                .jsonPath("$.body.kind").isEqualTo("TEXT")
                .jsonPath("$.body.text").isEqualTo("{\"event\":\"payment.success\"}")
                .jsonPath("$.queryParameters.token[0]").isEqualTo("[REDACTED]");
        // The management API next door stays protected.
        client.get().uri("/api/webhooks/endpoints").header(HttpHeaders.HOST, "hooks.example.com")
                .exchange().expectStatus().isForbidden();
    }

    @Test
    void preservesBinaryBodiesExactly() {
        var webhook = createWebhook(input("PUT"));
        byte[] payload = {0, 1, 2, (byte) 255, 10};

        client.put().uri(inbox(webhook)).contentType(MediaType.APPLICATION_OCTET_STREAM).bodyValue(payload)
                .exchange().expectStatus().isOk();

        long id = onlyEventId();
        client.get().uri("/api/webhooks/events/{id}", id).exchange()
                .expectBody().jsonPath("$.body.kind").isEqualTo("BINARY");
        client.get().uri("/api/webhooks/events/{id}/body", id).exchange()
                .expectHeader().valueMatches(HttpHeaders.CONTENT_DISPOSITION, "attachment.*")
                .expectBody(byte[].class).isEqualTo(payload);
    }

    @Test
    void enforcesMethodSecretSizeAndEnabledStateAndRecordsRejections() {
        var request = input("POST");
        request.put("secret", "correct-secret");
        var webhook = createWebhook(request);

        client.post().uri(inbox(webhook)).exchange().expectStatus().isUnauthorized();
        client.post().uri(inbox(webhook)).header("X-Webhook-Secret", "correct-secret")
                .exchange().expectStatus().isOk();
        client.get().uri(inbox(webhook) + "?token=correct-secret").exchange().expectStatus().isEqualTo(405);
        client.post().uri(inbox(webhook)).header("X-Webhook-Secret", "correct-secret")
                .contentType(MediaType.TEXT_PLAIN).bodyValue("x".repeat(5000))
                .exchange().expectStatus().isEqualTo(413);
        client.patch().uri("/api/webhooks/endpoints/{id}/toggle", webhook.get("id")).exchange()
                .expectStatus().isOk();
        client.post().uri(inbox(webhook)).exchange().expectStatus().isForbidden();
        client.post().uri("/api/webhooks/inbox/unknown").exchange().expectStatus().isNotFound();

        client.get().uri("/api/webhooks/stats").exchange().expectBody()
                .jsonPath("$.totalEvents").isEqualTo(5)
                .jsonPath("$.successful").isEqualTo(1)
                .jsonPath("$.failed").isEqualTo(4);
        client.get().uri("/api/webhooks/events?result=failed&status=413").exchange()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1);
    }

    @Test
    void keepsOnlyTheConfiguredNumberOfEvents() {
        var request = input("POST");
        request.put("retentionMaxEvents", 2);
        var webhook = createWebhook(request);

        for (int i = 0; i < 4; i++) {
            client.post().uri(inbox(webhook) + "?n=" + i).exchange().expectStatus().isOk();
        }

        assertThat(webhookEvents.count()).isEqualTo(2);
        client.get().uri("/api/webhooks/events?q=n=0").exchange()
                .expectBody().jsonPath("$.totalElements").isEqualTo(0);
    }

    @Test
    void replaysOnlyWhenConfirmedAndRecordsItSeparately() {
        var webhook = createWebhook(input("POST"));
        client.post().uri(inbox(webhook)).bodyValue("original").exchange().expectStatus().isOk();
        long eventId = onlyEventId();
        assertThat(HITS).hasValue(0); // receiving never replays

        Map<String, Object> replay = new LinkedHashMap<>();
        replay.put("url", "http://127.0.0.1:" + DESTINATION.getAddress().getPort() + "/hook?token=url-secret");
        replay.put("headers", List.of(Map.of("name", "Authorization", "value", "Bearer replay-secret")));
        replay.put("useOriginalBody", true);
        replay.put("confirmed", false);
        client.post().uri("/api/webhooks/events/{id}/replay", eventId).contentType(MediaType.APPLICATION_JSON)
                .bodyValue(replay).exchange().expectStatus().isBadRequest();
        assertThat(HITS).hasValue(0);

        replay.put("confirmed", true);
        client.post().uri("/api/webhooks/events/{id}/replay", eventId).contentType(MediaType.APPLICATION_JSON)
                .bodyValue(replay).exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.summary.responseStatus").isEqualTo(202)
                .jsonPath("$.responseBody.text").isEqualTo("accepted")
                .jsonPath("$.requestHeaders.Authorization[0]").isEqualTo("[REDACTED]")
                .jsonPath("$.responseHeaders['set-cookie'][0]").isEqualTo("[REDACTED]")
                .jsonPath("$.summary.destinationUrl").isEqualTo("http://127.0.0.1:"
                        + DESTINATION.getAddress().getPort() + "/hook?token=[REDACTED]");

        assertThat(LAST_BODY).hasValue("original");
        assertThat(webhookEvents.count()).isEqualTo(1);
        client.get().uri("/api/webhooks/replays?eventId={id}", eventId).exchange()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1);
    }

    @Test
    void blocksUnlistedInternalReplayDestinations() {
        var webhook = createWebhook(input("POST"));
        client.post().uri(inbox(webhook)).exchange().expectStatus().isOk();

        client.post().uri("/api/webhooks/events/{id}/replay", onlyEventId())
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(Map.of("url", "http://169.254.169.254/latest", "headers", List.of(),
                        "useOriginalBody", true, "confirmed", true))
                .exchange().expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("DESTINATION_BLOCKED");
    }

    @Test
    void exportsAnEscapedAndMaskedCurlCommand() {
        var webhook = createWebhook(input("POST"));
        client.post().uri(inbox(webhook)).header("X-Api-Key", "key-secret")
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{\"note\":\"it's\"}")
                .exchange().expectStatus().isOk();

        Map<String, Object> export = json(client.get()
                .uri("/api/webhooks/events/{id}/curl?url=https://example.com/webhook", onlyEventId()).exchange());
        assertThat(export.get("hasRedactedValues")).isEqualTo(true);
        assertThat((String) export.get("command"))
                .startsWith("curl --globoff -X POST 'https://example.com/webhook'")
                .contains("it'\\''s")
                .doesNotContain("key-secret");
    }
}
