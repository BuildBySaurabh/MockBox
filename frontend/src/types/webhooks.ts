import type { HttpMethod } from "@/types/api";

export type WebhookStatus = "ACTIVE" | "DISABLED" | "EXPIRED";

export interface WebhookEndpoint {
  id: number;
  publicId: string;
  url: string;
  name: string;
  description: string | null;
  allowedMethods: HttpMethod[];
  enabled: boolean;
  status: WebhookStatus;
  expiresAt: string | null;
  hasSecret: boolean;
  retentionMaxEvents: number;
  retentionDays: number | null;
  eventCount: number;
  failedCount: number;
  createdAt: string;
  updatedAt: string;
  lastReceivedAt: string | null;
}

export interface WebhookInput {
  name: string;
  description: string | null;
  allowedMethods: HttpMethod[];
  enabled: boolean;
  expiresAt: string | null;
  /** null keeps the current secret, "" removes it. */
  secret: string | null;
  retentionMaxEvents: number;
  retentionDays: number | null;
}

export interface EventSummary {
  id: number;
  endpointId: number;
  endpointName: string;
  method: string;
  contentType: string | null;
  bodySize: number;
  outcome: string;
  responseStatus: number;
  durationMs: number;
  receivedAt: string;
}

export interface Payload {
  kind: "NONE" | "TEXT" | "BINARY";
  text: string | null;
  base64: string | null;
  size: number;
}

export interface EventDetail {
  summary: EventSummary;
  requestUrl: string;
  queryParameters: Record<string, string[]>;
  headers: Record<string, string[]>;
  sourceIp: string | null;
  body: Payload;
  rawRequest: string;
  responseBody: string;
}

export interface CurlExport {
  command: string;
  fileName: string;
  bodyFileName: string | null;
  hasRedactedValues: boolean;
}

export interface ReplayInput {
  url: string;
  headers: { name: string; value: string }[];
  useOriginalBody: boolean;
  body: string | null;
  confirmed: boolean;
}

export interface ReplaySummary {
  id: number;
  endpointId: number;
  endpointName: string;
  eventId: number | null;
  method: string;
  destinationUrl: string;
  responseStatus: number | null;
  errorMessage: string | null;
  durationMs: number;
  createdAt: string;
}

export interface ReplayDetail {
  summary: ReplaySummary;
  requestHeaders: Record<string, string[]>;
  requestBody: Payload;
  responseHeaders: Record<string, string[]>;
  responseBody: Payload;
  responseTruncated: boolean;
}

export interface WebhookStats {
  totalEndpoints: number;
  totalEvents: number;
  eventsToday: number;
  successful: number;
  failed: number;
  recentEvents: EventSummary[];
  activity: {
    endpointId: number; name: string; status: WebhookStatus;
    events: number; failed: number; lastReceivedAt: string | null;
  }[];
}
