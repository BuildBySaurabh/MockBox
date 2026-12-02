package com.mockbox.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "mockbox")
public record MockBoxProperties(
        String version,
        String adminToken,
        boolean allowUnauthenticated,
        List<String> allowedHosts,
        List<String> allowedOrigins,
        int maxRequestBodyBytes) {

    private static final int BODY_LIMIT_CEILING = 1_048_576;

    public MockBoxProperties {
        allowedHosts = allowedHosts == null ? List.of() : List.copyOf(allowedHosts);
        allowedOrigins = allowedOrigins == null ? List.of() : List.copyOf(allowedOrigins);
        if (maxRequestBodyBytes <= 0 || maxRequestBodyBytes > BODY_LIMIT_CEILING) {
            throw new IllegalArgumentException(
                    "mockbox.max-request-body-bytes must be between 1 and " + BODY_LIMIT_CEILING);
        }
    }

    public boolean authRequired() {
        return adminToken != null && !adminToken.isBlank();
    }
}
