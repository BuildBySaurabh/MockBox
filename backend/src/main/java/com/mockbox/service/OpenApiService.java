package com.mockbox.service;

import com.mockbox.config.WebhookProperties;
import com.mockbox.dto.ApiError.FieldIssue;
import com.mockbox.dto.EndpointRequest;
import com.mockbox.dto.OpenApiDtos;
import com.mockbox.entity.OpenApiDocument;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.JsonColumns;
import com.mockbox.openapi.ExampleGenerator;
import com.mockbox.openapi.InvalidSpecException;
import com.mockbox.openapi.OpenApiModel;
import com.mockbox.openapi.OpenApiReader;
import com.mockbox.openapi.SpecParser;
import com.mockbox.outbound.DestinationPolicy;
import com.mockbox.outbound.PayloadText;
import com.mockbox.outbound.PinnedHttpClient;
import com.mockbox.repository.OpenApiDocumentRepository;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class OpenApiService {

    private static final int MAX_DOCUMENTS = 50;
    private static final Pattern PATH_PARAMETER = Pattern.compile("\\{([^{}/]+)}");

    public record Raw(String content, String fileName) {}

    private final OpenApiDocumentRepository repository;
    private final MockEndpointService mocks;
    private final JsonColumns json;
    private final DestinationPolicy policy;
    private final PinnedHttpClient client;

    public OpenApiService(OpenApiDocumentRepository repository, MockEndpointService mocks, JsonColumns json,
            WebhookProperties properties, @Value("${server.port:8080}") int serverPort) {
        this.repository = repository;
        this.mocks = mocks;
        this.json = json;
        this.policy = new DestinationPolicy(
                DestinationPolicy.parseList(properties.replayAllowedTargets()), serverPort);
        this.client = new PinnedHttpClient(Duration.ofSeconds(15), SpecParser.MAX_CHARS + 1);
    }

    public List<OpenApiDtos.Summary> findAll() {
        return repository.findAll(Sort.by(Sort.Direction.DESC, "id")).stream().map(OpenApiService::summary).toList();
    }

    public OpenApiDtos.Detail findById(Long id) {
        OpenApiDocument document = require(id);
        return new OpenApiDtos.Detail(summary(document), read(document.getContent()));
    }

    public OpenApiDtos.Detail importDocument(OpenApiDtos.ImportInput input) {
        boolean fromUrl = input.url() != null && !input.url().isBlank();
        boolean fromContent = input.content() != null && !input.content().isBlank();
        if (fromUrl == fromContent) {
            throw ApiException.invalidField("VALIDATION_FAILED", "content", "Provide a file or a URL, not both.");
        }
        if (repository.count() >= MAX_DOCUMENTS) {
            throw new ApiException(HttpStatus.CONFLICT, "LIMIT_REACHED",
                    "Delete an imported API first. The limit is " + MAX_DOCUMENTS + ".");
        }
        String content = fromUrl ? download(input.url().trim()) : input.content();
        OpenApiModel.Document parsed = read(content);

        OpenApiDocument document = new OpenApiDocument();
        document.setTitle(cut(parsed.title(), 255));
        document.setApiVersion(cut(parsed.version(), 100));
        document.setSpecVersion(cut(parsed.openapiVersion(), 16));
        document.setOperationCount(parsed.operations().size());
        String fileName = input.fileName() == null || input.fileName().isBlank() ? "Pasted text" : input.fileName();
        // A URL may carry an access token in its query string, which is not stored.
        document.setSource(cut(fromUrl ? input.url().trim().split("\\?", 2)[0] : fileName, 2048));
        document.setContent(content);
        document.setCreatedAt(Instant.now().truncatedTo(ChronoUnit.MICROS));
        repository.saveAndFlush(document);
        return new OpenApiDtos.Detail(summary(document), parsed);
    }

    public Raw export(Long id) {
        OpenApiDocument document = require(id);
        boolean isJson = document.getContent().stripLeading().startsWith("{");
        return new Raw(document.getContent(), "openapi-" + id + (isJson ? ".json" : ".yaml"));
    }

    public void delete(Long id) {
        repository.delete(require(id));
    }

    /** Each endpoint is created on its own, so one conflict does not undo the others. */
    public List<OpenApiDtos.MockResult> createMocks(Long id, OpenApiDtos.MockInput input) {
        OpenApiModel.Document document = read(require(id).getContent());
        List<OpenApiDtos.MockResult> results = new ArrayList<>();
        for (OpenApiDtos.OperationRef ref : input.operations()) {
            OpenApiModel.Operation operation = document.operations().stream()
                    .filter(o -> o.method().equals(ref.method()) && o.path().equals(ref.path()))
                    .findFirst().orElse(null);
            results.add(operation == null
                    ? new OpenApiDtos.MockResult(ref.method(), ref.path(), null, "SKIPPED",
                            "Not in this document.", null)
                    : createMock(operation));
        }
        return results;
    }

    private OpenApiDtos.MockResult createMock(OpenApiModel.Operation operation) {
        String path = concretePath(operation);
        OpenApiModel.Response success = operation.responses().stream()
                .filter(r -> r.status().matches("2\\d\\d")).findFirst()
                .orElse(operation.responses().stream().filter(r -> r.status().equals("default"))
                        .findFirst().orElse(null));
        int status = success != null && success.status().matches("2\\d\\d")
                ? Integer.parseInt(success.status()) : 200;
        OpenApiModel.Content content = success == null ? null : success.content();
        String body = status == 204 || status == 205 || content == null || content.example() == null
                || !content.contentType().contains("json") ? null : json.write(content.example());
        String name = Stream.of(operation.summary(), operation.operationId())
                .filter(text -> text != null && !text.isBlank())
                .findFirst().orElse(operation.method() + " " + path);
        // The service is called directly, so the request's size limits are enforced here.
        if (body != null && body.length() > 262_144) {
            return new OpenApiDtos.MockResult(operation.method(), operation.path(), path, "SKIPPED",
                    "The example response is larger than 256 KB.", null);
        }
        try {
            Long created = mocks.create(new EndpointRequest(cut(name, 100), operation.method(), path, status, body,
                    Map.of(), "Created from an OpenAPI definition: " + cut(operation.path(), 500), true)).id();
            return new OpenApiDtos.MockResult(operation.method(), operation.path(), path, "CREATED", null, created);
        } catch (ApiException ex) {
            return new OpenApiDtos.MockResult(operation.method(), operation.path(), path, "SKIPPED",
                    ex.getMessage(), null);
        }
    }

    /** MockBox paths are static, so each {parameter} is replaced by an example value. */
    private static String concretePath(OpenApiModel.Operation operation) {
        Matcher matcher = PATH_PARAMETER.matcher(operation.path());
        StringBuilder out = new StringBuilder();
        while (matcher.find()) {
            String name = matcher.group(1);
            Object example = operation.parameters().stream()
                    .filter(p -> p.in().equals("path") && p.name().equals(name))
                    .findFirst().map(p -> ExampleGenerator.generate(p.schema())).orElse(null);
            String value = example == null ? "1" : String.valueOf(example);
            matcher.appendReplacement(out, value.matches("[A-Za-z0-9_-]{1,64}") ? value : "1");
        }
        matcher.appendTail(out);
        return out.toString();
    }

    /** The same destination checks as replay: no internal addresses and no redirects. */
    private String download(String url) {
        try {
            PinnedHttpClient.Response response = client.send(policy.check(url), "GET",
                    List.of(new PinnedHttpClient.Header("Accept", "application/json, application/yaml, */*")), null);
            if (response.status() != 200) {
                throw urlProblem("The server replied HTTP " + response.status() + ". Redirects are not followed.");
            }
            if (response.truncated()) {
                throw urlProblem("The document is too large.");
            }
            return PayloadText.decode(response.body()).orElseThrow(() -> urlProblem("The file is not UTF-8 text."));
        } catch (DestinationPolicy.BlockedException | IllegalArgumentException ex) {
            throw urlProblem(ex.getMessage());
        } catch (IOException ex) {
            throw urlProblem("The document could not be downloaded.");
        }
    }

    private static OpenApiModel.Document read(String content) {
        try {
            return OpenApiReader.read(SpecParser.parse(content));
        } catch (InvalidSpecException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SPECIFICATION", ex.getMessage(),
                    ex.getErrors().stream().map(message -> new FieldIssue("content", message)).toList());
        }
    }

    private static ApiException urlProblem(String message) {
        return ApiException.invalidField("IMPORT_URL_FAILED", "url", message);
    }

    private OpenApiDocument require(Long id) {
        return repository.findById(id).orElseThrow(() -> ApiException.notFound("Imported API", id));
    }

    private static OpenApiDtos.Summary summary(OpenApiDocument d) {
        return new OpenApiDtos.Summary(d.getId(), d.getTitle(), d.getApiVersion(), d.getSpecVersion(),
                d.getOperationCount(), d.getSource(), d.getCreatedAt());
    }

    private static String cut(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
