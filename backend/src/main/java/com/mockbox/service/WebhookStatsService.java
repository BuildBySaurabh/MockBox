package com.mockbox.service;

import com.mockbox.dto.WebhookDtos;
import com.mockbox.entity.WebhookOutcome;
import com.mockbox.repository.WebhookEventRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WebhookStatsService {

    private final WebhookEndpointService endpoints;
    private final WebhookEventService eventSearch;
    private final WebhookEventRepository events;

    public WebhookStatsService(WebhookEndpointService endpoints, WebhookEventService eventSearch,
            WebhookEventRepository events) {
        this.endpoints = endpoints;
        this.eventSearch = eventSearch;
        this.events = events;
    }

    /** @param since start of "today" in the viewer's time zone; defaults to UTC midnight */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public WebhookDtos.Stats stats(Instant since) {
        Instant today = since != null ? since : Instant.now().truncatedTo(ChronoUnit.DAYS);
        List<WebhookDtos.Endpoint> all = endpoints.findAll();
        long total = events.count();
        long successful = events.countByOutcome(WebhookOutcome.RECEIVED);
        var recent = eventSearch.search(
                new WebhookEventService.Filter(null, null, null, null, null, null, null), "newest", 0, 8).items();
        var activity = all.stream()
                .map(e -> new WebhookDtos.EndpointActivity(
                        e.id(), e.name(), e.status(), e.eventCount(), e.failedCount(), e.lastReceivedAt()))
                .sorted(Comparator.comparingLong(WebhookDtos.EndpointActivity::events).reversed())
                .toList();
        return new WebhookDtos.Stats(all.size(), total, events.countByReceivedAtGreaterThanEqual(today),
                successful, total - successful, recent, activity);
    }
}
