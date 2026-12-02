package com.mockbox.controller;

import com.mockbox.config.MockBoxProperties;
import com.mockbox.config.WebhookProperties;
import com.mockbox.outbound.DestinationPolicy;
import com.mockbox.service.EnvironmentService;
import com.mockbox.service.RecordingService;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Security-relevant configuration, without any secret values. */
@RestController
@RequestMapping("/api/system")
@Tag(name = "System")
public class SystemController {

    public record Status(String version, boolean tokenRequired, boolean secretsAvailable,
            List<String> replayAllowedTargets, int maxRecordedEntries) {}

    private final MockBoxProperties properties;
    private final WebhookProperties webhooks;
    private final EnvironmentService environments;

    public SystemController(MockBoxProperties properties, WebhookProperties webhooks,
            EnvironmentService environments) {
        this.properties = properties;
        this.webhooks = webhooks;
        this.environments = environments;
    }

    @GetMapping("/status")
    public Status status() {
        return new Status(properties.version(), properties.authRequired(), environments.secretsAvailable(),
                DestinationPolicy.parseList(webhooks.replayAllowedTargets()), RecordingService.MAX_ENTRIES);
    }
}
