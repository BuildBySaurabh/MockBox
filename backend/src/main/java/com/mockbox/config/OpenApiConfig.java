package com.mockbox.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI mockBoxOpenApi(MockBoxProperties properties) {
        OpenAPI api = new OpenAPI()
                .info(new Info()
                        .title("MockBox Management API")
                        .version(properties.version())
                        .description("Manage mock endpoints and inspect captured requests. "
                                + "Mock traffic itself is served under /mock/**."))
                .components(new Components().addSecuritySchemes("adminToken", new SecurityScheme()
                        .type(SecurityScheme.Type.APIKEY)
                        .in(SecurityScheme.In.HEADER)
                        .name(ManagementAccessFilter.TOKEN_HEADER)));
        if (properties.authRequired()) {
            api.addSecurityItem(new SecurityRequirement().addList("adminToken"));
        }
        return api;
    }
}
