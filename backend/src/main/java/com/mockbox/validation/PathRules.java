package com.mockbox.validation;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Rules for mock paths. Matching is exact and case-sensitive; a trailing slash is ignored.
 * Plain Java on purpose so it can be tested without a Spring context.
 */
public final class PathRules {

    public static final int MAX_LENGTH = 512;

    private static final Pattern SEGMENT = Pattern.compile("[A-Za-z0-9._~!$&'()+,;=:@-]+");

    private PathRules() {
    }

    public static String normalize(String path) {
        if (path == null) {
            return "";
        }
        String result = path.trim();
        if (result.length() > 1 && result.endsWith("/")) {
            result = result.substring(0, result.length() - 1);
        }
        return result;
    }

    /** Returns a human-readable problem, or empty when the normalised path is acceptable. */
    public static Optional<String> problemWith(String path) {
        if (path == null || path.isEmpty() || path.charAt(0) != '/') {
            return Optional.of("Path must start with '/'.");
        }
        if (path.equals("/")) {
            return Optional.of("Path must contain at least one segment.");
        }
        if (path.length() > MAX_LENGTH) {
            return Optional.of("Path must be at most " + MAX_LENGTH + " characters.");
        }
        String[] segments = path.substring(1).split("/", -1);
        for (String segment : segments) {
            if (segment.isEmpty()) {
                return Optional.of("Path must not contain empty segments.");
            }
            if (segment.equals(".") || segment.equals("..")) {
                return Optional.of("Path must not contain '.' or '..' segments.");
            }
            if (!SEGMENT.matcher(segment).matches()) {
                return Optional.of("Path contains unsupported characters. "
                        + "Query strings, wildcards, spaces, '%' and path variables are not supported.");
            }
        }
        if (segments[0].equalsIgnoreCase("mock")) {
            return Optional.of("Do not include the /mock prefix; MockBox adds it automatically.");
        }
        return Optional.empty();
    }
}
