package com.mockbox.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Serialises map values stored in text columns. */
@Component
public class JsonColumns {

    private final ObjectMapper objectMapper;

    public JsonColumns(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public String write(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Could not serialise column value", ex);
        }
    }

    public Map<String, String> readStringMap(String value) {
        return read(value, new TypeReference<LinkedHashMap<String, String>>() {});
    }

    public Map<String, List<String>> readMultiMap(String value) {
        return read(value, new TypeReference<LinkedHashMap<String, List<String>>>() {});
    }

    private <T> T read(String value, TypeReference<T> type) {
        try {
            return objectMapper.readValue(value, type);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Stored column value is not valid JSON", ex);
        }
    }
}
