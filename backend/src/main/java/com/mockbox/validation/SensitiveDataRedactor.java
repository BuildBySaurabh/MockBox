package com.mockbox.validation;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Replaces secret values before a captured request is persisted. */
public final class SensitiveDataRedactor {

    public static final String REDACTED = "[REDACTED]";

    private static final Set<String> EXACT = Set.of(
            "authorization", "proxy-authorization", "cookie", "set-cookie", "sig", "signature", "key");

    private static final List<String> FRAGMENTS = List.of(
            "token", "secret", "password", "passwd", "api-key", "api_key", "apikey",
            "authorization", "cookie", "credential", "session", "signature", "private-key");

    private SensitiveDataRedactor() {
    }

    public static boolean isSensitive(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        return EXACT.contains(lower) || FRAGMENTS.stream().anyMatch(lower::contains);
    }

    /** Redacts sensitive values in a raw (still encoded) query string, leaving the rest untouched. */
    public static String redactQuery(String rawQuery) {
        String[] pairs = rawQuery.split("&", -1);
        for (int i = 0; i < pairs.length; i++) {
            int equals = pairs[i].indexOf('=');
            if (equals < 0) {
                continue;
            }
            String name = pairs[i].substring(0, equals);
            String decoded;
            try {
                decoded = URLDecoder.decode(name, StandardCharsets.UTF_8);
            } catch (IllegalArgumentException ex) {
                decoded = name;
            }
            if (isSensitive(decoded)) {
                pairs[i] = name + "=" + REDACTED;
            }
        }
        return String.join("&", pairs);
    }

    /** Works for both headers and query parameters. Never mutates the input. */
    public static Map<String, List<String>> redact(Map<String, ? extends List<String>> values) {
        Map<String, List<String>> safe = new LinkedHashMap<>();
        values.forEach((name, list) -> {
            List<String> copy = new ArrayList<>(list.size());
            for (String item : list) {
                copy.add(isSensitive(name) ? REDACTED : item == null ? "" : item);
            }
            safe.put(name, copy);
        });
        return safe;
    }
}
