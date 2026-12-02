package com.mockbox.service;

import com.mockbox.dto.PageResponse;
import com.mockbox.dto.RequestDetail;
import com.mockbox.dto.RequestSummary;
import com.mockbox.entity.RequestHistory;
import com.mockbox.exception.ApiException;
import com.mockbox.mapper.RequestMapper;
import com.mockbox.repository.RequestHistoryRepository;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class RequestHistoryService {

    public static final int MAX_PAGE_SIZE = 100;

    public record Filter(String method, Integer status, String path, Long endpointId, Instant from, Instant to) {}

    private final RequestHistoryRepository repository;
    private final RequestMapper mapper;

    public RequestHistoryService(RequestHistoryRepository repository, RequestMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    public PageResponse<RequestSummary> search(Filter filter, int page, int size) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                    "page must be 0 or more and size between 1 and " + MAX_PAGE_SIZE + ".");
        }
        var pageable = PageRequest.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<RequestHistory> result = repository.findAll(toSpecification(filter), pageable);
        return new PageResponse<>(result.getContent().stream().map(mapper::toSummary).toList(),
                page, size, result.getTotalElements(), result.getTotalPages());
    }

    public RequestDetail findById(Long id) {
        return repository.findById(id).map(mapper::toDetail)
                .orElseThrow(() -> ApiException.notFound("Request", id));
    }

    @Transactional
    public void clear() {
        repository.deleteAllHistory();
    }

    private static Specification<RequestHistory> toSpecification(Filter filter) {
        return (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (filter.method() != null && !filter.method().isBlank()) {
                predicates.add(builder.equal(root.get("method"), filter.method().toUpperCase(Locale.ROOT)));
            }
            if (filter.status() != null) {
                predicates.add(builder.equal(root.get("responseStatus"), filter.status()));
            }
            if (filter.path() != null && !filter.path().isBlank()) {
                String escaped = filter.path().toLowerCase(Locale.ROOT)
                        .replace("!", "!!").replace("%", "!%").replace("_", "!_");
                predicates.add(builder.like(builder.lower(root.get("path")), "%" + escaped + "%", '!'));
            }
            if (filter.endpointId() != null) {
                predicates.add(builder.equal(root.get("endpoint").get("id"), filter.endpointId()));
            }
            if (filter.from() != null) {
                predicates.add(builder.greaterThanOrEqualTo(root.get("createdAt"), filter.from()));
            }
            if (filter.to() != null) {
                predicates.add(builder.lessThan(root.get("createdAt"), filter.to()));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
