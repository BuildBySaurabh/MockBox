package com.mockbox.config;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mockbox.dto.ApiError;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import reactor.core.publisher.Mono;

/**
 * Guards the management API. With a token configured, callers must present it. Without one, only
 * requests addressed to an allowed host name are accepted.
 *
 * <p>Paths are matched with the same PathPattern engine WebFlux uses for routing, so encoded
 * variants such as {@code /%61pi/endpoints} cannot slip past.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class ManagementAccessFilter implements WebFilter {

    public static final String TOKEN_HEADER = "X-MockBox-Token";

    private static final PathPattern MANAGEMENT = PathPatternParser.defaultInstance.parse("/api/**");
    private static final PathPattern HEALTH = PathPatternParser.defaultInstance.parse("/api/health");

    /** The one public route under /api: external services deliver webhooks here. */
    private static final PathPattern WEBHOOK_INBOX =
            PathPatternParser.defaultInstance.parse("/api/webhooks/inbox/{publicId}");

    private final MockBoxProperties properties;
    private final ObjectMapper objectMapper;

    public ManagementAccessFilter(MockBoxProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        var path = request.getPath().pathWithinApplication();
        if (!MANAGEMENT.matches(path) || HEALTH.matches(path) || WEBHOOK_INBOX.matches(path)
                || HttpMethod.OPTIONS.equals(request.getMethod())) {
            return chain.filter(exchange);
        }
        if (properties.authRequired()) {
            if (!tokenMatches(request.getHeaders().getFirst(TOKEN_HEADER))) {
                return reject(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                        "A valid " + TOKEN_HEADER + " header is required.");
            }
        } else if (!hostAllowed(request.getHeaders().getHost())) {
            return reject(exchange, HttpStatus.FORBIDDEN, "HOST_NOT_ALLOWED",
                    "Management API access is limited to allowed hosts. Set MOCKBOX_ADMIN_TOKEN to expose it.");
        }
        return chain.filter(exchange);
    }

    private boolean tokenMatches(String supplied) {
        return supplied != null && MessageDigest.isEqual(
                supplied.getBytes(StandardCharsets.UTF_8),
                properties.adminToken().getBytes(StandardCharsets.UTF_8));
    }

    private boolean hostAllowed(InetSocketAddress host) {
        if (host == null) {
            return false;
        }
        String name = host.getHostString().toLowerCase(Locale.ROOT);
        return properties.allowedHosts().stream()
                .map(allowed -> allowed.trim().toLowerCase(Locale.ROOT))
                .anyMatch(allowed -> allowed.equals(name)
                        || allowed.equals("[" + name + "]")
                        || ("[::1]".equals(allowed) && "0:0:0:0:0:0:0:1".equals(name)));
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status, String code, String message) {
        var response = exchange.getResponse();
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        byte[] body;
        try {
            body = objectMapper.writeValueAsBytes(
                    ApiError.of(status.value(), code, message, exchange.getRequest().getPath().value()));
        } catch (JsonProcessingException ex) {
            return Mono.error(ex);
        }
        DataBuffer buffer = response.bufferFactory().wrap(body);
        return response.writeWith(Mono.just(buffer));
    }
}
