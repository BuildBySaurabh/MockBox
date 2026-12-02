package com.mockbox.openapi;

import java.util.List;

/** What MockBox extracts from a specification. Schemas are plain maps with local refs inlined. */
public final class OpenApiModel {

    private OpenApiModel() {
    }

    public record Server(String url, String description) {}

    public record SecurityScheme(String name, String type, String detail) {}

    public record Parameter(String name, String in, boolean required, String description, Object schema) {}

    public record Content(String contentType, Object schema, Object example) {}

    public record Response(String status, String description, Content content) {}

    public record Operation(
            String method, String path, String operationId, String summary, String description,
            List<String> tags, List<Parameter> parameters, Content requestBody, List<Response> responses,
            List<String> security) {}

    public record Document(
            String openapiVersion, String title, String version, String description, List<Server> servers,
            List<Operation> operations, List<SecurityScheme> securitySchemes, List<String> warnings) {}
}
