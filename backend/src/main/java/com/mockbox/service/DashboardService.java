package com.mockbox.service;

import com.mockbox.dto.DashboardStats;
import com.mockbox.repository.MockEndpointRepository;
import com.mockbox.repository.RequestHistoryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DashboardService {

    private final MockEndpointRepository endpoints;
    private final RequestHistoryRepository requests;

    public DashboardService(MockEndpointRepository endpoints, RequestHistoryRepository requests) {
        this.endpoints = endpoints;
        this.requests = requests;
    }

    /** One snapshot, so successful + failed always equals total. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public DashboardStats stats() {
        long total = requests.count();
        long successful = requests.countByResponseStatusLessThan(400);
        Double average = requests.averageResponseTimeMs();
        return new DashboardStats(endpoints.count(), endpoints.countByEnabledTrue(), total, successful,
                total - successful, average == null ? 0 : average);
    }
}
