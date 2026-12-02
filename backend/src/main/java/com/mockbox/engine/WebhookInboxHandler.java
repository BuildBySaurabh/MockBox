package com.mockbox.engine;

import com.mockbox.chaos.ChaosEngine;
import com.mockbox.config.WebhookProperties;
import com.mockbox.dto.ApiError;
import com.mockbox.entity.WebhookOutcome;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.outbound.FixedWindowLimiter;
import com.mockbox.service.WebhookCaptureService;
import com.mockbox.validation.SecretHasher;
import com.mockbox.validation.SensitiveDataRedactor;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.buffer.DataBufferLimitException;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.BodyExtractors;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

/**
 * Public webhook receiver. Unlike mock capture, saving happens before the reply, so a sender is
 * only told "received" once the event is stored.
 */
@Component
public class WebhookInboxHandler {

    private static final Logger log = LoggerFactory.getLogger(WebhookInboxHandler.class);

    private final WebhookCaptureService captures;
    private final WebhookProperties properties;
    private final JsonColumns json;
    private final FixedWindowLimiter limiter;

    private final ChaosInjector chaos;

    public WebhookInboxHandler(WebhookCaptureService captures, WebhookProperties properties, JsonColumns json,
            ChaosInjector chaos) {
        this.chaos = chaos;
        this.captures = captures;
        this.properties = properties;
        this.json = json;
        this.limiter = new FixedWindowLimiter(properties.rateLimitPerMinute(), 60_000, System::currentTimeMillis);
    }

    private record Payload(byte[] bytes, long size, boolean tooLarge) {}

    private record Rejection(WebhookOutcome outcome, int status, String message) {}

    public Mono<ServerResponse> handle(ServerRequest request) {
        Instant receivedAt = Instant.now();
        long started = System.nanoTime();
        String publicId = request.pathVariable("publicId");

        return Mono.fromCallable(() -> captures.findTarget(publicId))
                .subscribeOn(Schedulers.boundedElastic())
                .flatMap(found -> {
                    if (found.isEmpty()) {
                        return error(request, 404, "WEBHOOK_NOT_FOUND", "Unknown webhook URL.");
                    }
                    // Checked only for real endpoints, so random ids cannot grow the limiter.
                    if (!limiter.tryAcquire(publicId)) {
                        return error(request, 429, "RATE_LIMITED", "Too many requests for this webhook.");
                    }
                    return readBody(request).flatMap(payload ->
                            store(request, found.get(), payload, receivedAt, started));
                })
                .onErrorResume(ex -> {
                    log.error("Webhook capture failed: {}", ex.getClass().getName());
                    return error(request, 503, "CAPTURE_FAILED", "The webhook could not be stored. Retry later.");
                });
    }

    private Mono<ServerResponse> store(ServerRequest request, WebhookCaptureService.Target target,
            Payload payload, Instant receivedAt, long started) {
        String method = request.method().name();
        Optional<Rejection> rejection = judge(request, target, method, payload, receivedAt);
        // Rejected deliveries never receive chaos, so a fault cannot hide an authentication failure.
        Mono<Optional<ChaosInjector.Fault>> planned = rejection.isPresent()
                ? Mono.just(Optional.empty())
                : chaos.plan(request, ChaosEngine.WEBHOOK, target.id(), "", "Webhook " + target.id());
        return planned.flatMap(fault -> save(request, target, payload, receivedAt, started, rejection,
                fault.orElse(null)));
    }

    private Mono<ServerResponse> save(ServerRequest request, WebhookCaptureService.Target target, Payload payload,
            Instant receivedAt, long started, Optional<Rejection> rejection, ChaosInjector.Fault fault) {
        String method = request.method().name();
        boolean replaced = fault != null && fault.replacesResponse();
        int status = replaced ? fault.status() : rejection.map(Rejection::status).orElse(200);
        HttpHeaders headers = request.headers().asHttpHeaders();
        Map<String, List<String>> headerCopy = new LinkedHashMap<>();
        headers.forEach((name, values) -> headerCopy.put(name, List.copyOf(values)));

        var incoming = new WebhookCaptureService.Incoming(
                method, safeUrl(request.uri()), new LinkedHashMap<>(request.queryParams()), headerCopy,
                headers.getFirst(HttpHeaders.CONTENT_TYPE),
                request.remoteAddress().map(InetSocketAddress::getAddress)
                        .map(a -> a.getHostAddress()).orElse(null),
                // Rejected payloads are not kept: only their size is recorded.
                rejection.isPresent() ? null : payload.bytes(), payload.size(),
                rejection.map(Rejection::outcome).orElse(WebhookOutcome.RECEIVED), status, receivedAt, started);

        Mono<ServerResponse> stored = Mono.fromCallable(() -> captures.save(target.id(), incoming, id ->
                        replaced ? fault.body() : rejection
                        .map(r -> json.write(ApiError.of(r.status(), r.outcome().name(), r.message(),
                                request.path())))
                        .orElseGet(() -> json.write(Map.of("received", true, "eventId", id)))))
                .subscribeOn(Schedulers.boundedElastic())
                .flatMap(saved -> {
                    if (fault == null) {
                        return reply(status, saved.responseBody());
                    }
                    String original = "The event was stored";
                    return fault.after(original, Mono.defer(() -> {
                        fault.applied(original, (System.nanoTime() - started) / 1_000_000);
                        if (fault.closesConnection()) {
                            return chaos.terminate(request);
                        }
                        Map<String, String> extra = replaced ? fault.headers() : fault.markers();
                        ServerResponse.BodyBuilder builder = ServerResponse.status(replaced ? fault.status() : 200)
                                .headers(out -> {
                                    out.setContentType(MediaType.APPLICATION_JSON);
                                    extra.forEach(out::set);
                                });
                        return builder.bodyValue(saved.responseBody().getBytes(StandardCharsets.UTF_8));
                    }));
                });
        return stored;
    }

    private Optional<Rejection> judge(ServerRequest request, WebhookCaptureService.Target target, String method,
            Payload payload, Instant now) {
        if (!target.enabled()) {
            return reject(WebhookOutcome.REJECTED_DISABLED, 403, "This webhook endpoint is disabled.");
        }
        if (target.expiresAt() != null && !target.expiresAt().isAfter(now)) {
            return reject(WebhookOutcome.REJECTED_EXPIRED, 410, "This webhook endpoint has expired.");
        }
        if (target.secretHash() != null && !SecretHasher.matches(suppliedSecret(request), target.secretHash())) {
            return reject(WebhookOutcome.REJECTED_AUTH, 401, "A valid webhook secret is required.");
        }
        if (!target.methods().contains(method)) {
            return reject(WebhookOutcome.REJECTED_METHOD, 405, "This HTTP method is not allowed here.");
        }
        if (payload.tooLarge()) {
            return reject(WebhookOutcome.REJECTED_TOO_LARGE, 413,
                    "The body exceeds " + properties.maxBodyBytes() + " bytes.");
        }
        return Optional.empty();
    }

    private static Optional<Rejection> reject(WebhookOutcome outcome, int status, String message) {
        return Optional.of(new Rejection(outcome, status, message));
    }

    /** X-Webhook-Secret header, a Bearer token, or a "token" query parameter. All are redacted. */
    private static String suppliedSecret(ServerRequest request) {
        String header = request.headers().firstHeader("X-Webhook-Secret");
        if (header != null) {
            return header;
        }
        String authorization = request.headers().firstHeader(HttpHeaders.AUTHORIZATION);
        if (authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return authorization.substring(7).trim();
        }
        return request.queryParams().getFirst("token");
    }

    private static String safeUrl(URI uri) {
        String url = uri.getScheme() + "://" + uri.getRawAuthority() + uri.getRawPath();
        return uri.getRawQuery() == null ? url : url + "?" + SensitiveDataRedactor.redactQuery(uri.getRawQuery());
    }

    private Mono<Payload> readBody(ServerRequest request) {
        int limit = properties.maxBodyBytes();
        long declared = request.headers().contentLength().orElse(0);
        if (declared > limit) {
            return Mono.just(new Payload(null, declared, true));
        }
        return DataBufferUtils.join(request.body(BodyExtractors.toDataBuffers()), limit)
                .map(buffer -> {
                    try {
                        byte[] bytes = new byte[buffer.readableByteCount()];
                        buffer.read(bytes);
                        return new Payload(bytes, bytes.length, false);
                    } finally {
                        DataBufferUtils.release(buffer);
                    }
                })
                .defaultIfEmpty(new Payload(null, 0, false))
                // For chunked requests the true size is unknown: record "more than the limit".
                .onErrorResume(DataBufferLimitException.class,
                        ex -> Mono.just(new Payload(null, limit + 1L, true)));
    }

    private Mono<ServerResponse> error(ServerRequest request, int status, String code, String message) {
        return reply(status, json.write(ApiError.of(status, code, message, request.path())));
    }

    private static Mono<ServerResponse> reply(int status, String body) {
        return ServerResponse.status(status).contentType(MediaType.APPLICATION_JSON).bodyValue(body);
    }
}
