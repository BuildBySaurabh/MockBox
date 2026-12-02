package com.mockbox.service;

import com.mockbox.dto.EndpointRequest;
import com.mockbox.dto.EndpointResponse;
import com.mockbox.entity.HttpVerb;
import com.mockbox.entity.MockEndpoint;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.EndpointMapper;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.MockEndpointRepository;
import com.mockbox.validation.HeaderRules;
import com.mockbox.validation.JsonValidationService;
import com.mockbox.validation.PathRules;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class MockEndpointService {

    private static final Set<Integer> BODYLESS_STATUSES = Set.of(204, 205, 304);

    private final MockEndpointRepository repository;
    private final JsonValidationService jsonValidation;
    private final EndpointMapper mapper;
    private final JsonColumns json;

    public MockEndpointService(MockEndpointRepository repository, JsonValidationService jsonValidation,
            EndpointMapper mapper, JsonColumns json) {
        this.repository = repository;
        this.jsonValidation = jsonValidation;
        this.mapper = mapper;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<EndpointResponse> findAll() {
        return repository.findAllByOrderByUpdatedAtDescIdDesc().stream().map(mapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public EndpointResponse findById(Long id) {
        return mapper.toResponse(require(id));
    }

    public EndpointResponse create(EndpointRequest request) {
        HttpVerb method = parseMethod(request.method());
        String path = validPath(request.path());
        if (repository.existsByMethodAndPath(method, path)) {
            throw ApiException.duplicate(method.name(), path);
        }
        MockEndpoint endpoint = new MockEndpoint();
        apply(endpoint, request, method, path);
        endpoint.setEnabled(request.enabled() == null || request.enabled());
        return mapper.toResponse(repository.saveAndFlush(endpoint));
    }

    public EndpointResponse update(Long id, EndpointRequest request) {
        MockEndpoint endpoint = require(id);
        HttpVerb method = parseMethod(request.method());
        String path = validPath(request.path());
        if (repository.existsByMethodAndPathAndIdNot(method, path, id)) {
            throw ApiException.duplicate(method.name(), path);
        }
        apply(endpoint, request, method, path);
        if (request.enabled() != null) {
            endpoint.setEnabled(request.enabled());
        }
        return mapper.toResponse(repository.saveAndFlush(endpoint));
    }

    public EndpointResponse toggle(Long id) {
        MockEndpoint endpoint = require(id);
        endpoint.setEnabled(!endpoint.isEnabled());
        return mapper.toResponse(repository.saveAndFlush(endpoint));
    }

    public void delete(Long id) {
        repository.delete(require(id));
    }

    private MockEndpoint require(Long id) {
        return repository.findById(id).orElseThrow(() -> ApiException.notFound("Endpoint", id));
    }

    private void apply(MockEndpoint endpoint, EndpointRequest request, HttpVerb method, String path) {
        String body = request.responseBody() == null || request.responseBody().isBlank()
                ? null : request.responseBody();
        if (body != null) {
            if (BODYLESS_STATUSES.contains(request.statusCode())) {
                throw ApiException.invalidField("VALIDATION_FAILED", "responseBody",
                        "Status " + request.statusCode() + " cannot have a response body.");
            }
            jsonValidation.requireValidJson(body, "responseBody");
        }
        Map<String, String> headers = request.responseHeaders() == null
                ? new LinkedHashMap<>() : new LinkedHashMap<>(request.responseHeaders());
        HeaderRules.problemWith(headers).ifPresent(problem -> {
            throw ApiException.invalidField("INVALID_HEADERS", "responseHeaders", problem);
        });

        endpoint.setName(request.name().trim());
        endpoint.setMethod(method);
        endpoint.setPath(path);
        endpoint.setStatusCode(request.statusCode());
        endpoint.setResponseBody(body);
        endpoint.setResponseHeaders(json.write(headers));
        endpoint.setDescription(request.description() == null || request.description().isBlank()
                ? null : request.description().trim());
    }

    private static HttpVerb parseMethod(String raw) {
        String candidate = raw.trim().toUpperCase(Locale.ROOT);
        return Arrays.stream(HttpVerb.values())
                .filter(verb -> verb.name().equals(candidate))
                .findFirst()
                .orElseThrow(() -> ApiException.invalidField("INVALID_METHOD", "method",
                        "Method must be one of GET, POST, PUT, PATCH, DELETE."));
    }

    private static String validPath(String raw) {
        String path = PathRules.normalize(raw);
        PathRules.problemWith(path).ifPresent(problem -> {
            throw ApiException.invalidField("INVALID_PATH", "path", problem);
        });
        return path;
    }
}
