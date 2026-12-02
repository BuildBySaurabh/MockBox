const AUTOMATIC = new Set([
  "host", "content-length", "connection", "transfer-encoding", "upgrade", "te", "trailer", "keep-alive",
  "expect", "accept-encoding", "x-webhook-secret", "forwarded",
]);

/** Splits captured headers into those worth re-sending and redacted ones the user must re-enter. */
export function replayHeaders(headers: Record<string, string[]>) {
  const include: { name: string; value: string }[] = [];
  const redacted: string[] = [];
  for (const [name, values] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (AUTOMATIC.has(lower) || lower.startsWith("proxy-") || lower.startsWith("x-forwarded-")) continue;
    if (values.includes("[REDACTED]")) redacted.push(name);
    else values.forEach((value) => include.push({ name, value }));
  }
  return { include, redacted };
}
