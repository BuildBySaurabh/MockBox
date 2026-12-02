package com.mockbox.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mockbox.dto.EnvironmentDtos;
import com.mockbox.entity.Environment;
import com.mockbox.env.SecretCipher;
import com.mockbox.env.Variables;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.outbound.ForwardHeaderRules;
import com.mockbox.outbound.PinnedHttpClient;
import com.mockbox.repository.EnvironmentRepository;
import com.mockbox.validation.SensitiveDataRedactor;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class EnvironmentService {

    private static final String FORMAT = "mockbox-environment/1";
    private static final Set<String> TYPES =
            Set.of("LOCAL", "DEVELOPMENT", "TESTING", "STAGING", "PRODUCTION", "CUSTOM");
    private static final Set<String> AUTH_TYPES = Set.of("NONE", "BEARER", "BASIC", "API_KEY");

    /** Everything needed to send a request. Never leaves the server. */
    public record Resolved(String name, String baseUrl, Map<String, String> values, List<String> secrets,
            List<PinnedHttpClient.Header> headers) {}

    private record Stored(String key, String value, boolean secret) {}

    private final EnvironmentRepository repository;
    private final SettingsService settings;
    private final JsonColumns json;
    private final ObjectMapper objectMapper;
    private final SecretCipher cipher;

    public EnvironmentService(EnvironmentRepository repository, SettingsService settings, JsonColumns json,
            ObjectMapper objectMapper, @Value("${mockbox.encryption-key:}") String encryptionKey) {
        this.repository = repository;
        this.settings = settings;
        this.json = json;
        this.objectMapper = objectMapper;
        this.cipher = new SecretCipher(encryptionKey);
    }

    public boolean secretsAvailable() {
        return cipher.available();
    }

    @Transactional(readOnly = true)
    public EnvironmentDtos.Listing list() {
        Long active = activeId();
        return new EnvironmentDtos.Listing(
                repository.findAllByOrderByNameAsc().stream().map(e -> toDto(e, active)).toList(),
                active, cipher.available());
    }

    @Transactional(readOnly = true)
    public EnvironmentDtos.Environment findById(Long id) {
        return toDto(require(id), activeId());
    }

    public EnvironmentDtos.Environment create(EnvironmentDtos.Input input) {
        if (repository.existsByName(input.name().trim())) {
            throw invalid("name", "An environment with this name already exists.");
        }
        Environment environment = new Environment();
        environment.setCreatedAt(now());
        apply(environment, input, Map.of(), false);
        return toDto(repository.saveAndFlush(environment), activeId());
    }

    public EnvironmentDtos.Environment update(Long id, EnvironmentDtos.Input input) {
        Environment environment = require(id);
        if (!environment.getName().equals(input.name().trim()) && repository.existsByName(input.name().trim())) {
            throw invalid("name", "An environment with this name already exists.");
        }
        Map<String, Stored> existing = new LinkedHashMap<>();
        stored(environment).forEach(v -> existing.put(v.key(), v));
        apply(environment, input, existing, false);
        return toDto(repository.saveAndFlush(environment), activeId());
    }

    public EnvironmentDtos.Environment duplicate(Long id) {
        Environment source = require(id);
        Environment copy = new Environment();
        copy.setName(freeName(source.getName(), "copy"));
        copy.setType(source.getType());
        copy.setBaseUrl(source.getBaseUrl());
        // Ciphertext is copied as it is, so duplicating never exposes a secret.
        copy.setVariables(source.getVariables());
        copy.setDefaultHeaders(source.getDefaultHeaders());
        copy.setAuth(source.getAuth());
        copy.setCreatedAt(now());
        copy.setUpdatedAt(now());
        return toDto(repository.saveAndFlush(copy), activeId());
    }

    public void delete(Long id) {
        repository.delete(require(id));
        if (Objects.equals(activeId(), id)) {
            settings.remove(SettingsService.ACTIVE_ENVIRONMENT);
        }
    }

    /** @param id the environment to make active, or null for none */
    public EnvironmentDtos.Listing activate(Long id) {
        if (id == null) {
            settings.remove(SettingsService.ACTIVE_ENVIRONMENT);
        } else {
            require(id);
            settings.set(SettingsService.ACTIVE_ENVIRONMENT, id.toString());
        }
        return list();
    }

    @Transactional(readOnly = true)
    public String activeName() {
        Long id = activeId();
        return id == null ? null : repository.findById(id).map(Environment::getName).orElse(null);
    }

    @Transactional(readOnly = true)
    public EnvironmentDtos.Transfer export(Long id, EnvironmentDtos.ExportRequest request) {
        if (request.includeSecrets() && !request.confirmed()) {
            throw ApiException.invalidField("CONFIRMATION_REQUIRED", "confirmed",
                    "Exporting secrets in plain text must be confirmed.");
        }
        Environment e = require(id);
        List<EnvironmentDtos.Variable> variables = stored(e).stream().map(v -> {
            String value = !v.secret() ? v.value()
                    : request.includeSecrets() && v.value() != null ? decrypt(v.value()) : null;
            return new EnvironmentDtos.Variable(v.key(), value, v.secret(), value != null);
        }).toList();
        return new EnvironmentDtos.Transfer(FORMAT, e.getName(), e.getType(), e.getBaseUrl(), variables,
                headers(e), auth(e));
    }

    public EnvironmentDtos.Environment importEnvironment(EnvironmentDtos.Transfer file) {
        if (!FORMAT.equals(file.format())) {
            throw invalid("format", "This is not a MockBox environment file.");
        }
        String name = repository.existsByName(file.name().trim())
                ? freeName(file.name().trim(), "imported") : file.name().trim();
        Environment environment = new Environment();
        environment.setCreatedAt(now());
        apply(environment, new EnvironmentDtos.Input(name, file.type(), file.baseUrl(), file.variables(),
                file.defaultHeaders(), file.auth()), Map.of(), true);
        return toDto(repository.saveAndFlush(environment), activeId());
    }

    @Transactional(readOnly = true)
    public Resolved resolve(Long id) {
        Environment e = require(id);
        Map<String, String> values = new LinkedHashMap<>();
        List<String> secrets = new ArrayList<>();
        stored(e).forEach(v -> {
            if (v.value() == null) {
                return;
            }
            String value = v.secret() ? decrypt(v.value()) : v.value();
            values.put(v.key(), value);
            if (v.secret()) {
                secrets.add(value);
            }
        });
        try {
            List<PinnedHttpClient.Header> result = new ArrayList<>();
            headers(e).forEach(h -> result.add(
                    new PinnedHttpClient.Header(h.name(), Variables.resolve(h.value(), values))));
            EnvironmentDtos.Auth auth = auth(e);
            String credential = Variables.resolve(auth.secret(), values);
            switch (auth.type()) {
                case "BEARER" -> replace(result, "Authorization", "Bearer " + credential);
                case "BASIC" -> {
                    String pair = Variables.resolve(auth.username(), values) + ":" + credential;
                    String encoded = Base64.getEncoder().encodeToString(pair.getBytes(StandardCharsets.UTF_8));
                    secrets.add(encoded);
                    replace(result, "Authorization", "Basic " + encoded);
                }
                case "API_KEY" -> replace(result, auth.headerName(), credential);
                default -> { }
            }
            return new Resolved(e.getName(), Variables.resolve(e.getBaseUrl(), values), values, secrets, result);
        } catch (IllegalArgumentException ex) {
            throw invalid("environment", e.getName() + ": " + ex.getMessage());
        }
    }

    private static void replace(List<PinnedHttpClient.Header> headers, String name, String value) {
        headers.removeIf(h -> h.name().equalsIgnoreCase(name));
        headers.add(new PinnedHttpClient.Header(name, value));
    }

    private String decrypt(String value) {
        try {
            return cipher.decrypt(value);
        } catch (IllegalStateException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "SECRET_UNREADABLE", ex.getMessage()
                    + ". Check MOCKBOX_ENCRYPTION_KEY.");
        }
    }

    private void apply(Environment target, EnvironmentDtos.Input in, Map<String, Stored> existing,
            boolean importing) {
        String type = in.type().toUpperCase(Locale.ROOT);
        if (!TYPES.contains(type)) {
            throw invalid("type", "Unknown environment type.");
        }
        validateBaseUrl(in.baseUrl().trim());

        List<Stored> variables = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (EnvironmentDtos.Variable v : in.variables()) {
            if (!Variables.isName(v.key())) {
                throw invalid("variables", "\"" + v.key() + "\" is not a valid variable name.");
            }
            if (!keys.add(v.key())) {
                throw invalid("variables", "Variable \"" + v.key() + "\" is listed twice.");
            }
            if (!v.secret() && SensitiveDataRedactor.isSensitive(v.key())) {
                throw invalid("variables", "\"" + v.key() + "\" looks sensitive. Mark it as secret.");
            }
            variables.add(store(v, existing.get(v.key()), importing));
        }

        for (EnvironmentDtos.Header h : in.defaultHeaders()) {
            if (SensitiveDataRedactor.isSensitive(h.name()) && !h.value().contains("{{")) {
                throw invalid("defaultHeaders", "Put the value of \"" + h.name()
                        + "\" in a secret variable and reference it as {{name}}.");
            }
        }
        ForwardHeaderRules.problemWith(in.defaultHeaders().stream()
                .map(h -> new PinnedHttpClient.Header(h.name(), h.value())).toList()).ifPresent(problem -> {
                    throw invalid("defaultHeaders", problem);
                });

        String authType = in.auth().type() == null ? "NONE" : in.auth().type().toUpperCase(Locale.ROOT);
        if (!AUTH_TYPES.contains(authType)) {
            throw invalid("auth", "Unknown authentication type.");
        }
        if (!authType.equals("NONE") && !Variables.isReference(in.auth().secret())) {
            throw invalid("auth", "Reference a secret variable, such as {{api_token}}. Literal secrets are refused.");
        }
        if (authType.equals("BASIC") && (in.auth().username() == null || in.auth().username().isBlank())) {
            throw invalid("auth", "Enter a user name.");
        }
        if (authType.equals("API_KEY") && (in.auth().headerName() == null || in.auth().headerName().isBlank())) {
            throw invalid("auth", "Enter the header name for the API key.");
        }
        boolean none = authType.equals("NONE");
        EnvironmentDtos.Auth auth = new EnvironmentDtos.Auth(authType, none ? null : in.auth().username(),
                none ? null : in.auth().secret(), none ? null : in.auth().headerName());

        target.setName(in.name().trim());
        target.setType(type);
        target.setBaseUrl(in.baseUrl().trim());
        target.setVariables(json.write(variables));
        target.setDefaultHeaders(json.write(in.defaultHeaders()));
        target.setAuth(json.write(auth));
        target.setUpdatedAt(now());
    }

    private Stored store(EnvironmentDtos.Variable v, Stored previous, boolean importing) {
        boolean supplied = v.value() != null && !v.value().isEmpty();
        if (!v.secret()) {
            // Otherwise unticking "secret" would reveal the stored value.
            if (previous != null && previous.secret() && !supplied) {
                throw invalid("variables", "Enter a new value to stop treating \"" + v.key() + "\" as secret.");
            }
            return new Stored(v.key(), v.value() == null ? "" : v.value(), false);
        }
        if (!supplied) {
            if (previous != null && previous.secret()) {
                return previous;
            }
            if (importing) {
                return new Stored(v.key(), null, true);
            }
            throw invalid("variables", "Enter a value for the secret \"" + v.key() + "\".");
        }
        if (!cipher.available()) {
            throw invalid("variables", "Set MOCKBOX_ENCRYPTION_KEY on the server before storing secrets.");
        }
        return new Stored(v.key(), cipher.encrypt(v.value()), true);
    }

    private static void validateBaseUrl(String baseUrl) {
        String sample = baseUrl.replaceAll("\\{\\{[^{}]*}}", "x");
        if (baseUrl.startsWith("{{")) {
            return;
        }
        try {
            URI uri = URI.create(sample);
            if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null
                    || uri.getRawFragment() != null || !("http".equalsIgnoreCase(uri.getScheme())
                    || "https".equalsIgnoreCase(uri.getScheme()))) {
                throw new IllegalArgumentException();
            }
        } catch (IllegalArgumentException ex) {
            throw invalid("baseUrl", "Enter an http or https URL without credentials, query or fragment.");
        }
    }

    private String freeName(String base, String label) {
        String stem = base.length() > 80 ? base.substring(0, 80) : base;
        String candidate = stem + " (" + label + ")";
        for (int i = 2; repository.existsByName(candidate); i++) {
            candidate = stem + " (" + label + " " + i + ")";
        }
        return candidate;
    }

    private Long activeId() {
        return settings.get(SettingsService.ACTIVE_ENVIRONMENT).map(Long::valueOf).orElse(null);
    }

    private Environment require(Long id) {
        return repository.findById(id).orElseThrow(() -> ApiException.notFound("Environment", id));
    }

    private List<Stored> stored(Environment e) {
        return read(e.getVariables(), new TypeReference<List<Stored>>() {});
    }

    private List<EnvironmentDtos.Header> headers(Environment e) {
        return read(e.getDefaultHeaders(), new TypeReference<List<EnvironmentDtos.Header>>() {});
    }

    private EnvironmentDtos.Auth auth(Environment e) {
        return read(e.getAuth(), new TypeReference<EnvironmentDtos.Auth>() {});
    }

    private <T> T read(String value, TypeReference<T> type) {
        try {
            return objectMapper.readValue(value, type);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Stored environment data is not valid JSON", ex);
        }
    }

    private EnvironmentDtos.Environment toDto(Environment e, Long activeId) {
        List<EnvironmentDtos.Variable> variables = stored(e).stream()
                .map(v -> new EnvironmentDtos.Variable(v.key(), v.secret() ? null : v.value(), v.secret(),
                        v.value() != null))
                .toList();
        return new EnvironmentDtos.Environment(e.getId(), e.getName(), e.getType(), e.getBaseUrl(), variables,
                headers(e), auth(e), e.getId().equals(activeId), e.getUpdatedAt());
    }

    private static Instant now() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    private static ApiException invalid(String field, String message) {
        return ApiException.invalidField("VALIDATION_FAILED", field, message);
    }
}
