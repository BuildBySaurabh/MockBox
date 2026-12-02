package com.mockbox.outbound;

import com.mockbox.validation.SensitiveDataRedactor;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/** Rules for headers on an outgoing replay. */
public final class ForwardHeaderRules {

    public static final int MAX_HEADERS = 100;
    public static final int MAX_TOTAL_LENGTH = 32_768;

    private static final Pattern NAME = Pattern.compile("[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}");
    private static final Pattern VALUE = Pattern.compile("[\\t\\x20-\\x7E\\x80-\\xFF]*");
    /** Set by the HTTP client itself, or meaningful only for the original connection. */
    private static final Set<String> MANAGED = Set.of("host", "content-length", "connection", "transfer-encoding",
            "upgrade", "te", "trailer", "keep-alive", "expect", "accept-encoding");

    private ForwardHeaderRules() {
    }

    public static boolean isManaged(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        return MANAGED.contains(lower) || lower.startsWith("proxy-");
    }

    public static Optional<String> problemWith(List<PinnedHttpClient.Header> headers) {
        if (headers.size() > MAX_HEADERS) {
            return Optional.of("At most " + MAX_HEADERS + " headers are allowed.");
        }
        int total = 0;
        for (PinnedHttpClient.Header header : headers) {
            if (header.name() == null || !NAME.matcher(header.name()).matches()) {
                return Optional.of("Invalid header name: '" + header.name() + "'.");
            }
            if (isManaged(header.name())) {
                return Optional.of("'" + header.name() + "' is set automatically. Remove it.");
            }
            if (header.value() == null || !VALUE.matcher(header.value()).matches()) {
                return Optional.of("'" + header.name() + "' has characters that are not allowed.");
            }
            if (header.value().contains(SensitiveDataRedactor.REDACTED)) {
                return Optional.of("'" + header.name() + "' was redacted. Enter a real value or remove it.");
            }
            total += header.name().length() + header.value().length();
        }
        return total > MAX_TOTAL_LENGTH ? Optional.of("Headers are too large.") : Optional.empty();
    }
}
