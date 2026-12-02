package com.mockbox.controller;

import com.mockbox.dto.EnvironmentDtos;
import com.mockbox.service.EnvironmentService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/environments")
@Tag(name = "Environments")
public class EnvironmentController {

    private final EnvironmentService service;

    public EnvironmentController(EnvironmentService service) {
        this.service = service;
    }

    @GetMapping
    public Mono<EnvironmentDtos.Listing> list() {
        return Blocking.call(service::list);
    }

    @GetMapping("/{id}")
    public Mono<EnvironmentDtos.Environment> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.findById(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<EnvironmentDtos.Environment> create(@Valid @RequestBody EnvironmentDtos.Input input) {
        return Blocking.call(() -> service.create(input));
    }

    @PutMapping("/{id}")
    public Mono<EnvironmentDtos.Environment> update(@PathVariable("id") Long id,
            @Valid @RequestBody EnvironmentDtos.Input input) {
        return Blocking.call(() -> service.update(id, input));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> delete(@PathVariable("id") Long id) {
        return Blocking.run(() -> service.delete(id));
    }

    @PostMapping("/{id}/duplicate")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<EnvironmentDtos.Environment> duplicate(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.duplicate(id));
    }

    /** Omit {@code id} to clear the active environment. */
    @PutMapping("/active")
    public Mono<EnvironmentDtos.Listing> activate(@RequestParam(name = "id", required = false) Long id) {
        return Blocking.call(() -> service.activate(id));
    }

    /** POST, so that asking for secrets is never a link that can be followed by accident. */
    @PostMapping("/{id}/export")
    public Mono<EnvironmentDtos.Transfer> export(@PathVariable("id") Long id,
            @RequestBody EnvironmentDtos.ExportRequest request) {
        return Blocking.call(() -> service.export(id, request));
    }

    @PostMapping("/import")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<EnvironmentDtos.Environment> importFile(@Valid @RequestBody EnvironmentDtos.Transfer file) {
        return Blocking.call(() -> service.importEnvironment(file));
    }
}
