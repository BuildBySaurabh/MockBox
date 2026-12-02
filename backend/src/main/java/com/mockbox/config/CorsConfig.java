package com.mockbox.config;

import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsWebFilter;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;

@Configuration
public class CorsConfig {

    /** Runs before the management access filter so that preflight requests are answered. */
    @Bean
    @Order(Ordered.HIGHEST_PRECEDENCE)
    public CorsWebFilter corsWebFilter(MockBoxProperties properties) {
        CorsConfiguration management = new CorsConfiguration();
        management.setAllowedOrigins(properties.allowedOrigins());
        management.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        management.setAllowedHeaders(List.of("Content-Type", ManagementAccessFilter.TOKEN_HEADER));

        // Mock routes are public test fixtures: any origin, never with credentials.
        CorsConfiguration mocks = new CorsConfiguration();
        mocks.addAllowedOrigin(CorsConfiguration.ALL);
        mocks.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        mocks.addAllowedHeader(CorsConfiguration.ALL);
        mocks.addExposedHeader(CorsConfiguration.ALL);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        // The first matching pattern wins, so the public inbox must come before /api/**.
        source.registerCorsConfiguration("/api/webhooks/inbox/{publicId}", mocks);
        source.registerCorsConfiguration("/api/**", management);
        source.registerCorsConfiguration("/mock/**", mocks);
        return new CorsWebFilter(source);
    }
}
