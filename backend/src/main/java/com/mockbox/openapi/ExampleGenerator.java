package com.mockbox.openapi;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Builds a sample value from a resolved schema. Samples are not validated against the schema. */
public final class ExampleGenerator {

    private static final int MAX_DEPTH = 8;

    private ExampleGenerator() {
    }

    public static Object generate(Object schema) {
        return generate(schema, 0);
    }

    private static Object generate(Object node, int depth) {
        if (!(node instanceof Map<?, ?> schema) || depth > MAX_DEPTH || schema.containsKey("x-circular")) {
            return null;
        }
        for (String key : List.of("example", "const", "default")) {
            if (schema.containsKey(key)) {
                return schema.get(key);
            }
        }
        for (String key : List.of("examples", "enum")) {
            if (schema.get(key) instanceof List<?> list && !list.isEmpty()) {
                return list.get(0);
            }
        }
        if (schema.get("allOf") instanceof List<?> parts) {
            Map<String, Object> merged = new LinkedHashMap<>();
            for (Object part : parts) {
                if (generate(part, depth + 1) instanceof Map<?, ?> map) {
                    map.forEach((k, v) -> merged.put(String.valueOf(k), v));
                }
            }
            return merged;
        }
        for (String key : List.of("oneOf", "anyOf")) {
            if (schema.get(key) instanceof List<?> list && !list.isEmpty()) {
                return generate(list.get(0), depth + 1);
            }
        }
        String type = type(schema);
        return switch (type) {
            case "object" -> {
                Map<String, Object> result = new LinkedHashMap<>();
                if (schema.get("properties") instanceof Map<?, ?> properties) {
                    properties.forEach((k, v) -> result.put(String.valueOf(k), generate(v, depth + 1)));
                }
                yield result;
            }
            case "array" -> {
                List<Object> result = new ArrayList<>();
                Object item = generate(schema.get("items"), depth + 1);
                if (item != null) {
                    result.add(item);
                }
                yield result;
            }
            case "integer", "number" -> schema.get("minimum") instanceof Number minimum ? minimum : 1;
            case "boolean" -> true;
            case "string" -> text(String.valueOf(schema.get("format")));
            default -> null;
        };
    }

    /** OpenAPI 3.1 allows a list of types, such as ["string", "null"]. */
    private static String type(Map<?, ?> schema) {
        Object type = schema.get("type");
        if (type instanceof List<?> list) {
            type = list.stream().filter(t -> !"null".equals(t)).findFirst().orElse(null);
        }
        if (type != null) {
            return String.valueOf(type);
        }
        return schema.containsKey("properties") ? "object" : schema.containsKey("items") ? "array" : "";
    }

    private static String text(String format) {
        return switch (format) {
            case "date-time" -> "2026-01-01T12:00:00Z";
            case "date" -> "2026-01-01";
            case "email" -> "user@example.com";
            case "uuid" -> "3fa85f64-5717-4562-b3fc-2c963f66afa6";
            case "uri", "url" -> "https://example.com";
            default -> "string";
        };
    }
}
