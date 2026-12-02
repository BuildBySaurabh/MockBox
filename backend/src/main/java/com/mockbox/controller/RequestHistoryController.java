package com.mockbox.controller;

import com.mockbox.dto.PageResponse;
import com.mockbox.dto.RequestDetail;
import com.mockbox.dto.RequestSummary;
import com.mockbox.service.RequestHistoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/requests")
@Tag(name = "Request history")
public class RequestHistoryController {

    private final RequestHistoryService service;

    public RequestHistoryController(RequestHistoryService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Search captured requests, newest first. 'from' is inclusive, 'to' exclusive.")
    public Mono<PageResponse<RequestSummary>> search(
            @RequestParam(name = "method", required = false) String method,
            @RequestParam(name = "status", required = false) Integer status,
            @RequestParam(name = "path", required = false) String path,
            @RequestParam(name = "endpointId", required = false) Long endpointId,
            @RequestParam(name = "from", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(name = "to", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "25") int size) {
        var filter = new RequestHistoryService.Filter(method, status, path, endpointId, from, to);
        return Blocking.call(() -> service.search(filter, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get one captured request")
    public Mono<RequestDetail> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> service.findById(id));
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete all captured requests")
    public Mono<Void> clear() {
        return Blocking.run(service::clear);
    }
}
