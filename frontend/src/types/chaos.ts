export const FAULT_TYPES = ["LATENCY", "ERROR", "RATE_LIMIT", "TIMEOUT", "CONNECTION_RESET"] as const;
export type FaultType = (typeof FAULT_TYPES)[number];
export type TimeoutBehavior = "RESPOND_408" | "RESPOND_504" | "CLOSE_CONNECTION";
export type RuleState = "INACTIVE" | "ACTIVE" | "EXPIRED" | "ARMED";

export interface RuleInput {
  name: string;
  description: string | null;
  targetType: "MOCK" | "WEBHOOK";
  webhookEndpointId: number | null;
  methods: string[];
  pathPattern: string;
  headerName: string | null;
  headerValue: string | null;
  probability: number;
  priority: number;
  faultType: FaultType;
  latencyMinMs: number;
  latencyMaxMs: number;
  statusCode: number;
  responseBody: string | null;
  responseHeaders: Record<string, string>;
  rateLimit: number;
  windowSeconds: number;
  perClient: boolean;
  retryAfterHeader: boolean;
  timeoutMs: number;
  timeoutBehavior: TimeoutBehavior;
  durationMinutes: number;
}

export interface ChaosRule {
  id: number;
  config: RuleInput;
  state: RuleState;
  activeUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChaosStatus {
  masterEnabled: boolean;
  activeRules: number;
  maxLatencyMs: number;
  maxTimeoutMs: number;
  maxDurationMinutes: number;
}

export interface Execution {
  id: number;
  requestId: string;
  ruleId: number;
  ruleName: string;
  faultType: FaultType;
  targetType: string;
  method: string;
  path: string;
  originalBehavior: string;
  injectedBehavior: string;
  latencyMs: number;
  statusCode: number | null;
  result: string;
  createdAt: string;
}

export interface ChaosStats {
  totalRules: number;
  activeRules: number;
  requestsAffected: number;
  failures: number;
  averageLatencyMs: number;
  rateLimitEvents: number;
  byFault: Record<string, number>;
  byStatus: Record<string, number>;
  timeline: { start: string; total: number; failures: number; averageLatencyMs: number }[];
  recent: Execution[];
}

export interface EndpointRules {
  endpointId: number;
  name: string;
  method: string;
  path: string;
  rules: ChaosRule[];
  executions: number;
  lastExecutionAt: string | null;
}
