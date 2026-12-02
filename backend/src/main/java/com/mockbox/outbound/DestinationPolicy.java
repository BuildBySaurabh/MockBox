package com.mockbox.outbound;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Decides where MockBox may send requests (SSRF protection). Public addresses are allowed.
 * Internal ones require an exact host:port entry configured by the server operator. Link-local
 * addresses (including cloud metadata services) and MockBox itself are always refused.
 */
public final class DestinationPolicy {

    /** A checked destination. Connect to {@code address}; never resolve the host name again. */
    public record Target(URI uri, String host, int port, InetAddress address, boolean secure) {}

    public static final class BlockedException extends Exception {
        public BlockedException(String message) {
            super(message);
        }
    }

    @FunctionalInterface
    public interface Resolver {
        InetAddress[] resolve(String host) throws UnknownHostException;
    }

    private final Set<String> allowedInternal;
    private final int ownPort;
    private final Resolver resolver;

    public DestinationPolicy(Collection<String> allowedInternal, int ownPort) {
        this(allowedInternal, ownPort, InetAddress::getAllByName);
    }

    public DestinationPolicy(Collection<String> allowedInternal, int ownPort, Resolver resolver) {
        this.allowedInternal = allowedInternal.stream()
                .map(entry -> entry.trim().toLowerCase(Locale.ROOT))
                .filter(entry -> !entry.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
        this.ownPort = ownPort;
        this.resolver = resolver;
    }

    public Target check(String url) throws BlockedException {
        URI uri;
        try {
            uri = new URI(url == null ? "" : url.trim());
        } catch (URISyntaxException ex) {
            throw new BlockedException("The destination is not a valid URL.");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) {
            throw new BlockedException("Only http and https destinations are allowed.");
        }
        if (uri.getRawUserInfo() != null) {
            throw new BlockedException("Put credentials in a header, not in the URL.");
        }
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new BlockedException("The destination needs a valid host name.");
        }
        boolean secure = scheme.equals("https");
        int port = uri.getPort() == -1 ? (secure ? 443 : 80) : uri.getPort();
        if (port < 1 || port > 65535) {
            throw new BlockedException("The destination port is out of range.");
        }

        InetAddress[] addresses;
        try {
            addresses = resolver.resolve(host);
        } catch (UnknownHostException ex) {
            throw new BlockedException("The destination host could not be resolved.");
        }
        if (addresses.length == 0) {
            throw new BlockedException("The destination host could not be resolved.");
        }

        boolean listed = allowedInternal.contains(host.toLowerCase(Locale.ROOT) + ":" + port);
        // Every address must pass, so a name cannot mix a public and an internal record.
        for (InetAddress address : addresses) {
            if (address.isLinkLocalAddress() || address.isMulticastAddress() || address.isAnyLocalAddress()) {
                throw new BlockedException("Link-local, multicast and unspecified addresses are always blocked.");
            }
            if (port == ownPort && isThisMachine(address)) {
                throw new BlockedException("Requests to MockBox's own server are blocked.");
            }
            if (!isPublic(address) && !listed) {
                throw new BlockedException("Internal addresses are blocked. To allow this one, add "
                        + host + ":" + port + " to MOCKBOX_REPLAY_ALLOWED_TARGETS and restart.");
            }
        }
        return new Target(uri, host, port, addresses[0], secure);
    }

    private static boolean isThisMachine(InetAddress address) {
        if (address.isLoopbackAddress()) {
            return true;
        }
        try {
            return NetworkInterface.getByInetAddress(address) != null;
        } catch (SocketException ex) {
            return true; // fail closed
        }
    }

    static boolean isPublic(InetAddress address) {
        if (address.isLoopbackAddress() || address.isSiteLocalAddress() || address.isLinkLocalAddress()
                || address.isAnyLocalAddress() || address.isMulticastAddress()) {
            return false;
        }
        byte[] raw = address.getAddress();
        int[] b = new int[raw.length];
        for (int i = 0; i < raw.length; i++) {
            b[i] = raw[i] & 0xff;
        }
        if (address instanceof Inet4Address) {
            return !(b[0] == 0 || b[0] >= 240
                    || (b[0] == 100 && b[1] >= 64 && b[1] <= 127) // carrier-grade NAT
                    || (b[0] == 192 && b[1] == 0 && (b[2] == 0 || b[2] == 2))
                    || (b[0] == 192 && b[1] == 88 && b[2] == 99)
                    || (b[0] == 198 && (b[1] == 18 || b[1] == 19))
                    || (b[0] == 198 && b[1] == 51 && b[2] == 100)
                    || (b[0] == 203 && b[1] == 0 && b[2] == 113));
        }
        // IPv6: only global unicast (2000::/3), minus ranges that tunnel to IPv4 or are reserved.
        if ((b[0] & 0xe0) != 0x20) {
            return false;
        }
        boolean sixToFour = b[0] == 0x20 && b[1] == 0x02;
        boolean ietfOrDocumentation = b[0] == 0x20 && b[1] == 0x01
                && (b[2] < 0x02 || (b[2] == 0x0d && b[3] == 0xb8));
        return !sixToFour && !ietfOrDocumentation;
    }

    public static List<String> parseList(String commaSeparated) {
        return Arrays.stream(commaSeparated.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
