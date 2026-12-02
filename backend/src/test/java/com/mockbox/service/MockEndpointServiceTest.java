package com.mockbox.service;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mockbox.dto.EndpointRequest;
import com.mockbox.entity.HttpVerb;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.EndpointMapper;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.MockEndpointRepository;
import com.mockbox.validation.JsonValidationService;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class MockEndpointServiceTest {

    @Mock MockEndpointRepository repository;
    MockEndpointService service;

    @BeforeEach
    void setUp() {
        var objectMapper = new ObjectMapper();
        var columns = new JsonColumns(objectMapper);
        service = new MockEndpointService(
                repository, new JsonValidationService(objectMapper), new EndpointMapper(columns), columns);
    }

    @Test
    void doesNotSaveADuplicate() {
        when(repository.existsByMethodAndPath(HttpVerb.GET, "/a")).thenReturn(true);

        assertThatThrownBy(() -> service.create(request(200, "{}")))
                .isInstanceOf(ApiException.class).hasMessageContaining("already exists");
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void rejectsABodyOnNoContent() {
        assertThatThrownBy(() -> service.create(request(204, "{}")))
                .isInstanceOf(ApiException.class).hasMessageContaining("cannot have a response body");
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void reportsAMissingEndpoint() {
        when(repository.findById(7L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(7L))
                .isInstanceOf(ApiException.class).hasMessageContaining("was not found");
    }

    private static EndpointRequest request(int status, String body) {
        return new EndpointRequest("A", "GET", "/a", status, body, Map.of(), null, true);
    }
}
