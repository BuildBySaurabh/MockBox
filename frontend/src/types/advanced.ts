export interface Variable { key: string; value: string | null; secret: boolean; hasValue: boolean }
export interface HeaderPair { name: string; value: string }
export interface EnvAuth {
  type: "NONE" | "BEARER" | "BASIC" | "API_KEY";
  username: string | null;
  secret: string | null;
  headerName: string | null;
}
export interface EnvironmentInput {
  name: string;
  type: string;
  baseUrl: string;
  variables: Variable[];
  defaultHeaders: HeaderPair[];
  auth: EnvAuth;
}
export interface Environment extends EnvironmentInput { id: number; active: boolean; updatedAt: string }
export interface EnvironmentListing { environments: Environment[]; activeId: number | null; secretsAvailable: boolean }
export const ENVIRONMENT_TYPES = ["LOCAL", "DEVELOPMENT", "TESTING", "STAGING", "PRODUCTION", "CUSTOM"] as const;

export interface RecordingSession {
  id: number;
  name: string;
  status: "RECORDING" | "PAUSED" | "STOPPED";
  maskBodyFields: boolean;
  includeBodies: boolean;
  environmentName: string | null;
  entryCount: number;
  droppedCount: number;
  createdAt: string;
  stoppedAt: string | null;
}
export interface EntrySummary {
  id: number;
  sessionId: number;
  method: string;
  path: string;
  endpointName: string | null;
  responseStatus: number;
  durationMs: number;
  recordedAt: string;
}
export interface RecordedEntry {
  summary: EntrySummary;
  queryParameters: Record<string, string[]>;
  requestHeaders: Record<string, string[]>;
  requestBody: string | null;
  responseHeaders: Record<string, string>;
  responseBody: string | null;
}
export type ReplayTarget = "LOCAL_MOCKS" | "ENVIRONMENT" | "URL";
export interface TrafficReplayInput {
  target: ReplayTarget;
  environmentId: number | null;
  baseUrl: string | null;
  headers: HeaderPair[] | null;
  body: string | null;
  runId: string;
  confirmed: boolean;
}
export interface TrafficReplaySummary {
  id: number;
  entryId: number;
  sessionId: number;
  runId: string;
  targetLabel: string;
  url: string;
  originalStatus: number;
  replayStatus: number | null;
  errorMessage: string | null;
  originalDurationMs: number;
  durationMs: number;
  createdAt: string;
}
export type DiffKind = "SAME" | "CHANGED" | "ADDED" | "REMOVED";
export interface Side { status: number | null; headers: Record<string, string[]>; body: string; durationMs: number }
export interface Comparison {
  summary: TrafficReplaySummary;
  sentHeaders: Record<string, string[]>;
  sentBody: string | null;
  original: Side;
  replay: Side;
  statusMatches: boolean;
  headers: { name: string; original: string | null; replay: string | null; kind: DiffKind }[];
  body: { same: boolean; tooLarge: boolean; lines: { kind: DiffKind; text: string }[] };
  responseTruncated: boolean;
  notes: string | null;
}

export interface ApiSummary {
  id: number;
  title: string;
  apiVersion: string;
  specVersion: string;
  operationCount: number;
  source: string;
  createdAt: string;
}
export interface SchemaContent { contentType: string; schema: unknown; example: unknown }
export interface Operation {
  method: string;
  path: string;
  operationId: string | null;
  summary: string | null;
  description: string | null;
  tags: string[];
  parameters: { name: string; in: string; required: boolean; description: string | null; schema: unknown }[];
  requestBody: SchemaContent | null;
  responses: { status: string; description: string | null; content: SchemaContent | null }[];
  security: string[];
}
export interface ApiDocument {
  summary: ApiSummary;
  document: {
    openapiVersion: string;
    title: string;
    version: string;
    description: string | null;
    servers: { url: string; description: string | null }[];
    operations: Operation[];
    securitySchemes: { name: string; type: string; detail: string | null }[];
    warnings: string[];
  };
}
export interface MockResult {
  method: string;
  path: string;
  mockPath: string | null;
  result: "CREATED" | "SKIPPED";
  reason: string | null;
  endpointId: number | null;
}

export interface SystemStatus {
  version: string;
  tokenRequired: boolean;
  secretsAvailable: boolean;
  replayAllowedTargets: string[];
  maxRecordedEntries: number;
}
