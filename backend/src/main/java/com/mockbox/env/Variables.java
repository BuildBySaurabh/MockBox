package com.mockbox.env;

import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Replaces {{name}} placeholders. Values are inserted literally and never expanded again. */
public final class Variables {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{\\s*([A-Za-z_][A-Za-z0-9_.-]{0,63})\\s*}}");
    private static final Pattern NAME = Pattern.compile("[A-Za-z_][A-Za-z0-9_.-]{0,63}");
    private static final int MAX_RESULT = 2_000_000;

    private Variables() {
    }

    public static boolean isName(String name) {
        return name != null && NAME.matcher(name).matches();
    }

    /** True when the whole value is a single placeholder, optionally surrounded by spaces. */
    public static boolean isReference(String value) {
        return value != null && PLACEHOLDER.matcher(value.trim()).matches();
    }

    /** @throws IllegalArgumentException naming every missing variable */
    public static String resolve(String template, Map<String, String> values) {
        if (template == null) {
            return null;
        }
        Matcher matcher = PLACEHOLDER.matcher(template);
        StringBuilder out = new StringBuilder();
        Set<String> missing = new LinkedHashSet<>();
        while (matcher.find()) {
            String value = values.get(matcher.group(1));
            if (value == null) {
                missing.add(matcher.group(1));
            }
            matcher.appendReplacement(out, Matcher.quoteReplacement(value == null ? "" : value));
            if (out.length() > MAX_RESULT) {
                throw new IllegalArgumentException("The result of variable substitution is too large");
            }
        }
        matcher.appendTail(out);
        if (!missing.isEmpty()) {
            throw new IllegalArgumentException("Undefined variables: " + String.join(", ", missing));
        }
        return out.toString();
    }
}
