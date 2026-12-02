package com.mockbox.controller;

import com.mockbox.config.MockBoxProperties;
import com.mockbox.dto.HealthResponse;
import com.mockbox.repository.MockEndpointRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@Tag(name = "Health")
public class HealthController {

    private final MockBoxProperties properties;
    private final MockEndpointRepository repository;

    public HealthController(MockBoxProperties properties, MockEndpointRepository repository) {
        this.properties = properties;
        this.repository = repository;
    }

    @GetMapping("/api/health")
    @Operation(summary = "Server and database status (never requires a token)")
    public Mono<ResponseEntity<HealthResponse>> health() {
        return Blocking.call(repository::count)
                .map(count -> response(HttpStatus.OK, "UP"))
                .onErrorResume(error -> Mono.just(response(HttpStatus.SERVICE_UNAVAILABLE, "DOWN")));
    }

    private ResponseEntity<HealthResponse> response(HttpStatus status, String value) {
        return ResponseEntity.status(status)
                .body(new HealthResponse(value, properties.version(), properties.authRequired()));
    }
}
