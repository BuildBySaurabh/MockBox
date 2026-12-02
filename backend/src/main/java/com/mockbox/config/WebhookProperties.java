package com.mockbox.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "mockbox.webhooks")
public record WebhookProperties(
        String publicBaseUrl,
        int maxBodyBytes,
        int rateLimitPerMinute,
        String replayAllowedTargets,
        int replayTimeoutSeconds,
        int replayMaxResponseBytes) {

    private static final int BODY_CEILING = 1_048_576;

    public WebhookProperties {
        publicBaseUrl = publicBaseUrl == null ? "" : publicBaseUrl.replaceAll("/+$", "");
        replayAllowedTargets = replayAllowedTargets == null ? "" : replayAllowedTargets;
        if (maxBodyBytes < 1 || maxBodyBytes > BODY_CEILING
                || replayMaxResponseBytes < 1 || replayMaxResponseBytes > BODY_CEILING) {
            throw new IllegalArgumentException("Webhook body limits must be between 1 and " + BODY_CEILING);
        }
        if (rateLimitPerMinute < 1 || replayTimeoutSeconds < 1 || replayTimeoutSeconds > 60) {
            throw new IllegalArgumentException("Invalid webhook rate limit or replay timeout");
        }
    }
}
