package com.mockbox.mapper;

import com.mockbox.dto.EndpointResponse;
import com.mockbox.entity.MockEndpoint;
import org.springframework.stereotype.Component;

@Component
public class EndpointMapper {

    private final JsonColumns json;

    public EndpointMapper(JsonColumns json) {
        this.json = json;
    }

    public EndpointResponse toResponse(MockEndpoint e) {
        return new EndpointResponse(e.getId(), e.getName(), e.getMethod(), e.getPath(), e.getStatusCode(),
                e.getResponseBody(), json.readStringMap(e.getResponseHeaders()), e.getDescription(),
                e.isEnabled(), e.getCreatedAt(), e.getUpdatedAt());
    }
}
