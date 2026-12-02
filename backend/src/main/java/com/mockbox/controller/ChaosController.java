package com.mockbox.controller;

import com.mockbox.chaos.FaultType;
import com.mockbox.dto.ChaosDtos;
import com.mockbox.dto.PageResponse;
import com.mockbox.service.ChaosReportService;
import com.mockbox.service.ChaosRuleService;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/chaos")
@Tag(name = "Chaos engineering")
public class ChaosController {

    private final ChaosRuleService rules;
    private final ChaosReportService reports;

    public ChaosController(ChaosRuleService rules, ChaosReportService reports) {
        this.rules = rules;
        this.reports = reports;
    }

    @GetMapping("/status")
    public Mono<ChaosDtos.Status> status() {
        return Blocking.call(rules::status);
    }

    @PutMapping("/master")
    public Mono<ChaosDtos.Status> master(@RequestBody ChaosDtos.MasterInput input) {
        return Blocking.call(() -> rules.setMaster(input));
    }

    @PostMapping("/disable-all")
    public Mono<ChaosDtos.Status> disableAll() {
        return Blocking.call(rules::disableAll);
    }

    @GetMapping("/rules")
    public Mono<List<ChaosDtos.Rule>> list() {
        return Blocking.call(rules::findAll);
    }

    @GetMapping("/rules/{id}")
    public Mono<ChaosDtos.Rule> get(@PathVariable("id") Long id) {
        return Blocking.call(() -> rules.findById(id));
    }

    @PostMapping("/rules")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<ChaosDtos.Rule> create(@Valid @RequestBody ChaosDtos.RuleInput input) {
        return Blocking.call(() -> rules.create(input));
    }

    @PutMapping("/rules/{id}")
    public Mono<ChaosDtos.Rule> update(@PathVariable("id") Long id, @Valid @RequestBody ChaosDtos.RuleInput input) {
        return Blocking.call(() -> rules.update(id, input));
    }

    @DeleteMapping("/rules/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> delete(@PathVariable("id") Long id) {
        return Blocking.run(() -> rules.delete(id));
    }

    @PostMapping("/rules/{id}/duplicate")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<ChaosDtos.Rule> duplicate(@PathVariable("id") Long id) {
        return Blocking.call(() -> rules.duplicate(id));
    }

    @PostMapping("/rules/{id}/activate")
    public Mono<ChaosDtos.Rule> activate(@PathVariable("id") Long id,
            @Valid @RequestBody ChaosDtos.ActivateInput input) {
        return Blocking.call(() -> rules.activate(id, input));
    }

    @PostMapping("/rules/{id}/deactivate")
    public Mono<ChaosDtos.Rule> deactivate(@PathVariable("id") Long id) {
        return Blocking.call(() -> rules.deactivate(id));
    }

    @GetMapping("/stats")
    public Mono<ChaosDtos.Stats> stats() {
        return Blocking.call(reports::stats);
    }

    @GetMapping("/endpoints")
    public Mono<List<ChaosDtos.EndpointRules>> endpoints() {
        return Blocking.call(reports::byEndpoint);
    }

    @GetMapping("/executions")
    public Mono<PageResponse<ChaosDtos.Execution>> executions(
            @RequestParam(name = "path", required = false) String path,
            @RequestParam(name = "ruleId", required = false) Long ruleId,
            @RequestParam(name = "fault", required = false) FaultType fault,
            @RequestParam(name = "status", required = false) Integer status,
            @RequestParam(name = "from", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(name = "to", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "25") int size) {
        var filter = new ChaosReportService.Filter(path, ruleId, fault, status, from, to);
        return Blocking.call(() -> reports.search(filter, page, size));
    }

    @GetMapping("/executions/{id}")
    public Mono<ChaosDtos.Execution> execution(@PathVariable("id") Long id) {
        return Blocking.call(() -> reports.findById(id));
    }

    @DeleteMapping("/executions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public Mono<Void> clear() {
        return Blocking.run(reports::clear);
    }
}
