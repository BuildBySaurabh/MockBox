import { ApiError, getToken, query, request } from "@/services/api";
import type { Page } from "@/types/api";
import type {
  CurlExport, EventDetail, EventSummary, ReplayDetail, ReplayInput, ReplaySummary,
  WebhookEndpoint, WebhookInput, WebhookStats,
} from "@/types/webhooks";

const base = "/api/webhooks";
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const webhookApi = {
  stats: (since: string) => request<WebhookStats>(`${base}/stats${query({ since })}`),
  endpoints: () => request<WebhookEndpoint[]>(`${base}/endpoints`),
  endpoint: (id: number) => request<WebhookEndpoint>(`${base}/endpoints/${id}`),
  create: (input: WebhookInput) => request<WebhookEndpoint>(`${base}/endpoints`, json("POST", input)),
  update: (id: number, input: WebhookInput) =>
    request<WebhookEndpoint>(`${base}/endpoints/${id}`, json("PUT", input)),
  toggle: (id: number) => request<WebhookEndpoint>(`${base}/endpoints/${id}/toggle`, { method: "PATCH" }),
  remove: (id: number) => request<void>(`${base}/endpoints/${id}`, { method: "DELETE" }),
  events: (filters: object) => request<Page<EventSummary>>(`${base}/events${query(filters)}`),
  event: (id: number) => request<EventDetail>(`${base}/events/${id}`),
  removeEvent: (id: number) => request<void>(`${base}/events/${id}`, { method: "DELETE" }),
  clearEvents: (endpointId?: string) =>
    request<void>(`${base}/events${query({ endpointId })}`, { method: "DELETE" }),
  curl: (id: number, url: string) => request<CurlExport>(`${base}/events/${id}/curl${query({ url })}`),
  replay: (id: number, input: ReplayInput) =>
    request<ReplayDetail>(`${base}/events/${id}/replay`, json("POST", input)),
  replays: (filters: object) => request<Page<ReplaySummary>>(`${base}/replays${query(filters)}`),
  replayDetail: (id: number) => request<ReplayDetail>(`${base}/replays/${id}`),
  /** Fetched rather than linked, so the access token header is sent. */
  async eventBody(id: number): Promise<Blob> {
    const token = getToken();
    const response = await fetch(`${base}/events/${id}/body`, {
      headers: token ? { "X-MockBox-Token": token } : {},
    });
    if (!response.ok) throw new ApiError("The body could not be downloaded.", response.status, "HTTP_ERROR");
    return response.blob();
  },
};
