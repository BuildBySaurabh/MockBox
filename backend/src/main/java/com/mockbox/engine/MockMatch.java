package com.mockbox.engine;

import java.util.Map;

/** Detached view of the endpoint that matched a request. */
record MockMatch(Long endpointId, boolean enabled, int status, Map<String, String> headers, String body) {
}
