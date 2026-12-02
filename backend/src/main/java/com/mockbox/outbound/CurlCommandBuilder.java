package com.mockbox.outbound;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Builds a POSIX-shell cURL command. Every dynamic value is single-quoted. */
public final class CurlCommandBuilder {

    private static final Set<String> OMIT = Set.of("host", "content-length", "connection", "accept-encoding",
            "transfer-encoding", "keep-alive", "expect");

    private CurlCommandBuilder() {
    }

    public static String quote(String value) {
        return "'" + value.replace("'", "'\\''") + "'";
    }

    /**
     * @param textBody the body when it is printable text, otherwise null
     * @param binaryFile file name to reference when the body is binary, otherwise null
     */
    public static String build(String method, String url, Map<String, List<String>> headers,
            String textBody, String binaryFile) {
        List<String> parts = new ArrayList<>();
        // --globoff stops curl treating [] and {} in the URL as patterns.
        parts.add("curl --globoff -X " + method + " " + quote(url));
        boolean[] hasContentType = {false};
        headers.forEach((name, values) -> {
            String lower = name.toLowerCase(Locale.ROOT);
            if (OMIT.contains(lower)) {
                return;
            }
            hasContentType[0] |= lower.equals("content-type");
            // "Name;" is curl's syntax for sending a header with an empty value.
            values.forEach(v -> parts.add("-H " + quote(v.isEmpty() ? name + ";" : name + ": " + v)));
        });
        boolean hasBody = textBody != null || binaryFile != null;
        if (hasBody && !hasContentType[0]) {
            parts.add("-H 'Content-Type:'"); // stop curl inventing a form content type
        }
        if (binaryFile != null) {
            parts.add("--data-binary " + quote("@" + binaryFile));
        } else if (textBody != null) {
            parts.add("--data-raw " + quote(textBody)); // unlike -d, never reads "@file"
        }
        return String.join(" \\\n  ", parts);
    }
}
