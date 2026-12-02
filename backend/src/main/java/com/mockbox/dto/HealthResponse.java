package com.mockbox.dto;

public record HealthResponse(String status, String version, boolean authRequired) {
}
