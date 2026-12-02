package com.mockbox.config;

import java.net.InetAddress;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Fails fast instead of silently exposing an unauthenticated management API on a network. */
@Component
public class ManagementSecurityStartupCheck implements InitializingBean {

    private static final Logger log = LoggerFactory.getLogger(ManagementSecurityStartupCheck.class);

    private final MockBoxProperties properties;
    private final String bindAddress;

    public ManagementSecurityStartupCheck(
            MockBoxProperties properties, @Value("${server.address:}") String bindAddress) {
        this.properties = properties;
        this.bindAddress = bindAddress;
    }

    @Override
    public void afterPropertiesSet() throws Exception {
        boolean loopback = !bindAddress.isBlank() && InetAddress.getByName(bindAddress).isLoopbackAddress();
        if (loopback || properties.authRequired()) {
            return;
        }
        if (!properties.allowUnauthenticated()) {
            throw new IllegalStateException(
                    "Refusing to start: the server is not bound to loopback and no MOCKBOX_ADMIN_TOKEN is set. "
                            + "Set a token, or set MOCKBOX_ALLOW_UNAUTHENTICATED=true only if the port is "
                            + "reachable from this machine alone.");
        }
        log.warn("Management API is running WITHOUT a token on a non-loopback address. "
                + "Keep the published port limited to 127.0.0.1.");
    }
}
