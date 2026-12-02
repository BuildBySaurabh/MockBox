package com.mockbox.traffic;

import com.mockbox.validation.SensitiveDataRedactor;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Masks secrets in recorded bodies and replay records. Name-based, so not a guarantee. */
public final class Masking {

    private static final Set<String> BODY_FIELDS = Set.of("pin", "cvv", "cvc", "ssn", "card_number", "cardnumber");

    private Masking() {
    }

    public static boolean isSensitiveField(String name) {
        return BODY_FIELDS.contains(name.toLowerCase(Locale.ROOT)) || SensitiveDataRedactor.isSensitive(name);
    }

    /** Returns a copy of a parsed JSON tree with the values of sensitive fields replaced. */
    public static Object maskTree(Object node) {
        if (node instanceof Map<?, ?> map) {
            Map<String, Object> copy = new LinkedHashMap<>();
            map.forEach((key, value) -> {
                String name = String.valueOf(key);
                copy.put(name, isSensitiveField(name) && value != null
                        ? SensitiveDataRedactor.REDACTED : maskTree(value));
            });
            return copy;
        }
        if (node instanceof List<?> list) {
            List<Object> copy = new ArrayList<>(list.size());
            list.forEach(item -> copy.add(maskTree(item)));
            return copy;
        }
        return node;
    }

    public static String maskForm(String body) {
        String[] pairs = body.split("&", -1);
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
            if (isSensitiveField(decoded)) {
                pairs[i] = name + "=" + SensitiveDataRedactor.REDACTED;
            }
        }
        return String.join("&", pairs);
    }

    /** Removes known secret values from text before it is stored or shown. */
    public static String scrub(String text, Collection<String> secrets) {
        if (text == null) {
            return null;
        }
        String result = text;
        // Longest first, so a secret containing another is removed whole.
        for (String secret : secrets.stream().filter(s -> s.length() >= 4)
                .sorted((a, b) -> b.length() - a.length()).toList()) {
            result = result.replace(secret, SensitiveDataRedactor.REDACTED);
        }
        return result;
    }
}
