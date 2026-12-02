package com.mockbox.dto;

import com.mockbox.openapi.OpenApiModel;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class OpenApiDtos {

    private OpenApiDtos() {
    }

    /** Give either {@code content} (with an optional file name) or {@code url}. */
    public record ImportInput(@Size(max = 1000000) String content, @Size(max = 255) String fileName,
            @Size(max = 2048) String url) {
    }

    public record Summary(Long id, String title, String apiVersion, String specVersion, int operationCount,
            String source, Instant createdAt) {
    }

    public record Detail(Summary summary, OpenApiModel.Document document) {
    }

    public record OperationRef(@NotNull String method, @NotNull String path) {
    }

    public record MockInput(@NotEmpty @Size(max = 200) List<@Valid OperationRef> operations) {
    }

    /** {@code result} is CREATED or SKIPPED. */
    public record MockResult(String method, String path, String mockPath, String result, String reason,
            Long endpointId) {
    }
}
