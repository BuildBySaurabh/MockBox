package com.mockbox.controller;

import com.mockbox.dto.EndpointRequest;
import com.mockbox.dto.EndpointResponse;
import com.mockbox.service.MockEndpointService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/endpoints")
@Tag(name = "Mock endpoints")
public class MockEndpointController {

    private final MockEndpointService service;

    public MockEndpointController(MockEndpointService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "List all mock endpoints")
    public Mono<List<EndpointResponse>> list() {
        return Blocking.call(service::findAll);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get one mock endpoint")
    public Mono<EndpointResponse> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.findById(id));
    }

    @PostMapping
    @Operation(summary = "Create a mock endpoint")
    public Mono<ResponseEntity<EndpointResponse>> create(@Valid @RequestBody EndpointRequest request) {
        return Blocking.call(() -> service.create(request))
                .map(created -> ResponseEntity.created(URI.create("/api/endpoints/" + created.id())).body(created));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Replace a mock endpoint")
    public Mono<EndpointResponse> update(@PathVariable("id") Long id, @Valid @RequestBody EndpointRequest request) {
        return Blocking.call(() -> service.update(id, request));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a mock endpoint; captured history is kept")
    public Mono<Void> delete(@PathVariable("id") Long id) {
        return Blocking.run(() -> service.delete(id));
    }

    @PatchMapping("/{id}/toggle")
    @Operation(summary = "Enable or disable a mock endpoint")
    public Mono<EndpointResponse> toggle(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.toggle(id));
    }
}
