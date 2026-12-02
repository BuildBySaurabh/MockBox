package com.mockbox.service;

import com.mockbox.chaos.ChaosEngine;
import com.mockbox.chaos.FaultType;
import com.mockbox.chaos.TimeoutBehavior;
import com.mockbox.config.ChaosProperties;
import com.mockbox.dto.ChaosDtos;
import com.mockbox.entity.ChaosRule;
import com.mockbox.entity.HttpVerb;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.repository.ChaosRuleRepository;
import com.mockbox.repository.WebhookEndpointRepository;
import com.mockbox.validation.HeaderRules;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Rule management and safety rules. Writes run in an explicit transaction so the runtime cache is
 * cleared only after the change is committed.
 */
@Service
public class ChaosRuleService {

    private static final Set<Integer> ERROR_STATUSES = Set.of(400, 401, 403, 404, 408, 500, 502, 503, 504);

    private final ChaosRuleRepository rules;
    private final WebhookEndpointRepository webhooks;
    private final SettingsService settings;
    private final ChaosRuntime runtime;
    private final ChaosProperties limits;
    private final JsonColumns json;
    private final TransactionTemplate transaction;

    public ChaosRuleService(ChaosRuleRepository rules, WebhookEndpointRepository webhooks,
            SettingsService settings, ChaosRuntime runtime, ChaosProperties limits, JsonColumns json,
            TransactionTemplate transaction) {
        this.rules = rules;
        this.webhooks = webhooks;
        this.settings = settings;
        this.runtime = runtime;
        this.limits = limits;
        this.json = json;
        this.transaction = transaction;
    }

    public ChaosDtos.Status status() {
        boolean master = masterEnabled();
        int active = master ? rules.findByEnabledTrueAndActiveUntilAfter(Instant.now()).size() : 0;
        return new ChaosDtos.Status(master, active, limits.maxLatencyMs(), limits.maxTimeoutMs(),
                limits.maxDurationMinutes());
    }

    public ChaosDtos.Status setMaster(ChaosDtos.MasterInput input) {
        if (input.enabled() && !input.confirmed()) {
            throw confirmationRequired("Turning on chaos injection must be confirmed.");
        }
        settings.set(SettingsService.CHAOS_MASTER, Boolean.toString(input.enabled()));
        runtime.invalidate();
        return status();
    }

    /** Emergency stop: master off and every rule deactivated. */
    public ChaosDtos.Status disableAll() {
        transaction.executeWithoutResult(tx -> {
            settings.set(SettingsService.CHAOS_MASTER, "false");
            rules.findAll().forEach(ChaosRuleService::stop);
        });
        runtime.invalidate();
        return status();
    }

    public List<ChaosDtos.Rule> findAll() {
        boolean master = masterEnabled();
        return rules.findAllByOrderByPriorityDescIdAsc().stream().map(r -> toDto(r, master)).toList();
    }

    public ChaosDtos.Rule findById(Long id) {
        return toDto(require(id), masterEnabled());
    }

    /** New rules are always inactive. */
    public ChaosDtos.Rule create(ChaosDtos.RuleInput input) {
        ChaosRule rule = new ChaosRule();
        apply(rule, input);
        rule.setCreatedAt(now());
        return save(rule);
    }

    /** Editing deactivates the rule, so changed behaviour has to be confirmed again. */
    public ChaosDtos.Rule update(Long id, ChaosDtos.RuleInput input) {
        ChaosRule rule = require(id);
        apply(rule, input);
        stop(rule);
        return save(rule);
    }

    public ChaosDtos.Rule duplicate(Long id) {
        ChaosDtos.RuleInput source = toInput(require(id));
        ChaosRule copy = new ChaosRule();
        apply(copy, source);
        String name = source.name() + " (copy)";
        copy.setName(name.length() > 100 ? name.substring(0, 100) : name);
        copy.setCreatedAt(now());
        return save(copy);
    }

    public ChaosDtos.Rule activate(Long id, ChaosDtos.ActivateInput input) {
        if (!input.confirmed()) {
            throw confirmationRequired("Activating a chaos rule must be confirmed.");
        }
        ChaosRule rule = require(id);
        int minutes = input.durationMinutes() != null ? input.durationMinutes() : rule.getDurationMinutes();
        if (minutes > limits.maxDurationMinutes()) {
            throw invalid("durationMinutes", "The longest allowed duration is "
                    + limits.maxDurationMinutes() + " minutes.");
        }
        rule.setEnabled(true);
        rule.setActiveUntil(now().plus(Duration.ofMinutes(minutes)));
        return save(rule);
    }

    public ChaosDtos.Rule deactivate(Long id) {
        ChaosRule rule = require(id);
        stop(rule);
        return save(rule);
    }

    public void delete(Long id) {
        rules.delete(require(id));
        runtime.invalidate();
        runtime.reset(id);
    }

    private ChaosDtos.Rule save(ChaosRule rule) {
        rule.setUpdatedAt(now());
        ChaosRule saved = rules.saveAndFlush(rule);
        runtime.invalidate();
        runtime.reset(saved.getId());
        return toDto(saved, masterEnabled());
    }

    private static void stop(ChaosRule rule) {
        rule.setEnabled(false);
        rule.setActiveUntil(null);
    }

    private boolean masterEnabled() {
        return settings.get(SettingsService.CHAOS_MASTER).map(Boolean::parseBoolean).orElse(false);
    }

    private ChaosRule require(Long id) {
        return rules.findById(id).orElseThrow(() -> ApiException.notFound("Chaos rule", id));
    }

    private void apply(ChaosRule rule, ChaosDtos.RuleInput in) {
        String target = in.targetType().toUpperCase(Locale.ROOT);
        String pattern = in.pathPattern() == null ? "" : in.pathPattern().trim();
        if (ChaosEngine.WEBHOOK.equals(target)) {
            if (in.webhookEndpointId() == null || !webhooks.existsById(in.webhookEndpointId())) {
                throw invalid("webhookEndpointId", "Choose the webhook this rule applies to.");
            }
            pattern = "";
        } else if (!ChaosEngine.MOCK.equals(target)) {
            throw invalid("targetType", "Target must be MOCK or WEBHOOK.");
        } else if (!pattern.isEmpty() && (!pattern.startsWith("/") || pattern.contains("?")
                || pattern.replaceAll("/\\*\\*$", "").contains("**"))) {
            throw invalid("pathPattern", "Start with \"/\". Use * for one segment, or end with /** for any depth.");
        }
        String methods = in.methods().stream().map(m -> m.toUpperCase(Locale.ROOT)).peek(m -> {
            if (Arrays.stream(HttpVerb.values()).noneMatch(v -> v.name().equals(m))) {
                throw invalid("methods", "Methods must be GET, POST, PUT, PATCH or DELETE.");
            }
        }).distinct().sorted().collect(Collectors.joining(","));

        FaultType fault = in.faultType();
        if (fault == FaultType.LATENCY && (in.latencyMaxMs() < 1 || in.latencyMinMs() > in.latencyMaxMs()
                || in.latencyMaxMs() > limits.maxLatencyMs())) {
            throw invalid("latencyMaxMs", "Delays need minimum ≤ maximum, from 1 to " + limits.maxLatencyMs() + " ms.");
        }
        if (fault == FaultType.ERROR && !ERROR_STATUSES.contains(in.statusCode())) {
            throw invalid("statusCode", "Choose 400, 401, 403, 404, 408, 500, 502, 503 or 504.");
        }
        if (fault == FaultType.RATE_LIMIT && (in.rateLimit() < 1 || in.windowSeconds() < 1)) {
            throw invalid("rateLimit", "Allow at least 1 request in a window of at least 1 second.");
        }
        if (fault == FaultType.TIMEOUT && (in.timeoutMs() < 1 || in.timeoutMs() > limits.maxTimeoutMs()
                || in.timeoutBehavior() == null)) {
            throw invalid("timeoutMs", "Use 1 to " + limits.maxTimeoutMs() + " ms and choose a behaviour.");
        }
        if (in.durationMinutes() > limits.maxDurationMinutes()) {
            throw invalid("durationMinutes", "The longest allowed duration is "
                    + limits.maxDurationMinutes() + " minutes.");
        }
        Map<String, String> headers = in.responseHeaders() == null ? Map.of() : in.responseHeaders();
        HeaderRules.problemWith(headers).ifPresent(problem -> {
            throw invalid("responseHeaders", problem);
        });

        // The enabled flag is only changed by activate and deactivate.
        rule.setName(in.name().trim());
        rule.setDescription(blankToNull(in.description()));
        rule.setTargetType(target);
        rule.setWebhookEndpointId(ChaosEngine.WEBHOOK.equals(target) ? in.webhookEndpointId() : null);
        rule.setMethods(methods);
        rule.setPathPattern(pattern);
        rule.setHeaderName(blankToNull(in.headerName()));
        rule.setHeaderValue(blankToNull(in.headerValue()));
        rule.setProbability(in.probability());
        rule.setPriority(in.priority());
        rule.setFaultType(fault);
        rule.setLatencyMinMs(in.latencyMinMs());
        rule.setLatencyMaxMs(in.latencyMaxMs());
        rule.setStatusCode(in.statusCode());
        rule.setResponseBody(blankToNull(in.responseBody()));
        rule.setResponseHeaders(json.write(headers));
        rule.setRateLimit(in.rateLimit());
        rule.setWindowSeconds(in.windowSeconds());
        rule.setPerClient(in.perClient());
        rule.setRetryAfterHeader(in.retryAfterHeader());
        rule.setTimeoutMs(in.timeoutMs());
        rule.setTimeoutBehavior(in.timeoutBehavior() == null ? TimeoutBehavior.RESPOND_504 : in.timeoutBehavior());
        rule.setDurationMinutes(in.durationMinutes());
    }

    private ChaosDtos.RuleInput toInput(ChaosRule r) {
        return new ChaosDtos.RuleInput(r.getName(), r.getDescription(), r.getTargetType(), r.getWebhookEndpointId(),
                List.copyOf(ChaosRuntime.methodSet(r.getMethods())), r.getPathPattern(), r.getHeaderName(),
                r.getHeaderValue(), r.getProbability(), r.getPriority(), r.getFaultType(), r.getLatencyMinMs(),
                r.getLatencyMaxMs(), r.getStatusCode(), r.getResponseBody(),
                json.readStringMap(r.getResponseHeaders()), r.getRateLimit(), r.getWindowSeconds(), r.isPerClient(),
                r.isRetryAfterHeader(), r.getTimeoutMs(), r.getTimeoutBehavior(), r.getDurationMinutes());
    }

    ChaosDtos.Rule toDto(ChaosRule r, boolean master) {
        String state = !r.isEnabled() ? "INACTIVE"
                : r.getActiveUntil() == null || !r.getActiveUntil().isAfter(Instant.now()) ? "EXPIRED"
                : master ? "ACTIVE" : "ARMED";
        return new ChaosDtos.Rule(r.getId(), toInput(r), state, r.getActiveUntil(), r.getCreatedAt(),
                r.getUpdatedAt());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static Instant now() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    private static ApiException invalid(String field, String message) {
        return ApiException.invalidField("VALIDATION_FAILED", field, message);
    }

    private static ApiException confirmationRequired(String message) {
        return ApiException.invalidField("CONFIRMATION_REQUIRED", "confirmed", message);
    }
}
