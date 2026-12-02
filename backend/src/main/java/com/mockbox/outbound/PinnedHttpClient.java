package com.mockbox.outbound;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * A deliberately small blocking HTTP/1.1 client that connects to the exact address approved by
 * {@link DestinationPolicy}. Standard clients resolve the host name again when connecting, which
 * allows DNS rebinding. No redirects, no connection reuse, bounded time and response size.
 */
public final class PinnedHttpClient {

    public record Header(String name, String value) {}

    public record Response(int status, Map<String, List<String>> headers, byte[] body, boolean truncated) {}

    private static final int MAX_LINE = 16_384;
    private static final int MAX_HEADER_LINES = 200;

    private final Duration timeout;
    private final int maxResponseBytes;

    public PinnedHttpClient(Duration timeout, int maxResponseBytes) {
        this.timeout = timeout;
        this.maxResponseBytes = maxResponseBytes;
    }

    /** Headers must already be validated by {@link ForwardHeaderRules}. */
    public Response send(DestinationPolicy.Target target, String method, List<Header> headers, byte[] body)
            throws IOException {
        long deadline = System.nanoTime() + timeout.toNanos();
        try (Socket plain = new Socket()) {
            plain.connect(new InetSocketAddress(target.address(), target.port()), remainingMillis(deadline));
            plain.setSoTimeout(remainingMillis(deadline));
            Socket socket = target.secure() ? secure(plain, target) : plain;

            OutputStream out = socket.getOutputStream();
            out.write(head(target, method, headers, body).getBytes(StandardCharsets.ISO_8859_1));
            if (body != null) {
                out.write(body);
            }
            out.flush();

            InputStream in = new BufferedInputStream(socket.getInputStream());
            int status;
            Map<String, List<String>> responseHeaders;
            do { // skip informational 1xx responses
                status = parseStatus(readLine(in, plain, deadline));
                responseHeaders = readHeaders(in, plain, deadline);
            } while (status < 200);

            Limited sink = new Limited(maxResponseBytes);
            if (!method.equals("HEAD") && status != 204 && status != 304) {
                readBody(in, plain, deadline, responseHeaders, sink);
            }
            return new Response(status, responseHeaders, sink.bytes.toByteArray(), sink.truncated);
        }
    }

    private static Socket secure(Socket plain, DestinationPolicy.Target target) throws IOException {
        String host = target.host().replace("[", "").replace("]", "");
        SSLSocket socket = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault())
                .createSocket(plain, host, target.port(), true);
        SSLParameters parameters = socket.getSSLParameters();
        // Verify the certificate against the host name even though we connected by address.
        parameters.setEndpointIdentificationAlgorithm("HTTPS");
        socket.setSSLParameters(parameters);
        socket.startHandshake();
        return socket;
    }

    private static String head(DestinationPolicy.Target target, String method, List<Header> headers, byte[] body) {
        String path = target.uri().getRawPath() == null || target.uri().getRawPath().isEmpty()
                ? "/" : target.uri().getRawPath();
        if (target.uri().getRawQuery() != null) {
            path += "?" + target.uri().getRawQuery();
        }
        // URI.toASCIIString-style safety: anything outside printable ASCII is refused.
        if (!path.chars().allMatch(c -> c > 0x20 && c < 0x7f)) {
            throw new IllegalArgumentException("Percent-encode spaces and non-ASCII characters in the URL.");
        }
        boolean defaultPort = target.port() == (target.secure() ? 443 : 80);
        StringBuilder head = new StringBuilder()
                .append(method).append(' ').append(path).append(" HTTP/1.1\r\n")
                .append("Host: ").append(target.host()).append(defaultPort ? "" : ":" + target.port()).append("\r\n");
        headers.forEach(h -> head.append(h.name()).append(": ").append(h.value()).append("\r\n"));
        if (body != null && (body.length > 0 || !method.equals("GET"))) {
            head.append("Content-Length: ").append(body.length).append("\r\n");
        }
        return head.append("Accept-Encoding: identity\r\nConnection: close\r\n\r\n").toString();
    }

    private static int parseStatus(String line) throws IOException {
        String[] parts = line.split(" ", 3);
        if (parts.length < 2 || !parts[0].startsWith("HTTP/1.") || !parts[1].matches("[1-5]\\d\\d")) {
            throw new IOException("The destination did not send a valid HTTP response.");
        }
        return Integer.parseInt(parts[1]);
    }

    private Map<String, List<String>> readHeaders(InputStream in, Socket socket, long deadline) throws IOException {
        Map<String, List<String>> headers = new LinkedHashMap<>();
        for (int count = 0; count <= MAX_HEADER_LINES; count++) {
            String line = readLine(in, socket, deadline);
            if (line.isEmpty()) {
                return headers;
            }
            int colon = line.indexOf(':');
            if (colon > 0) {
                headers.computeIfAbsent(line.substring(0, colon).toLowerCase(Locale.ROOT), k -> new ArrayList<>())
                        .add(line.substring(colon + 1).trim());
            }
        }
        throw new IOException("The destination sent too many headers.");
    }

    private void readBody(InputStream in, Socket socket, long deadline,
            Map<String, List<String>> headers, Limited sink) throws IOException {
        boolean chunked = headers.getOrDefault("transfer-encoding", List.of()).stream()
                .anyMatch(v -> v.toLowerCase(Locale.ROOT).contains("chunked"));
        if (chunked) {
            while (!sink.truncated) {
                long size = parseNumber(readLine(in, socket, deadline).split(";", 2)[0].trim(), 16);
                if (size == 0) {
                    return;
                }
                if (!copy(in, socket, deadline, size, sink) && !sink.truncated) {
                    throw new IOException("The response ended early.");
                }
                if (!sink.truncated) {
                    readLine(in, socket, deadline);
                }
            }
        } else if (headers.containsKey("content-length")) {
            long length = parseNumber(headers.get("content-length").get(0), 10);
            if (!copy(in, socket, deadline, length, sink) && !sink.truncated) {
                throw new IOException("The response ended early.");
            }
        } else {
            copy(in, socket, deadline, Long.MAX_VALUE, sink);
        }
    }

    private static long parseNumber(String text, int radix) throws IOException {
        try {
            long value = Long.parseLong(text, radix);
            if (value >= 0) {
                return value;
            }
        } catch (NumberFormatException ignored) {
            // reported below
        }
        throw new IOException("The destination sent an invalid length.");
    }

    /** Returns false if the stream ended, or the cap was hit, before {@code length} bytes. */
    private static boolean copy(InputStream in, Socket socket, long deadline, long length, Limited sink)
            throws IOException {
        byte[] buffer = new byte[8192];
        long left = length;
        while (left > 0) {
            socket.setSoTimeout(remainingMillis(deadline));
            int read = in.read(buffer, 0, (int) Math.min(buffer.length, left));
            if (read < 0) {
                return false;
            }
            left -= read;
            if (!sink.add(buffer, read)) {
                return false;
            }
        }
        return true;
    }

    private static String readLine(InputStream in, Socket socket, long deadline) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        while (line.size() <= MAX_LINE) {
            // Re-armed per read so that a trickling server cannot outlast the overall deadline.
            socket.setSoTimeout(remainingMillis(deadline));
            int next = in.read();
            if (next < 0) {
                throw new IOException("The destination closed the connection early.");
            }
            if (next == '\n') {
                String text = line.toString(StandardCharsets.ISO_8859_1);
                return text.endsWith("\r") ? text.substring(0, text.length() - 1) : text;
            }
            line.write(next);
        }
        throw new IOException("The destination sent an oversized header line.");
    }

    private static int remainingMillis(long deadline) throws SocketTimeoutException {
        long millis = (deadline - System.nanoTime()) / 1_000_000;
        if (millis <= 0) {
            throw new SocketTimeoutException("Timed out");
        }
        return (int) Math.min(millis, Integer.MAX_VALUE);
    }

    private static final class Limited {
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private final int max;
        private boolean truncated;

        private Limited(int max) {
            this.max = max;
        }

        private boolean add(byte[] data, int length) {
            int accepted = Math.min(length, max - bytes.size());
            bytes.write(data, 0, accepted);
            truncated |= accepted < length;
            return !truncated;
        }
    }
}
