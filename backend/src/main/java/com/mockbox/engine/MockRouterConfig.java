package com.mockbox.engine;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.reactive.function.server.RequestPredicates;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerResponse;

/**
 * One catch-all route for every method under /mock. Management APIs live under /api, so a mock
 * path such as /api/endpoints is served at /mock/api/endpoints and can never shadow them.
 */
@Configuration
public class MockRouterConfig {

    @Bean
    public RouterFunction<ServerResponse> mockRoutes(MockRequestHandler handler) {
        return RouterFunctions.route(RequestPredicates.path("/mock/**"), handler::handle);
    }
}
