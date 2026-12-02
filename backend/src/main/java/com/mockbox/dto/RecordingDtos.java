package com.mockbox.dto;

import com.mockbox.traffic.ResponseDiff;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class RecordingDtos {

    private RecordingDtos() {
    }

    public record StartInput(@NotBlank @Size(max = 100) String name, boolean maskBodyFields,
            boolean includeBodies) {
    }

    public record Session(Long id, String name, String status, boolean maskBodyFields, boolean includeBodies,
            String environmentName, int entryCount, int droppedCount, Instant createdAt, Instant stoppedAt) {
    }

    public record EntrySummary(Long id, long sessionId, String method, String path, String endpointName,
            int responseStatus, long durationMs, Instant recordedAt) {
    }

    public record Entry(EntrySummary summary, Map<String, List<String>> queryParameters,
            Map<String, List<String>> requestHeaders, String requestBody,
            Map<String, String> responseHeaders, String responseBody) {
    }

    public record ExportedEntry(String method, String path, Map<String, List<String>> queryParameters,
            Map<String, List<String>> requestHeaders, String requestBody, int responseStatus,
            Map<String, String> responseHeaders, String responseBody, long durationMs, Instant recordedAt) {
    }

    public record SessionExport(String format, String name, String environmentName, Instant exportedAt,
            List<ExportedEntry> entries) {
    }

    /**
     * {@code target}: LOCAL_MOCKS, ENVIRONMENT or URL. Null {@code headers} or {@code body} means
     * "use what was recorded". {@code runId} groups the requests of one sequential run.
     */
    public record ReplayInput(@NotBlank String target, Long environmentId, @Size(max = 2048) String baseUrl,
            List<EnvironmentDtos.@Valid @NotNull Header> headers, @Size(max = 1048576) String body,
            @Size(max = 36) String runId, boolean confirmed) {
    }

    public record ReplaySummary(Long id, long entryId, long sessionId, String runId, String targetLabel,
            String url, int originalStatus, Integer replayStatus, String errorMessage, long originalDurationMs,
            long durationMs, Instant createdAt) {
    }

    public record Side(Integer status, Map<String, List<String>> headers, String body, long durationMs) {
    }

    public record Comparison(ReplaySummary summary, Map<String, List<String>> sentHeaders, String sentBody,
            Side original, Side replay, boolean statusMatches, List<ResponseDiff.HeaderDiff> headers,
            ResponseDiff.BodyDiff body, boolean responseTruncated, String notes) {
    }
}
