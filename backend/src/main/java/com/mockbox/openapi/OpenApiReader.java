package com.mockbox.openapi;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Reads OpenAPI 3.0 and 3.1. It checks the structure MockBox relies on; it is not a full
 * conformance validator.
 */
public final class OpenApiReader {

    private static final List<String> METHODS =
            List.of("get", "post", "put", "patch", "delete", "head", "options", "trace");
    private static final Pattern VERSION = Pattern.compile("3\\.[01](\\.\\d+)?(-.+)?");
    private static final int MAX_OPERATIONS = 500;

    private final Map<String, Object> root;
    private final Set<String> warnings = new LinkedHashSet<>();
    private final SchemaResolver resolver;

    private OpenApiReader(Map<String, Object> root) {
        this.root = root;
        this.resolver = new SchemaResolver(root, warnings);
    }

    public static OpenApiModel.Document read(Map<String, Object> root) {
        return new OpenApiReader(root).document();
    }

    private OpenApiModel.Document document() {
        List<String> errors = new ArrayList<>();
        if (root.containsKey("swagger")) {
            throw new InvalidSpecException(List.of(
                    "This is a Swagger 2.0 document. Only OpenAPI 3.0 and 3.1 are supported."));
        }
        String openapi = string(root.get("openapi"));
        if (openapi == null) {
            errors.add("Missing the \"openapi\" version field.");
        } else if (!VERSION.matcher(openapi).matches()) {
            errors.add("Unsupported OpenAPI version \"" + openapi + "\". Use 3.0 or 3.1.");
        }
        Map<String, Object> info = map(root.get("info"));
        if (string(info.get("title")) == null) {
            errors.add("Missing info.title.");
        }
        if (string(info.get("version")) == null) {
            errors.add("Missing info.version.");
        }
        boolean is31 = openapi != null && openapi.startsWith("3.1");
        if (root.get("paths") == null) {
            if (!is31 || (root.get("components") == null && root.get("webhooks") == null)) {
                errors.add("Missing \"paths\".");
            }
        } else if (!(root.get("paths") instanceof Map<?, ?>)) {
            errors.add("\"paths\" must be an object.");
        }
        List<OpenApiModel.Operation> operations = new ArrayList<>();
        for (Map.Entry<String, Object> entry : map(root.get("paths")).entrySet()) {
            if (entry.getKey().startsWith("x-")) {
                continue;
            }
            if (!entry.getKey().startsWith("/")) {
                errors.add("Path \"" + entry.getKey() + "\" must start with \"/\".");
                continue;
            }
            readPath(entry.getKey(), map(resolveRef(entry.getValue())), is31, operations, errors);
            if (operations.size() > MAX_OPERATIONS) {
                errors.add("More than " + MAX_OPERATIONS + " operations.");
                break;
            }
        }
        if (!errors.isEmpty()) {
            throw new InvalidSpecException(errors.subList(0, Math.min(errors.size(), 20)));
        }
        return new OpenApiModel.Document(openapi, string(info.get("title")), string(info.get("version")),
                string(info.get("description")), servers(), operations, securitySchemes(),
                warnings.stream().limit(30).toList());
    }

    private void readPath(String path, Map<String, Object> item, boolean is31,
            List<OpenApiModel.Operation> operations, List<String> errors) {
        for (String method : METHODS) {
            if (!item.containsKey(method)) {
                continue;
            }
            String where = method.toUpperCase(Locale.ROOT) + " " + path;
            if (!(item.get(method) instanceof Map<?, ?>)) {
                errors.add(where + " must be an object.");
                continue;
            }
            Map<String, Object> operation = map(item.get(method));
            if (!(operation.get("responses") instanceof Map<?, ?>)) {
                if (is31) {
                    warnings.add(where + " defines no responses.");
                } else {
                    errors.add(where + " is missing \"responses\".");
                }
            }
            // Operation parameters replace path-level ones with the same name and location.
            Map<String, OpenApiModel.Parameter> parameters = new LinkedHashMap<>();
            for (Object source : new Object[] {item.get("parameters"), operation.get("parameters")}) {
                for (Object raw : list(source)) {
                    Map<String, Object> p = map(resolveRef(raw));
                    String name = string(p.get("name"));
                    String in = string(p.get("in"));
                    if (name != null && in != null) {
                        parameters.put(in + ":" + name, new OpenApiModel.Parameter(name, in,
                                Boolean.TRUE.equals(p.get("required")), string(p.get("description")),
                                resolver.resolve(p.get("schema"))));
                    }
                }
            }
            List<OpenApiModel.Response> responses = new ArrayList<>();
            map(operation.get("responses")).forEach((status, raw) -> {
                Map<String, Object> response = map(resolveRef(raw));
                responses.add(new OpenApiModel.Response(status, string(response.get("description")),
                        content(response.get("content"))));
            });
            Object security = operation.containsKey("security") ? operation.get("security") : root.get("security");
            Set<String> schemes = new LinkedHashSet<>();
            list(security).forEach(requirement -> schemes.addAll(map(requirement).keySet()));
            operations.add(new OpenApiModel.Operation(method.toUpperCase(Locale.ROOT), path,
                    string(operation.get("operationId")), string(operation.get("summary")),
                    string(operation.get("description")),
                    list(operation.get("tags")).stream().map(String::valueOf).toList(),
                    List.copyOf(parameters.values()),
                    content(map(resolveRef(operation.get("requestBody"))).get("content")),
                    responses, List.copyOf(schemes)));
        }
    }

    /** Picks the JSON representation if there is one, otherwise the first. */
    private OpenApiModel.Content content(Object node) {
        Map<String, Object> content = map(node);
        if (content.isEmpty()) {
            return null;
        }
        String type = content.keySet().stream().filter(k -> k.contains("json")).findFirst()
                .orElse(content.keySet().iterator().next());
        Map<String, Object> media = map(content.get(type));
        Object schema = resolver.resolve(media.get("schema"));
        Object example = media.get("example");
        if (example == null) {
            Map<String, Object> examples = map(media.get("examples"));
            if (!examples.isEmpty()) {
                example = map(resolveRef(examples.values().iterator().next())).get("value");
            }
        }
        return new OpenApiModel.Content(type, schema,
                example != null ? example : ExampleGenerator.generate(schema));
    }

    /** Resolves only a top-level reference object, leaving nested schemas to be resolved later. */
    private Object resolveRef(Object node) {
        Object current = node;
        for (int hops = 0; hops < 10 && current instanceof Map<?, ?> m && m.get("$ref") instanceof String ref; hops++) {
            if (!ref.startsWith("#/")) {
                warnings.add("External reference not followed: " + ref);
                return Map.of();
            }
            Object target = root;
            for (String part : ref.substring(2).split("/")) {
                target = map(target).get(part.replace("~1", "/").replace("~0", "~"));
            }
            if (target == null) {
                warnings.add("Unresolved reference: " + ref);
                return Map.of();
            }
            current = target;
        }
        return current;
    }

    private List<OpenApiModel.Server> servers() {
        List<OpenApiModel.Server> result = new ArrayList<>();
        for (Object raw : list(root.get("servers"))) {
            Map<String, Object> server = map(raw);
            String url = string(server.get("url"));
            if (url == null) {
                continue;
            }
            for (Map.Entry<String, Object> variable : map(server.get("variables")).entrySet()) {
                String value = string(map(variable.getValue()).get("default"));
                if (value != null) {
                    url = url.replace("{" + variable.getKey() + "}", value);
                }
            }
            result.add(new OpenApiModel.Server(url, string(server.get("description"))));
        }
        return result;
    }

    private List<OpenApiModel.SecurityScheme> securitySchemes() {
        List<OpenApiModel.SecurityScheme> result = new ArrayList<>();
        map(map(root.get("components")).get("securitySchemes")).forEach((name, raw) -> {
            Map<String, Object> scheme = map(resolveRef(raw));
            String type = String.valueOf(scheme.get("type"));
            String detail = switch (type) {
                case "http" -> String.valueOf(scheme.get("scheme"));
                case "apiKey" -> scheme.get("in") + " parameter " + scheme.get("name");
                default -> "";
            };
            result.add(new OpenApiModel.SecurityScheme(name, type, detail));
        });
        return result;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object node) {
        return node instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
    }

    private static List<?> list(Object node) {
        return node instanceof List<?> l ? l : List.of();
    }

    private static String string(Object node) {
        return node instanceof String || node instanceof Number ? String.valueOf(node) : null;
    }
}
