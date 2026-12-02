package com.mockbox.validation;

import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/** Rules for user-configured response headers. */
public final class HeaderRules {

    public static final int MAX_HEADERS = 50;
    public static final int MAX_VALUE_LENGTH = 4096;
    public static final int MAX_TOTAL_LENGTH = 8192;

    private static final Pattern TOKEN = Pattern.compile("[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}");
    /** Tab and printable ASCII only. This rules out CR/LF response splitting. */
    private static final Pattern VALUE = Pattern.compile("[\\t\\x20-\\x7E]*");

    /** Transport-level headers, plus headers that would affect other apps on the same origin. */
    private static final Set<String> BLOCKED = Set.of(
            "connection", "content-length", "host", "keep-alive", "proxy-authenticate",
            "proxy-authorization", "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade",
            "set-cookie", "clear-site-data", "strict-transport-security",
            "content-security-policy", "x-content-type-options");

    private HeaderRules() {
    }

    public static Optional<String> problemWith(Map<String, String> headers) {
        if (headers.size() > MAX_HEADERS) {
            return Optional.of("At most " + MAX_HEADERS + " response headers are allowed.");
        }
        Set<String> seen = new HashSet<>();
        int total = 0;
        for (Map.Entry<String, String> header : headers.entrySet()) {
            String name = header.getKey();
            String value = header.getValue();
            if (name == null || !TOKEN.matcher(name).matches()) {
                return Optional.of("Invalid header name: '" + name + "'.");
            }
            String lower = name.toLowerCase(Locale.ROOT);
            if (BLOCKED.contains(lower) || lower.startsWith("access-control-")) {
                return Optional.of("Header '" + name + "' is managed by MockBox and cannot be set.");
            }
            if (!seen.add(lower)) {
                return Optional.of("Header '" + name + "' is listed more than once.");
            }
            if (value == null || value.length() > MAX_VALUE_LENGTH || !VALUE.matcher(value).matches()) {
                return Optional.of("Header '" + name + "' has an invalid or oversized value.");
            }
            if (lower.equals("content-type") && !isMediaType(value)) {
                return Optional.of("Content-Type must look like type/subtype.");
            }
            total += name.length() + value.length();
        }
        if (total > MAX_TOTAL_LENGTH) {
            return Optional.of("Response headers exceed " + MAX_TOTAL_LENGTH + " characters in total.");
        }
        return Optional.empty();
    }

    private static boolean isMediaType(String value) {
        String[] parts = value.split(";", 2)[0].trim().split("/", -1);
        return parts.length == 2 && TOKEN.matcher(parts[0]).matches() && TOKEN.matcher(parts[1]).matches()
                && !parts[0].equals("*") && !parts[1].equals("*");
    }
}
