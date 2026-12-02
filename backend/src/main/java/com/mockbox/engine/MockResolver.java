package com.mockbox.engine;

import com.mockbox.entity.HttpVerb;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.MockEndpointRepository;
import java.util.Arrays;
import java.util.Optional;
import org.springframework.stereotype.Component;

/** Finds the configured endpoint for a method and path. Blocking. */
@Component
class MockResolver {

    private final MockEndpointRepository repository;
    private final JsonColumns json;

    MockResolver(MockEndpointRepository repository, JsonColumns json) {
        this.repository = repository;
        this.json = json;
    }

    Optional<MockMatch> resolve(String method, String path) {
        return Arrays.stream(HttpVerb.values())
                .filter(verb -> verb.name().equals(method))
                .findFirst()
                .flatMap(verb -> repository.findByMethodAndPath(verb, path))
                .map(e -> new MockMatch(e.getId(), e.isEnabled(), e.getStatusCode(),
                        json.readStringMap(e.getResponseHeaders()), e.getResponseBody()));
    }
}
