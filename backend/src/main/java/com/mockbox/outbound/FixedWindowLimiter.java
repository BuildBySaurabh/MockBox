package com.mockbox.outbound;

import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/** In-memory per-key request limit. Counts reset on restart and are per server instance. */
public final class FixedWindowLimiter {

    private record Window(long start, int count) {}

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();
    private final int limit;
    private final long windowMillis;
    private final LongSupplier clock;

    public FixedWindowLimiter(int limit, long windowMillis, LongSupplier clock) {
        this.limit = limit;
        this.windowMillis = windowMillis;
        this.clock = clock;
    }

    public boolean tryAcquire(String key) {
        long now = clock.getAsLong();
        Window updated = windows.compute(key, (k, w) -> w == null || now - w.start() >= windowMillis
                ? new Window(now, 1)
                : new Window(w.start(), Math.min(w.count(), limit) + 1));
        return updated.count() <= limit;
    }

    public void forget(String key) {
        windows.remove(key);
    }
}
