package com.mockbox.controller;

import com.mockbox.dto.PageResponse;
import com.mockbox.dto.RecordingDtos;
import com.mockbox.service.RecordingService;
import com.mockbox.service.TrafficReplayService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/recordings")
@Tag(name = "Traffic recording and replay")
public class RecordingController {

    private final RecordingService recordings;
    private final TrafficReplayService replays;

    public RecordingController(RecordingService recordings, TrafficReplayService replays) {
        this.recordings = recordings;
        this.replays = replays;
    }

    @GetMapping
    public Mono<List<RecordingDtos.Session>> list() {
        return Blocking.call(recordings::findAll);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<RecordingDtos.Session> start(@Valid @RequestBody RecordingDtos.StartInput input) {
        return Blocking.call(() -> recordings.start(input));
    }

    @GetMapping("/{id}")
    public Mono<RecordingDtos.Session> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> recordings.findById(id));
    }

    @PostMapping("/{id}/pause")
    public Mono<RecordingDtos.Session> pause(@PathVariable("id") Long id) {
        return Blocking.call(() -> recordings.pause(id));
    }

    @PostMapping("/{id}/resume")
    public Mono<RecordingDtos.Session> resume(@PathVariable("id") Long id) {
        return Blocking.call(() -> recordings.resume(id));
    }

    @PostMapping("/{id}/stop")
    public Mono<RecordingDtos.Session> stop(@PathVariable("id") Long id) {
        return Blocking.call(() -> recordings.stop(id));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> delete(@PathVariable("id") Long id) {
        return Blocking.run(() -> recordings.delete(id));
    }

    @GetMapping("/{id}/export")
    public Mono<RecordingDtos.SessionExport> export(@PathVariable("id") Long id) {
        return Blocking.call(() -> recordings.export(id));
    }

    @GetMapping("/{id}/entry-ids")
    public Mono<List<Long>> entryIds(@PathVariable("id") Long id) {
        return Blocking.call(() -> recordings.entryIds(id));
    }

    @GetMapping("/{id}/entries")
    public Mono<PageResponse<RecordingDtos.EntrySummary>> entries(@PathVariable("id") Long id,
            @RequestParam(name = "path", required = false) String path,
            @RequestParam(name = "method", required = false) String method,
            @RequestParam(name = "status", required = false) Integer status,
            @RequestParam(name = "from", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(name = "to", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "25") int size) {
        var filter = new RecordingService.Filter(path, method, status, from, to);
        return Blocking.call(() -> recordings.search(id, filter, page, size));
    }

    @GetMapping("/entries/{entryId}")
    public Mono<RecordingDtos.Entry> entry(@PathVariable("entryId") Long entryId) {
        return Blocking.call(() -> recordings.entry(entryId));
    }

    @PostMapping("/entries/{entryId}/replay")
    public Mono<RecordingDtos.Comparison> replay(@PathVariable("entryId") Long entryId,
            @Valid @RequestBody RecordingDtos.ReplayInput input) {
        return Blocking.call(() -> replays.replay(entryId, input));
    }

    @GetMapping("/replays")
    public Mono<PageResponse<RecordingDtos.ReplaySummary>> history(
            @RequestParam(name = "sessionId", required = false) Long sessionId,
            @RequestParam(name = "entryId", required = false) Long entryId,
            @RequestParam(name = "runId", required = false) String runId,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "25") int size) {
        return Blocking.call(() -> replays.search(sessionId, entryId, runId, page, size));
    }

    @GetMapping("/replays/{replayId}")
    public Mono<RecordingDtos.Comparison> comparison(@PathVariable("replayId") Long replayId) {
        return Blocking.call(() -> replays.findById(replayId));
    }
}
