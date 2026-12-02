package com.mockbox.openapi;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;
import org.yaml.snakeyaml.error.YAMLException;

/** Parses JSON or YAML (YAML is a superset of JSON) with limits against hostile documents. */
public final class SpecParser {

    public static final int MAX_CHARS = 1_000_000;
    private static final int MAX_NODES = 100_000;

    private SpecParser() {
    }

    public static Map<String, Object> parse(String content) {
        if (content == null || content.isBlank()) {
            throw invalid("The document is empty.");
        }
        if (content.length() > MAX_CHARS) {
            throw invalid("The document is larger than " + MAX_CHARS + " characters.");
        }
        LoaderOptions options = new LoaderOptions();
        options.setMaxAliasesForCollections(20);
        options.setNestingDepthLimit(60);
        options.setCodePointLimit(MAX_CHARS + 1);
        options.setAllowDuplicateKeys(false);
        Object root;
        try {
            // SafeConstructor never creates arbitrary Java objects.
            root = new Yaml(new SafeConstructor(options)).load(content.replace("\t\"", "  \""));
        } catch (YAMLException ex) {
            String message = String.valueOf(ex.getMessage());
            throw invalid("Not valid JSON or YAML: " + message.substring(0, Math.min(message.length(), 400)));
        }
        if (!(root instanceof Map<?, ?>)) {
            throw invalid("The document must be an object with an \"openapi\" field.");
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> result = (Map<String, Object>) normalize(root, new int[] {0}, 0);
        return result;
    }

    private static Object normalize(Object node, int[] count, int depth) {
        if (++count[0] > MAX_NODES || depth > 80) {
            throw invalid("The document is too complex.");
        }
        if (node instanceof Map<?, ?> map) {
            Map<String, Object> copy = new LinkedHashMap<>();
            map.forEach((key, value) -> copy.put(String.valueOf(key), normalize(value, count, depth + 1)));
            return copy;
        }
        if (node instanceof List<?> list) {
            List<Object> copy = new ArrayList<>(list.size());
            list.forEach(item -> copy.add(normalize(item, count, depth + 1)));
            return copy;
        }
        if (node instanceof Date date) {
            String text = Instant.ofEpochMilli(date.getTime()).toString();
            return text.endsWith("T00:00:00Z") ? text.substring(0, 10) : text;
        }
        if (node == null || node instanceof String || node instanceof Number || node instanceof Boolean) {
            return node;
        }
        return String.valueOf(node);
    }

    private static InvalidSpecException invalid(String message) {
        return new InvalidSpecException(List.of(message));
    }
}
