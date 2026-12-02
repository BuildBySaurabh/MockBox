package com.mockbox.engine;

import com.mockbox.chaos.ChaosEngine;
import com.mockbox.chaos.FaultType;
import com.mockbox.config.MockBoxProperties;
import com.mockbox.dto.ApiError;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.service.CapturedRequest;
import com.mockbox.service.RequestCaptureService;
import com.mockbox.validation.PathRules;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.buffer.DataBuffer;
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

/** Generic handler for every /mock/** request. */
@Component
public class MockRequestHandler {

    private static final Logger log = LoggerFactory.getLogger(MockRequestHandler.class);
    private static final String PREFIX = "/mock";

    private final MockResolver resolver;
    private final RequestCaptureService captureService;
    private final MockBoxProperties properties;
    private final JsonColumns json;

    private final ChaosInjector chaos;

    MockRequestHandler(MockResolver resolver, RequestCaptureService captureService,
            MockBoxProperties properties, JsonColumns json, ChaosInjector chaos) {
        this.chaos = chaos;
        this.resolver = resolver;
        this.captureService = captureService;
        this.properties = properties;
        this.json = json;
    }

    private record Reply(Long endpointId, int status, Map<String, String> headers, String body) {}

    private record Payload(String text, boolean tooLarge) {}

    public Mono<ServerResponse> handle(ServerRequest request) {
        Instant receivedAt = Instant.now();
        long started = System.nanoTime();
        String method = request.method().name();
        String path = mockPath(request);

        return readBody(request).flatMap(payload ->
                chaos.plan(request, ChaosEngine.MOCK, null, path, PREFIX + path).flatMap(planned -> {
                    ChaosInjector.Fault fault = planned.orElse(null);
                    Incoming in = new Incoming(request, method, path, payload, receivedAt, started);
                    if (fault == null) {
                        return lookup(method, path, payload).flatMap(reply -> send(in, reply));
                    }
                    if (fault.type() == FaultType.LATENCY) {
                        return lookup(method, path, payload).flatMap(reply -> {
                            String original = "Served HTTP " + reply.status();
                            return fault.after(original, Mono.defer(() -> {
                                fault.applied(original, elapsed(started));
                                Map<String, String> headers = new LinkedHashMap<>(reply.headers());
                                headers.putAll(fault.markers());
                                return send(in, new Reply(reply.endpointId(), reply.status(), headers, reply.body()));
                            }));
                        });
                    }
                    String original = "The mock was not called";
                    return fault.after(original, Mono.defer(() -> {
                        fault.applied(original, elapsed(started));
                        // A closed connection has no response, so only the chaos log records it.
                        return fault.closesConnection() ? chaos.terminate(request)
                                : send(in, new Reply(null, fault.status(), fault.headers(), fault.body()));
                    }));
                }));
    }

    private record Incoming(ServerRequest request, String method, String path, Payload payload,
            Instant receivedAt, long started) {}

    private Mono<Reply> lookup(String method, String path, Payload payload) {
        if (payload.tooLarge()) {
            return Mono.just(error(413, "PAYLOAD_TOO_LARGE", "Request body exceeds "
                    + properties.maxRequestBodyBytes() + " bytes.", path, null));
        }
        return Mono.fromCallable(() -> resolver.resolve(method, path))
                .subscribeOn(Schedulers.boundedElastic())
                .map(match -> toReply(match, method, path))
                .onErrorResume(ex -> {
                    log.error("Mock lookup failed: {}", ex.getClass().getName());
                    return Mono.just(error(503, "DATABASE_ERROR",
                            "MockBox could not look up this endpoint.", path, null));
                });
    }

    private Mono<ServerResponse> send(Incoming in, Reply result) {
        captureService.captureAsync(new CapturedRequest(
                result.endpointId(), in.method(), in.path(),
                new LinkedHashMap<>(in.request().queryParams()),
                copy(in.request().headers().asHttpHeaders()),
                in.payload().text(), result.status(), result.headers(), result.body(),
                elapsed(in.started()), in.receivedAt()));
        return write(result);
    }

    private static long elapsed(long started) {
        return (System.nanoTime() - started) / 1_000_000;
    }

    /** Raw (still encoded) path after the /mock prefix, so no decoding tricks affect matching. */
    private static String mockPath(ServerRequest request) {
        String raw = request.uri().getRawPath();
        int index = raw.indexOf('/', 1);
        String remainder = index < 0 ? "/" : raw.substring(index);
        return PathRules.normalize(remainder.isEmpty() ? "/" : remainder);
    }

    private Mono<Payload> readBody(ServerRequest request) {
        int limit = properties.maxRequestBodyBytes();
        if (request.headers().contentLength().orElse(0) > limit) {
            return Mono.just(new Payload(null, true));
        }
        // join() also enforces the limit for chunked requests with no Content-Length.
        return DataBufferUtils.join(request.body(BodyExtractors.toDataBuffers()), limit)
                .map(buffer -> new Payload(drain(buffer), false))
                .defaultIfEmpty(new Payload(null, false))
                .onErrorResume(DataBufferLimitException.class, ex -> Mono.just(new Payload(null, true)));
    }

    private static String drain(DataBuffer buffer) {
        try {
            return buffer.readableByteCount() == 0 ? null : buffer.toString(StandardCharsets.UTF_8);
        } finally {
            DataBufferUtils.release(buffer);
        }
    }

    private Reply toReply(Optional<MockMatch> match, String method, String path) {
        if (match.isEmpty()) {
            return error(404, "MOCK_NOT_FOUND",
                    "No mock endpoint is configured for " + method + " " + path + ".", path, null);
        }
        MockMatch found = match.get();
        if (!found.enabled()) {
            return error(503, "ENDPOINT_DISABLED",
                    "The mock endpoint for " + method + " " + path + " is disabled.", path, found.endpointId());
        }
        Map<String, String> headers = new LinkedHashMap<>(found.headers());
        boolean hasContentType = headers.keySet().stream().anyMatch(HttpHeaders.CONTENT_TYPE::equalsIgnoreCase);
        if (!hasContentType && found.body() != null) {
            headers.put(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE);
        }
        return new Reply(found.endpointId(), found.status(), headers, found.body());
    }

    private Reply error(int status, String code, String message, String path, Long endpointId) {
        String body = json.write(ApiError.of(status, code, message, PREFIX + path));
        return new Reply(endpointId, status,
                Map.of(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE), body);
    }

    private static Mono<ServerResponse> write(Reply reply) {
        ServerResponse.BodyBuilder builder = ServerResponse.status(reply.status()).headers(headers -> {
            reply.headers().forEach(headers::set);
            // Set last: mock content must never run as script on the MockBox origin.
            headers.set("X-Content-Type-Options", "nosniff");
            headers.set("Content-Security-Policy", "sandbox");
        });
        // Bytes, so the configured Content-Type is sent unchanged.
        return reply.body() == null
                ? builder.build()
                : builder.bodyValue(reply.body().getBytes(StandardCharsets.UTF_8));
    }

    private static Map<String, List<String>> copy(HttpHeaders headers) {
        Map<String, List<String>> result = new LinkedHashMap<>();
        headers.forEach((name, values) -> result.put(name, List.copyOf(values)));
        return result;
    }
}
