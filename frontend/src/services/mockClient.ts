export interface MockResult {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: string;
  durationMs: number;
}

export interface MockCall {
  method: string;
  path: string;
  query: string;
  headers: Record<string, string>;
  body: string;
}

/** Sends a real HTTP request to the mock engine through the same-origin proxy. */
export async function sendMockRequest(call: MockCall): Promise<MockResult> {
  const queryString = call.query.replace(/^\?/, "");
  const url = `/mock${call.path}${queryString ? `?${queryString}` : ""}`;
  const hasBody = call.method !== "GET" && call.body !== "";
  const headers = new Headers(call.headers);
  if (hasBody && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const started = performance.now();
  const response = await fetch(url, {
    method: call.method,
    headers,
    body: hasBody ? call.body : undefined,
    cache: "no-store",
    credentials: "omit",
    redirect: "manual",
  });
  // A mocked 3xx is hidden by the browser: it must not be followed, and cannot be read.
  if (response.type === "opaqueredirect") {
    throw new Error("The mock returned a redirect, which browsers do not expose. Use the cURL command to inspect it.");
  }
  const body = await response.text();
  return {
    status: response.status,
    statusText: response.statusText,
    headers: [...response.headers.entries()],
    body,
    durationMs: Math.round(performance.now() - started),
  };
}
