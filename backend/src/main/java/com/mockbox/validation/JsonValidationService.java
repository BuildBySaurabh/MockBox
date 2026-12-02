package com.mockbox.validation;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mockbox.exception.ApiException;
import org.springframework.stereotype.Service;

@Service
public class JsonValidationService {

    private final ObjectMapper objectMapper;

    public JsonValidationService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    /** Throws unless the text is exactly one JSON value with nothing after it. */
    public void requireValidJson(String text, String field) {
        try {
            JsonNode node = objectMapper.reader()
                    .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                    .readTree(text);
            if (node == null || node.isMissingNode()) {
                throw ApiException.invalidField("INVALID_JSON", field, "Not valid JSON.");
            }
        } catch (JsonProcessingException ex) {
            var location = ex.getLocation();
            String where = location == null ? ""
                    : " (line " + location.getLineNr() + ", column " + location.getColumnNr() + ")";
            throw ApiException.invalidField("INVALID_JSON", field, "Not valid JSON" + where + ".");
        }
    }
}
