package com.mockbox.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.mockbox.repository.ChaosExecutionRepository;
import com.mockbox.repository.ChaosRuleRepository;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;

class ChaosTest extends IntegrationTestBase {

    @Autowired ChaosRuleRepository rules;
    @Autowired ChaosExecutionRepository executions;

    @BeforeEach
    void resetChaos() {
        send("/api/chaos/disable-all", Map.of()).expectStatus().isOk();
        rules.deleteAll();
        executions.deleteAll();
        create(endpoint("GET", "/api/users", 200, "{\"ok\":true}"));
    }

    private WebTestClient.ResponseSpec send(String uri, Object body) {
        return client.post().uri(uri).contentType(MediaType.APPLICATION_JSON).bodyValue(body).exchange();
    }

    private void master(boolean enabled) {
        client.put().uri("/api/chaos/master").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(Map.of("enabled", enabled, "confirmed", true)).exchange().expectStatus().isOk();
    }

    private static Map<String, Object> rule(String fault) {
        Map<String, Object> rule = new LinkedHashMap<>();
        rule.put("name", fault);
        rule.put("targetType", "MOCK");
        rule.put("methods", List.of("GET"));
        rule.put("pathPattern", "/api/users");
        rule.put("probability", 100);
        rule.put("priority", 0);
        rule.put("faultType", fault);
        rule.put("latencyMinMs", 150);
        rule.put("latencyMaxMs", 200);
        rule.put("statusCode", 503);
        rule.put("rateLimit", 2);
        rule.put("windowSeconds", 60);
        rule.put("retryAfterHeader", true);
        rule.put("timeoutMs", 100);
        rule.put("timeoutBehavior", "RESPOND_504");
        rule.put("durationMinutes", 5);
        return rule;
    }

    private long createRule(Map<String, Object> rule) {
        Map<String, Object> created = send("/api/chaos/rules", rule).expectStatus().isCreated()
                .expectBody(new ParameterizedTypeReference<Map<String, Object>>() {})
                .returnResult().getResponseBody();
        assertThat(created.get("state")).isEqualTo("INACTIVE");
        return ((Number) created.get("id")).longValue();
    }

    private long activeRule(Map<String, Object> rule) {
        long id = createRule(rule);
        send("/api/chaos/rules/" + id + "/activate", Map.of("confirmed", true)).expectStatus().isOk();
        master(true);
        return id;
    }

    private WebTestClient.ResponseSpec mock() {
        return client.get().uri("/mock/api/users").exchange();
    }

    private void awaitLogs(long count) {
        Awaitility.await().atMost(Duration.ofSeconds(5)).until(() -> executions.count() == count);
    }

    @Test
    void doesNothingUntilBothTheRuleAndTheMasterSwitchAreOn() {
        long id = createRule(rule("ERROR"));
        mock().expectStatus().isOk();
        send("/api/chaos/rules/" + id + "/activate", Map.of("confirmed", false)).expectStatus().isBadRequest();
        send("/api/chaos/rules/" + id + "/activate", Map.of("confirmed", true)).expectStatus().isOk()
                .expectBody().jsonPath("$.state").isEqualTo("ARMED");
        mock().expectStatus().isOk();
        master(true);
        mock().expectStatus().isEqualTo(503)
                .expectHeader().exists("X-MockBox-Chaos")
                .expectBody().jsonPath("$.chaos").isEqualTo(true);
        awaitLogs(1);
        send("/api/chaos/disable-all", Map.of()).expectStatus().isOk();
        mock().expectStatus().isOk();
    }

    @Test
    void injectsLatencyWithoutChangingTheResponse() {
        activeRule(rule("LATENCY"));
        long started = System.nanoTime();
        mock().expectStatus().isOk().expectBody().jsonPath("$.ok").isEqualTo(true);
        assertThat(Duration.ofNanos(System.nanoTime() - started)).isGreaterThanOrEqualTo(Duration.ofMillis(150));
        awaitLogs(1);
        assertThat(executions.findAll().get(0).getLatencyMs()).isGreaterThanOrEqualTo(150);
    }

    @Test
    void rateLimitsAfterTheAllowedNumber() {
        activeRule(rule("RATE_LIMIT"));
        mock().expectStatus().isOk();
        mock().expectStatus().isOk();
        mock().expectStatus().isEqualTo(429).expectHeader().exists("Retry-After");
    }

    @Test
    void simulatesAGatewayTimeout() {
        activeRule(rule("TIMEOUT"));
        mock().expectStatus().isEqualTo(504);
    }

    @Test
    void reallyClosesTheConnection() {
        activeRule(rule("CONNECTION_RESET"));
        assertThatThrownBy(this::mock).isInstanceOf(RuntimeException.class);
        awaitLogs(1);
        assertThat(executions.findAll().get(0).getResult()).isEqualTo("CONNECTION_CLOSED");
    }

    @Test
    void appliesTheHighestPriorityRuleOnly() {
        Map<String, Object> low = rule("ERROR");
        low.put("statusCode", 500);
        activeRule(low);
        Map<String, Object> high = rule("ERROR");
        high.put("priority", 10);
        activeRule(high);
        mock().expectStatus().isEqualTo(503);
        awaitLogs(1);
    }

    @Test
    void neverTouchesTheManagementApiAndEnforcesCeilings() {
        Map<String, Object> everything = rule("ERROR");
        everything.put("pathPattern", "/**");
        everything.put("methods", List.of());
        activeRule(everything);
        client.get().uri("/api/endpoints").exchange().expectStatus().isOk();
        client.get().uri("/api/health").exchange().expectStatus().isOk();

        Map<String, Object> slow = rule("LATENCY");
        slow.put("latencyMaxMs", 10_000_000);
        send("/api/chaos/rules", slow).expectStatus().isBadRequest();
    }
}
