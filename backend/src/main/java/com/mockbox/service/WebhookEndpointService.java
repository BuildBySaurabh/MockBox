package com.mockbox.service;

import com.mockbox.dto.ApiError.FieldIssue;
import com.mockbox.dto.WebhookDtos;
import com.mockbox.entity.HttpVerb;
import com.mockbox.entity.WebhookEndpoint;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.WebhookMapper;
import com.mockbox.repository.WebhookEndpointRepository;
import com.mockbox.repository.WebhookEventRepository;
import com.mockbox.validation.SecretHasher;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class WebhookEndpointService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int MIN_SECRET_LENGTH = 8;

    private final WebhookEndpointRepository endpoints;
    private final WebhookEventRepository events;
    private final WebhookMapper mapper;

    public WebhookEndpointService(WebhookEndpointRepository endpoints, WebhookEventRepository events,
            WebhookMapper mapper) {
        this.endpoints = endpoints;
        this.events = events;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<WebhookDtos.Endpoint> findAll() {
        Map<Long, long[]> counts = counts();
        return endpoints.findAllByOrderByCreatedAtDescIdDesc().stream().map(e -> toDto(e, counts)).toList();
    }

    @Transactional(readOnly = true)
    public WebhookDtos.Endpoint findById(Long id) {
        return toDto(require(id), counts());
    }

    public WebhookDtos.Endpoint create(WebhookDtos.EndpointInput input) {
        WebhookEndpoint endpoint = new WebhookEndpoint();
        byte[] random = new byte[24];
        RANDOM.nextBytes(random);
        endpoint.setPublicId(Base64.getUrlEncoder().withoutPadding().encodeToString(random));
        apply(endpoint, input);
        endpoint.setEnabled(input.enabled() == null || input.enabled());
        return mapper.endpoint(endpoints.saveAndFlush(endpoint), 0, 0);
    }

    public WebhookDtos.Endpoint update(Long id, WebhookDtos.EndpointInput input) {
        WebhookEndpoint endpoint = require(id);
        apply(endpoint, input);
        if (input.enabled() != null) {
            endpoint.setEnabled(input.enabled());
        }
        return toDto(endpoints.saveAndFlush(endpoint), counts());
    }

    public WebhookDtos.Endpoint toggle(Long id) {
        WebhookEndpoint endpoint = require(id);
        endpoint.setEnabled(!endpoint.isEnabled());
        return toDto(endpoints.saveAndFlush(endpoint), counts());
    }

    /** Events and replay records are removed by the database cascade. */
    public void delete(Long id) {
        endpoints.delete(require(id));
    }

    Map<Long, long[]> counts() {
        return events.countByEndpoint().stream().collect(Collectors.toMap(
                row -> (Long) row[0],
                row -> new long[] {((Number) row[1]).longValue(), ((Number) row[2]).longValue()}));
    }

    private WebhookDtos.Endpoint toDto(WebhookEndpoint e, Map<Long, long[]> counts) {
        long[] count = counts.getOrDefault(e.getId(), new long[] {0, 0});
        return mapper.endpoint(e, count[0], count[1]);
    }

    private WebhookEndpoint require(Long id) {
        return endpoints.findById(id).orElseThrow(() -> ApiException.notFound("Webhook endpoint", id));
    }

    private void apply(WebhookEndpoint endpoint, WebhookDtos.EndpointInput input) {
        String methods = input.allowedMethods().stream()
                .map(m -> m.trim().toUpperCase(Locale.ROOT))
                .peek(m -> {
                    if (Arrays.stream(HttpVerb.values()).noneMatch(v -> v.name().equals(m))) {
                        throw invalid("allowedMethods", "Methods must be GET, POST, PUT, PATCH or DELETE.");
                    }
                })
                .distinct().sorted().collect(Collectors.joining(","));

        Instant expiresAt = input.expiresAt() == null ? null : input.expiresAt().truncatedTo(ChronoUnit.MICROS);
        // An unchanged past expiry is fine, so expired endpoints can still be edited.
        if (expiresAt != null && !Objects.equals(expiresAt, endpoint.getExpiresAt())
                && !expiresAt.isAfter(Instant.now())) {
            throw invalid("expiresAt", "Expiry must be in the future.");
        }
        if (input.secret() != null) {
            if (input.secret().isEmpty()) {
                endpoint.setSecretHash(null);
            } else if (input.secret().length() < MIN_SECRET_LENGTH || !input.secret().matches("[\\x21-\\x7E]+")) {
                throw invalid("secret", "Use at least 8 printable characters without spaces.");
            } else {
                endpoint.setSecretHash(SecretHasher.hash(input.secret()));
            }
        }
        endpoint.setName(input.name().trim());
        endpoint.setDescription(input.description() == null || input.description().isBlank()
                ? null : input.description().trim());
        endpoint.setAllowedMethods(methods);
        endpoint.setExpiresAt(expiresAt);
        endpoint.setRetentionMaxEvents(input.retentionMaxEvents());
        endpoint.setRetentionDays(input.retentionDays());
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", message,
                List.of(new FieldIssue(field, message)));
    }
}
