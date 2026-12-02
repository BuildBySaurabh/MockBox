package com.mockbox.dto;

/** "Successful" means a response status below 400; everything else is "failed". */
public record DashboardStats(
        long totalEndpoints,
        long activeEndpoints,
        long totalRequests,
        long successfulRequests,
        long failedRequests,
        double averageResponseTimeMs) {
}
