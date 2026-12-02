package com.mockbox.chaos;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.DoubleSupplier;
import java.util.function.LongSupplier;

public final class ChaosEngine {

    public static final String MOCK = "MOCK";
    public static final String WEBHOOK = "WEBHOOK";
    private static final int MAX_WINDOWS = 10_000;

    public record Rule(
            long id, String name, String targetType, Long webhookId, Set<String> methods, String pathPattern,
            String headerName, String headerValue, int probability, int priority, FaultType fault,
            int latencyMinMs, int latencyMaxMs, int statusCode, int rateLimit, int windowSeconds,
            boolean perClient, int timeoutMs, TimeoutBehavior timeoutBehavior) {}

    /** {@code headers} must have lower-case names. */
    public record Request(String targetType, Long webhookId, String method, String path,
            Map<String, String> headers, String client) {}

    /** {@code status} is 0 when the real response is still sent or the connection is closed. */
    public record Decision(Rule rule, int delayMs, int status, int retryAfterSeconds) {}

    private static final class Window {
        long startedAt;
        long lengthMs;
        int count;
    }

    private final DoubleSupplier random;
    private final LongSupplier clock;
    private final Map<String, Window> windows = new HashMap<>();

    /** @param random returns values in [0, 1) */
    public ChaosEngine(DoubleSupplier random, LongSupplier clockMillis) {
        this.random = random;
        this.clock = clockMillis;
    }

    public Optional<Decision> decide(List<Rule> rules, Request request) {
        List<Rule> ordered = new ArrayList<>(rules);
        ordered.sort(Comparator.comparingInt(Rule::priority).reversed().thenComparingLong(Rule::id));
        for (Rule rule : ordered) {
            if (!matches(rule, request)) {
                continue;
            }
            int retryAfter = 0;
            if (rule.fault() == FaultType.RATE_LIMIT) {
                retryAfter = overLimit(rule, request.client());
                if (retryAfter == 0) {
                    continue;
                }
            }
            if (random.getAsDouble() * 100 >= rule.probability()) {
                continue;
            }
            return Optional.of(decision(rule, retryAfter));
        }
        return Optional.empty();
    }

    private Decision decision(Rule rule, int retryAfter) {
        return switch (rule.fault()) {
            case LATENCY -> {
                int span = Math.max(0, rule.latencyMaxMs() - rule.latencyMinMs());
                yield new Decision(rule, rule.latencyMinMs() + (int) (random.getAsDouble() * (span + 1)), 0, 0);
            }
            case ERROR -> new Decision(rule, 0, rule.statusCode(), 0);
            case RATE_LIMIT -> new Decision(rule, 0, 429, retryAfter);
            case TIMEOUT -> new Decision(rule, rule.timeoutMs(),
                    rule.timeoutBehavior() == TimeoutBehavior.RESPOND_408 ? 408
                            : rule.timeoutBehavior() == TimeoutBehavior.RESPOND_504 ? 504 : 0, 0);
            case CONNECTION_RESET -> new Decision(rule, 0, 0, 0);
        };
    }

    public static boolean matches(Rule rule, Request request) {
        if (!rule.targetType().equals(request.targetType())) {
            return false;
        }
        if (!rule.methods().isEmpty() && !rule.methods().contains(request.method().toUpperCase(Locale.ROOT))) {
            return false;
        }
        if (WEBHOOK.equals(rule.targetType())) {
            // Webhook rules always name one webhook; there is deliberately no "all webhooks" rule.
            if (rule.webhookId() == null || !rule.webhookId().equals(request.webhookId())) {
                return false;
            }
        } else if (!pathMatches(rule.pathPattern(), request.path())) {
            return false;
        }
        if (rule.headerName() != null && !rule.headerName().isBlank()) {
            String actual = request.headers().get(rule.headerName().toLowerCase(Locale.ROOT));
            if (actual == null) {
                return false;
            }
            return rule.headerValue() == null || rule.headerValue().isEmpty() || rule.headerValue().equals(actual);
        }
        return true;
    }

    /** Blank or "/**" matches all; "*" is exactly one segment; a final "/**" is any depth. */
    public static boolean pathMatches(String pattern, String path) {
        if (pattern == null || pattern.isBlank() || pattern.equals("/**")) {
            return true;
        }
        boolean deep = pattern.endsWith("/**");
        String[] want = segments(deep ? pattern.substring(0, pattern.length() - 3) : pattern);
        String[] have = segments(path);
        if (deep ? have.length < want.length : have.length != want.length) {
            return false;
        }
        for (int i = 0; i < want.length; i++) {
            if (!want[i].equals("*") && !want[i].equals(have[i])) {
                return false;
            }
        }
        return true;
    }

    private static String[] segments(String path) {
        String trimmed = path.replaceAll("^/+|/+$", "");
        return trimmed.isEmpty() ? new String[0] : trimmed.split("/");
    }

    /** Counts the request. Returns 0 if allowed, otherwise the seconds until the window resets. */
    private synchronized int overLimit(Rule rule, String client) {
        long now = clock.getAsLong();
        if (windows.size() >= MAX_WINDOWS) {
            windows.values().removeIf(w -> now - w.startedAt >= w.lengthMs);
            if (windows.size() >= MAX_WINDOWS) {
                windows.clear();
            }
        }
        String key = rule.id() + "|" + (rule.perClient() ? client : "");
        Window window = windows.computeIfAbsent(key, k -> new Window());
        long length = rule.windowSeconds() * 1000L;
        if (window.lengthMs != length || now - window.startedAt >= length) {
            window.startedAt = now;
            window.lengthMs = length;
            window.count = 0;
        }
        if (window.count < rule.rateLimit()) {
            window.count++;
            return 0;
        }
        return (int) Math.max(1, (window.startedAt + length - now + 999) / 1000);
    }

    /** Restarts a rule's counters, for example after it is edited or activated. */
    public synchronized void reset(long ruleId) {
        windows.keySet().removeIf(key -> key.startsWith(ruleId + "|"));
    }
}
