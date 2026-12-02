package com.mockbox.service;

import com.mockbox.entity.RequestHistory;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.MockEndpointRepository;
import com.mockbox.repository.RequestHistoryRepository;
import com.mockbox.validation.SensitiveDataRedactor;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Scheduler;
import reactor.core.scheduler.Schedulers;

/**
 * Persists captured requests off the response path, on a small bounded pool. If the queue is full
 * the capture is dropped and logged rather than slowing down mock responses.
 */
@Service
public class RequestCaptureService {

    private static final Logger log = LoggerFactory.getLogger(RequestCaptureService.class);
    private static final int MAX_PATH_LENGTH = 2048;

    private final RequestHistoryRepository historyRepository;
    private final MockEndpointRepository endpointRepository;
    private final JsonColumns json;
    private final TransactionTemplate transaction;
    private final RecordingService recorder;
    private final AtomicInteger pending = new AtomicInteger();
    private final Scheduler scheduler = Schedulers.newBoundedElastic(2, 1000, "request-capture");

    public RequestCaptureService(RequestHistoryRepository historyRepository,
            MockEndpointRepository endpointRepository, JsonColumns json, TransactionTemplate transaction,
            RecordingService recorder) {
        this.recorder = recorder;
        this.historyRepository = historyRepository;
        this.endpointRepository = endpointRepository;
        this.json = json;
        this.transaction = transaction;
    }

    public void captureAsync(CapturedRequest captured) {
        pending.incrementAndGet();
        Mono.fromRunnable(() -> {
                    persist(captured);
                    // Its own transaction: a recording problem must not lose the history entry.
                    recorder.record(captured);
                })
                .subscribeOn(scheduler)
                .doFinally(signal -> pending.decrementAndGet())
                .subscribe(null, error ->
                        log.warn("Could not persist captured request: {}", error.getClass().getSimpleName()));
    }

    /** Number of captures accepted but not yet written. */
    public int pendingCaptures() {
        return pending.get();
    }

    void persist(CapturedRequest captured) {
        transaction.executeWithoutResult(status -> {
            RequestHistory entry = new RequestHistory();
            if (captured.endpointId() != null) {
                // The endpoint may have been deleted since it served the request.
                endpointRepository.findById(captured.endpointId()).ifPresent(entry::setEndpoint);
            }
            entry.setMethod(truncate(captured.method(), 16));
            entry.setPath(truncate(captured.path(), MAX_PATH_LENGTH));
            entry.setQueryParameters(json.write(SensitiveDataRedactor.redact(captured.queryParameters())));
            entry.setRequestHeaders(json.write(SensitiveDataRedactor.redact(captured.headers())));
            // PostgreSQL text cannot hold NUL, which binary payloads may contain.
            entry.setRequestBody(captured.body() == null ? null : captured.body().replace('\u0000', '�'));
            entry.setResponseStatus(captured.responseStatus());
            entry.setResponseHeaders(json.write(captured.responseHeaders()));
            entry.setResponseBody(captured.responseBody());
            entry.setResponseTimeMs(captured.responseTimeMs());
            entry.setCreatedAt(captured.receivedAt().truncatedTo(ChronoUnit.MICROS));
            historyRepository.save(entry);
        });
    }

    private static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }

    @PreDestroy
    void shutdown() {
        scheduler.disposeGracefully().block(Duration.ofSeconds(5));
    }
}
