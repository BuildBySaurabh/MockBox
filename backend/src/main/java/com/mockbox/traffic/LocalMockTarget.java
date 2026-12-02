package com.mockbox.traffic;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.Locale;

import com.mockbox.outbound.DestinationPolicy;

/**
 * The one replay destination on this machine that needs no allowlist: MockBox's own public mock
 * routes. The server builds the address, and the path cannot leave /mock/.
 */
public final class LocalMockTarget {

    private LocalMockTarget() {
    }

    public static DestinationPolicy.Target of(int port, String mockPath, String rawQuery) {
        String lower = mockPath.toLowerCase(Locale.ROOT);
        if (!mockPath.startsWith("/") || mockPath.contains("..") || mockPath.contains("//")
                || lower.contains("%2e") || lower.contains("%2f") || lower.contains("%5c")
                || mockPath.contains("\\") || mockPath.contains("?") || mockPath.contains("#")
                || mockPath.contains(";")) {
            throw new IllegalArgumentException("This recorded path cannot be replayed against local mocks");
        }
        String url = "http://127.0.0.1:" + port + "/mock" + mockPath
                + (rawQuery == null || rawQuery.isEmpty() ? "" : "?" + rawQuery);
        try {
            URI uri = URI.create(url);
            if (!uri.normalize().getRawPath().startsWith("/mock/")) {
                throw new IllegalArgumentException("This recorded path cannot be replayed against local mocks");
            }
            return new DestinationPolicy.Target(uri, "127.0.0.1", port,
                    InetAddress.getByAddress(new byte[] {127, 0, 0, 1}), false);
        } catch (UnknownHostException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
