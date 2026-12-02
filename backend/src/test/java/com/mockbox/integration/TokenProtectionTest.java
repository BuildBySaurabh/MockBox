package com.mockbox.integration;

import com.mockbox.config.ManagementAccessFilter;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = "mockbox.admin-token=test-token")
class TokenProtectionTest extends IntegrationTestBase {

    @Test
    void requiresTheTokenForManagementButNotForMocksOrHealth() {
        client.get().uri("/api/endpoints").exchange().expectStatus().isUnauthorized();
        client.get().uri("/api/endpoints").header(ManagementAccessFilter.TOKEN_HEADER, "wrong")
                .exchange().expectStatus().isUnauthorized();
        client.get().uri("/api/endpoints").header(ManagementAccessFilter.TOKEN_HEADER, "test-token")
                .exchange().expectStatus().isOk();
        client.get().uri("/api/health").exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.authRequired").isEqualTo(true);
        client.get().uri("/mock/anything").exchange().expectStatus().isNotFound();
    }
}
