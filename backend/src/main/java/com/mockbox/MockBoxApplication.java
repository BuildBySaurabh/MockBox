package com.mockbox;

import com.mockbox.config.ChaosProperties;
import com.mockbox.config.MockBoxProperties;
import com.mockbox.config.WebhookProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableConfigurationProperties({MockBoxProperties.class, WebhookProperties.class, ChaosProperties.class})
@EnableScheduling
public class MockBoxApplication {

    public static void main(String[] args) {
        SpringApplication.run(MockBoxApplication.class, args);
    }
}
