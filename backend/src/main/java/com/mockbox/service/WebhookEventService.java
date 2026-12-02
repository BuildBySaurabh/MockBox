package com.mockbox.service;

import com.mockbox.dto.PageResponse;
import com.mockbox.dto.WebhookDtos;
import com.mockbox.entity.WebhookEvent;
import com.mockbox.entity.WebhookOutcome;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.WebhookMapper;
import com.mockbox.outbound.CurlCommandBuilder;
import com.mockbox.repository.WebhookEventRepository;
import com.mockbox.validation.SensitiveDataRedactor;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.net.URI;
import java.net.URISyntaxException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class WebhookEventService {

    public record Filter(Long endpointId, String method, Integer status, String result, String search,
            Instant from, Instant to) {}

    public record RawBody(byte[] bytes, String fileName) {}

    private final WebhookEventRepository events;
    private final EntityManager entityManager;
    private final WebhookMapper mapper;

    public WebhookEventService(WebhookEventRepository events, EntityManager entityManager, WebhookMapper mapper) {
        this.events = events;
        this.entityManager = entityManager;
        this.mapper = mapper;
    }

    /** Selects summary columns only: loading bodies for a whole page could use a lot of memory. */
    public PageResponse<WebhookDtos.EventSummary> search(Filter filter, String sort, int page, int size) {
        if (page < 0 || size < 1 || size > 100 || page > 1_000_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                    "page must be 0 or more and size between 1 and 100.");
        }
        Specification<WebhookEvent> spec = specification(filter);
        CriteriaBuilder builder = entityManager.getCriteriaBuilder();
        CriteriaQuery<WebhookDtos.EventSummary> query = builder.createQuery(WebhookDtos.EventSummary.class);
        Root<WebhookEvent> root = query.from(WebhookEvent.class);
        var endpoint = root.join("endpoint");
        query.select(builder.construct(WebhookDtos.EventSummary.class,
                root.get("id"), endpoint.get("id"), endpoint.get("name"), root.get("method"),
                root.get("contentType"), root.get("bodySize"), root.get("outcome"), root.get("responseStatus"),
                root.get("durationMs"), root.get("receivedAt")));
        query.where(spec.toPredicate(root, query, builder));
        List<Order> order = new ArrayList<>();
        switch (sort) {
            case "oldest" -> order.add(builder.asc(root.get("id")));
            case "slowest" -> {
                order.add(builder.desc(root.get("durationMs")));
                order.add(builder.desc(root.get("id")));
            }
            default -> order.add(builder.desc(root.get("id")));
        }
        query.orderBy(order);
        List<WebhookDtos.EventSummary> items = entityManager.createQuery(query)
                .setFirstResult(page * size).setMaxResults(size).getResultList();
        long total = events.count(spec);
        return new PageResponse<>(items, page, size, total, (int) ((total + size - 1) / size));
    }

    public WebhookDtos.EventDetail findById(Long id) {
        return mapper.event(require(id));
    }

    public RawBody rawBody(Long id) {
        WebhookEvent event = require(id);
        if (event.getBodyBase64() == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NO_BODY", "This event has no stored body.");
        }
        return new RawBody(Base64.getDecoder().decode(event.getBodyBase64()), bodyFileName(id));
    }

    public WebhookDtos.CurlExport curl(Long id, String destination) {
        WebhookEvent event = require(id);
        WebhookDtos.EventDetail detail = mapper.event(event);
        String url = destination == null || destination.isBlank() ? detail.requestUrl() : redactedUrl(destination);
        boolean binary = "BINARY".equals(detail.body().kind());
        String command = CurlCommandBuilder.build(event.getMethod(), url, detail.headers(),
                detail.body().text(), binary ? bodyFileName(id) : null);
        return new WebhookDtos.CurlExport(command, "webhook-event-" + id + ".sh",
                binary ? bodyFileName(id) : null, command.contains(SensitiveDataRedactor.REDACTED));
    }

    @Transactional
    public void delete(Long id) {
        events.delete(require(id));
    }

    @Transactional
    public void clear(Long endpointId) {
        if (endpointId == null) {
            events.deleteAllEvents();
        } else {
            events.deleteByEndpoint(endpointId);
        }
    }

    private static String bodyFileName(Long id) {
        return "webhook-event-" + id + "-body.bin";
    }

    private static String redactedUrl(String url) {
        try {
            URI uri = new URI(url.trim());
            if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getScheme() == null
                    || !uri.getScheme().toLowerCase(Locale.ROOT).matches("https?")) {
                throw new URISyntaxException(url, "unsupported");
            }
        } catch (URISyntaxException ex) {
            throw ApiException.invalidField("VALIDATION_FAILED", "url",
                    "Enter a full http or https URL without credentials.");
        }
        int query = url.indexOf('?');
        return query < 0 ? url.trim()
                : url.substring(0, query + 1).trim() + SensitiveDataRedactor.redactQuery(url.substring(query + 1).trim());
    }

    WebhookEvent require(Long id) {
        return events.findById(id).orElseThrow(() -> ApiException.notFound("Webhook event", id));
    }

    private static Specification<WebhookEvent> specification(Filter filter) {
        return (root, query, builder) -> {
            List<Predicate> where = new ArrayList<>();
            if (filter.endpointId() != null) {
                where.add(builder.equal(root.get("endpoint").get("id"), filter.endpointId()));
            }
            if (filter.method() != null && !filter.method().isBlank()) {
                where.add(builder.equal(root.get("method"), filter.method().toUpperCase(Locale.ROOT)));
            }
            if (filter.status() != null) {
                where.add(builder.equal(root.get("responseStatus"), filter.status()));
            }
            if ("success".equals(filter.result())) {
                where.add(builder.equal(root.get("outcome"), WebhookOutcome.RECEIVED));
            } else if ("failed".equals(filter.result())) {
                where.add(builder.notEqual(root.get("outcome"), WebhookOutcome.RECEIVED));
            }
            if (filter.search() != null && !filter.search().isBlank()) {
                String like = "%" + filter.search().toLowerCase(Locale.ROOT)
                        .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                where.add(builder.or(
                        builder.like(builder.lower(root.get("requestUrl")), like, '!'),
                        builder.like(builder.lower(root.get("requestHeaders")), like, '!')));
            }
            if (filter.from() != null) {
                where.add(builder.greaterThanOrEqualTo(root.get("receivedAt"), filter.from()));
            }
            if (filter.to() != null) {
                where.add(builder.lessThan(root.get("receivedAt"), filter.to()));
            }
            return builder.and(where.toArray(Predicate[]::new));
        };
    }
}
