package com.mockbox.mapper;

import com.mockbox.dto.RequestDetail;
import com.mockbox.dto.RequestSummary;
import com.mockbox.entity.MockEndpoint;
import com.mockbox.entity.RequestHistory;
import org.springframework.stereotype.Component;

/** Must be called inside a transaction: reads the lazy endpoint relationship. */
@Component
public class RequestMapper {

    private final JsonColumns json;

    public RequestMapper(JsonColumns json) {
        this.json = json;
    }

    public RequestSummary toSummary(RequestHistory r) {
        MockEndpoint endpoint = r.getEndpoint();
        return new RequestSummary(r.getId(), endpoint == null ? null : endpoint.getId(), r.getMethod(),
                r.getPath(), r.getResponseStatus(), r.getResponseTimeMs(), r.getCreatedAt());
    }

    public RequestDetail toDetail(RequestHistory r) {
        MockEndpoint endpoint = r.getEndpoint();
        return new RequestDetail(r.getId(),
                endpoint == null ? null : endpoint.getId(),
                endpoint == null ? null : endpoint.getName(),
                r.getMethod(), r.getPath(),
                json.readMultiMap(r.getQueryParameters()),
                json.readMultiMap(r.getRequestHeaders()),
                r.getRequestBody(), r.getResponseStatus(),
                json.readStringMap(r.getResponseHeaders()),
                r.getResponseBody(), r.getResponseTimeMs(), r.getCreatedAt());
    }
}
