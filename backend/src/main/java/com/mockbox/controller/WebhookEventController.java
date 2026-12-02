package com.mockbox.controller;

import com.mockbox.dto.PageResponse;
import com.mockbox.dto.ReplaySummary;
import com.mockbox.dto.WebhookDtos;
import com.mockbox.service.WebhookEventService;
import com.mockbox.service.WebhookReplayService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import org.springframework.format.annotation.DateTimeFormat;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/webhooks")
@Tag(name = "Webhook events and replay")
public class WebhookEventController {

    private final WebhookEventService events;
    private final WebhookReplayService replays;

    public WebhookEventController(WebhookEventService events, WebhookReplayService replays) {
        this.events = events;
        this.replays = replays;
    }

    @GetMapping("/events")
    public Mono<PageResponse<WebhookDtos.EventSummary>> search(
            @RequestParam(name = "endpointId", required = false) Long endpointId,
            @RequestParam(name = "method", required = false) String method,
            @RequestParam(name = "status", required = false) Integer status,
            @RequestParam(name = "result", required = false) String result,
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "from", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(name = "to", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(name = "sort", defaultValue = "newest") String sort,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "25") int size) {
        var filter = new WebhookEventService.Filter(endpointId, method, status, result, q, from, to);
        return Blocking.call(() -> events.search(filter, sort, page, size));
    }

    @GetMapping("/events/{id}")
    public Mono<WebhookDtos.EventDetail> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> events.findById(id));
    }

    /** Always an attachment of opaque bytes, so a captured payload is never rendered. */
    @GetMapping("/events/{id}/body")
    public Mono<ResponseEntity<byte[]>> body(@PathVariable("id") Long id) {
        return Blocking.call(() -> events.rawBody(id)).map(raw -> ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + raw.fileName() + "\"")
                .header("X-Content-Type-Options", "nosniff")
                .body(raw.bytes()));
    }

    @GetMapping("/events/{id}/curl")
    public Mono<WebhookDtos.CurlExport> curl(@PathVariable("id") Long id,
            @RequestParam(name = "url", required = false) String url) {
        return Blocking.call(() -> events.curl(id, url));
    }

    @DeleteMapping("/events/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> delete(@PathVariable("id") Long id) {
        return Blocking.run(() -> events.delete(id));
    }

    @DeleteMapping("/events")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> clear(@RequestParam(name = "endpointId", required = false) Long endpointId) {
        return Blocking.run(() -> events.clear(endpointId));
    }

    @PostMapping("/events/{id}/replay")
    public Mono<WebhookDtos.ReplayDetail> replay(@PathVariable("id") Long id,
            @Valid @RequestBody WebhookDtos.ReplayInput input) {
        return Blocking.call(() -> replays.replay(id, input));
    }

    @GetMapping("/replays")
    public Mono<PageResponse<ReplaySummary>> history(
            @RequestParam(name = "eventId", required = false) Long eventId,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "25") int size) {
        return Blocking.call(() -> replays.search(eventId, page, size));
    }

    @GetMapping("/replays/{id}")
    public Mono<WebhookDtos.ReplayDetail> replayDetail(@PathVariable("id") Long id) {
        return Blocking.call(() -> replays.findById(id));
    }
}
