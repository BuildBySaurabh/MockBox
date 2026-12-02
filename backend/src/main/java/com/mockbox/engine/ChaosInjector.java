package com.mockbox.engine;

import com.mockbox.chaos.ChaosEngine;
import com.mockbox.chaos.FaultType;
import com.mockbox.entity.ChaosExecution;
import com.mockbox.service.ChaosRuntime;
import io.netty.channel.ChannelOption;
import java.net.InetSocketAddress;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequestDecorator;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import reactor.netty.http.server.HttpServerRequest;

/** Applies a chaos plan. Only the public mock and webhook handlers call this. */
@Component
public class ChaosInjector {

    private static final Logger log = LoggerFactory.getLogger(ChaosInjector.class);
    public static final String MARKER_HEADER = "X-MockBox-Chaos";
    public static final String REQUEST_ID_HEADER = "X-MockBox-Request-Id";

    private final ChaosRuntime runtime;

    ChaosInjector(ChaosRuntime runtime) {
        this.runtime = runtime;
    }

    /** One planned fault for one request. */
    public final class Fault {
        private final ChaosRuntime.Plan plan;
        private final ChaosEngine.Request target;
        private final String label;
        private final String requestId = UUID.randomUUID().toString();
        private final AtomicBoolean logged = new AtomicBoolean();

        private Fault(ChaosRuntime.Plan plan, ChaosEngine.Request target, String label) {
            this.plan = plan;
            this.target = target;
            this.label = label;
        }

        public FaultType type() {
            return plan.decision().rule().fault();
        }

        public boolean closesConnection() {
            return type() == FaultType.CONNECTION_RESET
                    || type() == FaultType.TIMEOUT && plan.decision().status() == 0;
        }

        /** True when MockBox's normal response is not sent. */
        public boolean replacesResponse() {
            return type() != FaultType.LATENCY;
        }

        public int status() {
            return plan.decision().status();
        }

        public String body() {
            if (plan.responseBody() != null) {
                return plan.responseBody();
            }
            return "{\"chaos\":true,\"status\":" + status() + ",\"ruleId\":" + plan.decision().rule().id()
                    + ",\"message\":\"Simulated by a MockBox chaos rule. This is not a real error.\"}";
        }

        public Map<String, String> headers() {
            Map<String, String> headers = new LinkedHashMap<>(plan.responseHeaders());
            if (headers.keySet().stream().noneMatch(HttpHeaders.CONTENT_TYPE::equalsIgnoreCase)) {
                headers.put(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE);
            }
            if (type() == FaultType.RATE_LIMIT && plan.retryAfterHeader()) {
                headers.put(HttpHeaders.RETRY_AFTER, Integer.toString(plan.decision().retryAfterSeconds()));
            }
            headers.putAll(markers());
            return headers;
        }

        public Map<String, String> markers() {
            return Map.of(MARKER_HEADER, type().name() + "; rule=" + plan.decision().rule().id(),
                    REQUEST_ID_HEADER, requestId);
        }

        /** Waits for the planned delay without blocking, then continues. */
        public <T> Mono<T> after(String originalBehavior, Mono<T> next) {
            long delay = plan.decision().delayMs();
            if (delay <= 0) {
                return next;
            }
            long started = System.nanoTime();
            return Mono.delay(Duration.ofMillis(delay))
                    .doOnCancel(() -> store(originalBehavior, (System.nanoTime() - started) / 1_000_000,
                            "CLIENT_DISCONNECTED"))
                    .then(next);
        }

        public void applied(String originalBehavior, long delayMs) {
            store(originalBehavior, delayMs, closesConnection() ? "CONNECTION_CLOSED" : "APPLIED");
        }

        private void store(String originalBehavior, long delayMs, String result) {
            if (!logged.compareAndSet(false, true)) {
                return;
            }
            ChaosExecution e = new ChaosExecution();
            e.setRequestId(requestId);
            e.setRuleId(plan.decision().rule().id());
            e.setRuleName(plan.decision().rule().name());
            e.setFaultType(type());
            e.setTargetType(target.targetType());
            e.setMethod(cut(target.method(), 16));
            e.setPath(cut(label, 2048));
            e.setOriginalBehavior(cut(originalBehavior, 500));
            e.setInjectedBehavior(describe());
            e.setLatencyMs(delayMs);
            e.setStatusCode(status() == 0 ? null : status());
            e.setResult(result);
            e.setCreatedAt(Instant.now().truncatedTo(ChronoUnit.MICROS));
            runtime.recordAsync(e);
        }

        private String describe() {
            int delay = plan.decision().delayMs();
            return switch (type()) {
                case LATENCY -> "Delayed " + delay + " ms";
                case ERROR -> "Replaced with HTTP " + status();
                case RATE_LIMIT -> "Rate limited with HTTP 429";
                case TIMEOUT -> "Waited " + delay + " ms, then " + (status() == 0
                        ? "closed the connection" : "returned HTTP " + status());
                case CONNECTION_RESET -> "Closed the connection without a response";
            };
        }
    }

    /** Never fails: if rules cannot be read, the request proceeds without chaos. */
    public Mono<Optional<Fault>> plan(ServerRequest request, String targetType, Long webhookId, String path,
            String label) {
        Map<String, String> headers = new LinkedHashMap<>();
        request.headers().asHttpHeaders().forEach((name, values) -> {
            if (!values.isEmpty()) {
                headers.put(name.toLowerCase(Locale.ROOT), values.get(0));
            }
        });
        String client = request.remoteAddress().map(InetSocketAddress::getAddress)
                .map(address -> address.getHostAddress()).orElse("unknown");
        var target = new ChaosEngine.Request(targetType, webhookId, request.method().name(), path, headers, client);
        return Mono.fromCallable(() -> runtime.plan(target).map(plan -> new Fault(plan, target, label)))
                .subscribeOn(Schedulers.boundedElastic())
                .onErrorResume(ex -> {
                    log.warn("Chaos rules unavailable: {}", ex.getClass().getSimpleName());
                    return Mono.just(Optional.empty());
                });
    }

    /**
     * Closes the TCP connection without sending a response. SO_LINGER 0 asks the OS to send a reset.
     * A proxy in front of MockBox will usually turn this into its own 502.
     */
    public Mono<ServerResponse> terminate(ServerRequest request) {
        HttpServerRequest nativeRequest =
                ServerHttpRequestDecorator.getNativeRequest(request.exchange().getRequest());
        nativeRequest.withConnection(connection -> {
            connection.channel().config().setOption(ChannelOption.SO_LINGER, 0);
            connection.channel().close();
        });
        return Mono.never();
    }

    private static String cut(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
