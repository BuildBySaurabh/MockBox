import type { ChaosRule, ChaosStatus, FaultType, RuleInput, RuleState } from "@/types/chaos";

export const FAULT_LABELS: Record<FaultType, string> = {
  LATENCY: "Delay",
  ERROR: "HTTP error",
  RATE_LIMIT: "Rate limit",
  TIMEOUT: "Timeout",
  CONNECTION_RESET: "Connection reset",
};

export const FAULT_HELP: Record<FaultType, string> = {
  LATENCY: "The normal response is sent, only later. The status and body are unchanged.",
  ERROR: "MockBox returns an HTTP error you choose instead of the normal response. It carries an X-MockBox-Chaos header, so it can be told apart from a real failure.",
  RATE_LIMIT: "Requests are served normally up to the limit. Further requests in the same window get HTTP 429.",
  TIMEOUT: "MockBox holds the request, then answers with a timeout status or closes the connection.",
  CONNECTION_RESET: "The TCP connection is closed with no HTTP response. This is not an HTTP error.",
};

export const TIMEOUT_HELP = {
  RESPOND_408: "Waits, then returns 408 Request Timeout. This imitates the server giving up while waiting for the request.",
  RESPOND_504: "Waits, then returns 504 Gateway Timeout. This imitates a proxy whose upstream service was too slow.",
  CLOSE_CONNECTION: "Waits, then closes the connection without a response. The client sees a dropped connection.",
} as const;

export const ERROR_STATUSES = [400, 401, 403, 404, 408, 500, 502, 503, 504];

export const STATE_LABELS: Record<RuleState, string> = {
  INACTIVE: "Off",
  ACTIVE: "Active",
  EXPIRED: "Expired",
  ARMED: "On, waiting for global switch",
};

export const STATE_TONES: Record<RuleState, string> = {
  INACTIVE: "text-muted",
  ACTIVE: "text-bad",
  EXPIRED: "text-muted",
  ARMED: "text-warn",
};

export const formatMs = (ms: number) => (ms >= 1000 && ms % 100 === 0 ? `${ms / 1000} s` : `${ms} ms`);

export function effect(c: RuleInput): string {
  switch (c.faultType) {
    case "LATENCY":
      return c.latencyMinMs === c.latencyMaxMs
        ? `Delay ${formatMs(c.latencyMaxMs)}`
        : `Delay ${formatMs(c.latencyMinMs)} to ${formatMs(c.latencyMaxMs)}`;
    case "ERROR": return `Return HTTP ${c.statusCode}`;
    case "RATE_LIMIT": return `429 after ${c.rateLimit} per ${c.windowSeconds} s${c.perClient ? " per client" : ""}`;
    case "TIMEOUT":
      return `${formatMs(c.timeoutMs)}, then ${c.timeoutBehavior === "CLOSE_CONNECTION" ? "close" : c.timeoutBehavior === "RESPOND_408" ? "408" : "504"}`;
    case "CONNECTION_RESET": return "Close the connection";
  }
}

export function scope(rule: ChaosRule, webhookName?: string): string {
  const c = rule.config;
  const methods = c.methods.length ? c.methods.join(", ") : "Any method";
  const target = c.targetType === "WEBHOOK"
    ? `webhook ${webhookName ?? c.webhookEndpointId}`
    : c.pathPattern ? `/mock${c.pathPattern}` : "every mock endpoint";
  const header = c.headerName ? ` with header ${c.headerName}${c.headerValue ? `: ${c.headerValue}` : ""}` : "";
  return `${methods} on ${target}${header}`;
}

/** Form values are strings so that partly typed numbers are not rewritten. */
export interface RuleForm {
  name: string;
  description: string;
  targetType: "MOCK" | "WEBHOOK";
  webhookEndpointId: string;
  methods: string[];
  pathPattern: string;
  headerName: string;
  headerValue: string;
  probability: string;
  priority: string;
  faultType: FaultType;
  latencyUnit: "ms" | "s";
  latencyMode: "fixed" | "random";
  latencyMin: string;
  latencyMax: string;
  statusCode: string;
  responseBody: string;
  responseHeaders: string;
  rateLimit: string;
  windowValue: string;
  windowUnit: "1" | "60" | "3600";
  perClient: boolean;
  retryAfterHeader: boolean;
  timeoutSeconds: string;
  timeoutBehavior: NonNullable<RuleInput["timeoutBehavior"]>;
  durationMinutes: string;
}

export function toForm(c?: RuleInput): RuleForm {
  const max = c?.latencyMaxMs || 1000;
  const min = c ? c.latencyMinMs : 1000;
  const unit = max % 1000 === 0 && min % 1000 === 0 ? "s" : "ms";
  const scale = unit === "s" ? 1000 : 1;
  const window = c?.windowSeconds || 60;
  const windowUnit = window % 3600 === 0 ? "3600" : window % 60 === 0 ? "60" : "1";
  return {
    name: c?.name ?? "",
    description: c?.description ?? "",
    targetType: c?.targetType ?? "MOCK",
    webhookEndpointId: c?.webhookEndpointId ? String(c.webhookEndpointId) : "",
    methods: c?.methods ?? [],
    pathPattern: c?.pathPattern ?? "",
    headerName: c?.headerName ?? "",
    headerValue: c?.headerValue ?? "",
    probability: String(c?.probability ?? 100),
    priority: String(c?.priority ?? 100),
    faultType: c?.faultType ?? "LATENCY",
    latencyUnit: unit,
    latencyMode: min === max ? "fixed" : "random",
    latencyMin: String(min / scale),
    latencyMax: String(max / scale),
    statusCode: String(c?.statusCode || 500),
    responseBody: c?.responseBody ?? "",
    responseHeaders: Object.entries(c?.responseHeaders ?? {}).map(([k, v]) => `${k}: ${v}`).join("\n"),
    rateLimit: String(c?.rateLimit || 10),
    windowValue: String(window / Number(windowUnit)),
    windowUnit,
    perClient: c?.perClient ?? true,
    retryAfterHeader: c?.retryAfterHeader ?? true,
    timeoutSeconds: String((c?.timeoutMs || 5000) / 1000),
    timeoutBehavior: c?.timeoutBehavior ?? "RESPOND_504",
    durationMinutes: String(c?.durationMinutes ?? 15),
  };
}

export type RuleErrors = Partial<Record<keyof RuleInput, string>>;

/** Converts and checks the form. The server repeats every check. */
export function fromForm(f: RuleForm, limits?: ChaosStatus): { input?: RuleInput; errors: RuleErrors } {
  const errors: RuleErrors = {};
  const whole = (text: string, low: number, high: number, field: keyof RuleInput) => {
    const n = Number(text);
    if (!text.trim() || !Number.isInteger(n) || n < low || n > high) errors[field] = `Enter a whole number from ${low} to ${high}.`;
    return n;
  };
  if (!f.name.trim()) errors.name = "Enter a name.";
  if (f.targetType === "WEBHOOK" && !f.webhookEndpointId) errors.webhookEndpointId = "Choose a webhook.";
  const pattern = f.pathPattern.trim();
  if (f.targetType === "MOCK" && pattern && (!pattern.startsWith("/") || pattern.includes("?"))) {
    errors.pathPattern = "Start with / and leave out the query string.";
  }
  const probability = whole(f.probability, 0, 100, "probability");
  const priority = whole(f.priority, 0, 1000, "priority");
  const durationMinutes = whole(f.durationMinutes, 1, limits?.maxDurationMinutes ?? 1440, "durationMinutes");

  let latencyMinMs = 0, latencyMaxMs = 0, rateLimit = 0, windowSeconds = 0, timeoutMs = 0;
  if (f.faultType === "LATENCY") {
    const scale = f.latencyUnit === "s" ? 1000 : 1;
    latencyMaxMs = Math.round(Number(f.latencyMax) * scale);
    latencyMinMs = f.latencyMode === "fixed" ? latencyMaxMs : Math.round(Number(f.latencyMin) * scale);
    const ceiling = limits?.maxLatencyMs ?? 30_000;
    if (!(latencyMaxMs >= 1 && latencyMaxMs <= ceiling && latencyMinMs >= 0 && latencyMinMs <= latencyMaxMs)) {
      errors.latencyMaxMs = `The delay must be above 0, at most ${formatMs(ceiling)}, with the minimum not above the maximum.`;
    }
  }
  if (f.faultType === "RATE_LIMIT") {
    rateLimit = whole(f.rateLimit, 1, 100_000, "rateLimit");
    windowSeconds = Number(f.windowValue) * Number(f.windowUnit);
    if (!Number.isInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 86_400) {
      errors.windowSeconds = "The window must be from 1 second to 24 hours.";
    }
  }
  if (f.faultType === "TIMEOUT") {
    timeoutMs = Math.round(Number(f.timeoutSeconds) * 1000);
    const ceiling = limits?.maxTimeoutMs ?? 60_000;
    if (!(timeoutMs >= 1 && timeoutMs <= ceiling)) errors.timeoutMs = `Wait more than 0 and at most ${formatMs(ceiling)}.`;
  }
  const responseHeaders: Record<string, string> = {};
  for (const line of f.responseHeaders.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const colon = line.indexOf(":");
    if (colon < 1) { errors.responseHeaders = `Write each header as "Name: value". Check "${line}".`; break; }
    responseHeaders[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  if (Object.keys(errors).length) return { errors };
  const usesResponse = f.faultType === "ERROR" || f.faultType === "RATE_LIMIT";
  return {
    errors,
    input: {
      name: f.name.trim(),
      description: f.description.trim() || null,
      targetType: f.targetType,
      webhookEndpointId: f.targetType === "WEBHOOK" ? Number(f.webhookEndpointId) : null,
      methods: f.methods,
      pathPattern: f.targetType === "MOCK" ? pattern : "",
      headerName: f.headerName.trim() || null,
      headerValue: f.headerName.trim() ? f.headerValue.trim() || null : null,
      probability, priority, faultType: f.faultType, latencyMinMs, latencyMaxMs,
      statusCode: f.faultType === "ERROR" ? Number(f.statusCode) : 0,
      responseBody: usesResponse && f.responseBody.trim() ? f.responseBody : null,
      responseHeaders: usesResponse ? responseHeaders : {},
      rateLimit, windowSeconds, perClient: f.perClient, retryAfterHeader: f.retryAfterHeader,
      timeoutMs, timeoutBehavior: f.timeoutBehavior, durationMinutes,
    },
  };
}
