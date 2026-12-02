package com.mockbox.openapi;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Inlines local $ref pointers, guarding against cycles and runaway expansion. */
final class SchemaResolver {

    private static final int MAX_DEPTH = 24;
    private static final int NODE_BUDGET = 100_000;
    private static final int NODES_PER_VALUE = 3_000;

    private final Map<String, Object> root;
    private final Set<String> warnings;
    private int total;
    private int current;

    SchemaResolver(Map<String, Object> root, Set<String> warnings) {
        this.root = root;
        this.warnings = warnings;
    }

    Object resolve(Object node) {
        current = 0;
        return resolve(node, new HashSet<>(), 0);
    }

    private Object resolve(Object node, Set<String> open, int depth) {
        if (depth > MAX_DEPTH || ++current > NODES_PER_VALUE || ++total > NODE_BUDGET) {
            warnings.add("Some large or deeply nested schemas were shortened.");
            return Map.of("x-truncated", true);
        }
        if (node instanceof Map<?, ?> map) {
            if (map.get("$ref") instanceof String ref) {
                if (!ref.startsWith("#/")) {
                    warnings.add("External reference not followed: " + ref);
                    return Map.of("$ref", ref);
                }
                if (open.contains(ref)) {
                    return Map.of("$ref", ref, "x-circular", true);
                }
                Object target = lookup(ref);
                if (target == null) {
                    warnings.add("Unresolved reference: " + ref);
                    return Map.of("$ref", ref);
                }
                open.add(ref);
                Object resolved = resolve(target, open, depth + 1);
                open.remove(ref);
                return resolved;
            }
            Map<String, Object> copy = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : map.entrySet()) {
                copy.put(String.valueOf(entry.getKey()), resolve(entry.getValue(), open, depth + 1));
            }
            return copy;
        }
        if (node instanceof List<?> list) {
            List<Object> copy = new ArrayList<>();
            for (Object item : list) {
                copy.add(resolve(item, open, depth + 1));
            }
            return copy;
        }
        return node;
    }

    private Object lookup(String ref) {
        Object node = root;
        for (String part : ref.substring(2).split("/")) {
            if (!(node instanceof Map<?, ?> map)) {
                return null;
            }
            node = map.get(part.replace("~1", "/").replace("~0", "~"));
        }
        return node;
    }
}
