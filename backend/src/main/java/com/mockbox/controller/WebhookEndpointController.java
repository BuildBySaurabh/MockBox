package com.mockbox.controller;

import com.mockbox.dto.WebhookDtos;
import com.mockbox.service.WebhookEndpointService;
import com.mockbox.service.WebhookStatsService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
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
@RequestMapping("/api/webhooks")
@Tag(name = "Webhook endpoints")
public class WebhookEndpointController {

    private final WebhookEndpointService service;
    private final WebhookStatsService statsService;

    public WebhookEndpointController(WebhookEndpointService service, WebhookStatsService statsService) {
        this.service = service;
        this.statsService = statsService;
    }

    @GetMapping("/stats")
    public Mono<WebhookDtos.Stats> stats(@RequestParam(name = "since", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant since) {
        return Blocking.call(() -> statsService.stats(since));
    }

    @GetMapping("/endpoints")
    public Mono<List<WebhookDtos.Endpoint>> list() {
        return Blocking.call(service::findAll);
    }

    @GetMapping("/endpoints/{id}")
    public Mono<WebhookDtos.Endpoint> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.findById(id));
    }

    @PostMapping("/endpoints")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<WebhookDtos.Endpoint> create(@Valid @RequestBody WebhookDtos.EndpointInput input) {
        return Blocking.call(() -> service.create(input));
    }

    @PutMapping("/endpoints/{id}")
    public Mono<WebhookDtos.Endpoint> update(@PathVariable("id") Long id,
            @Valid @RequestBody WebhookDtos.EndpointInput input) {
        return Blocking.call(() -> service.update(id, input));
    }

    @PatchMapping("/endpoints/{id}/toggle")
    public Mono<WebhookDtos.Endpoint> toggle(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.toggle(id));
    }

    @DeleteMapping("/endpoints/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> delete(@PathVariable("id") Long id) {
        return Blocking.run(() -> service.delete(id));
    }
}
