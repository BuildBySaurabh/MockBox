package com.mockbox.controller;

import com.mockbox.dto.OpenApiDtos;
import com.mockbox.service.OpenApiService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/openapi/documents")
@Tag(name = "OpenAPI import")
public class OpenApiImportController {

    private final OpenApiService service;

    public OpenApiImportController(OpenApiService service) {
        this.service = service;
    }

    @GetMapping
    public Mono<List<OpenApiDtos.Summary>> list() {
        return Blocking.call(service::findAll);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<OpenApiDtos.Detail> importDocument(@Valid @RequestBody OpenApiDtos.ImportInput input) {
        return Blocking.call(() -> service.importDocument(input));
    }

    @GetMapping("/{id}")
    public Mono<OpenApiDtos.Detail> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.findById(id));
    }

    @GetMapping("/{id}/export")
    public Mono<ResponseEntity<byte[]>> export(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.export(id)).map(raw -> ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + raw.fileName() + "\"")
                .body(raw.content().getBytes(StandardCharsets.UTF_8)));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> delete(@PathVariable("id") Long id) {
        return Blocking.run(() -> service.delete(id));
    }

    @PostMapping("/{id}/mocks")
    public Mono<List<OpenApiDtos.MockResult>> createMocks(@PathVariable("id") Long id,
            @Valid @RequestBody OpenApiDtos.MockInput input) {
        return Blocking.call(() -> service.createMocks(id, input));
    }
}
