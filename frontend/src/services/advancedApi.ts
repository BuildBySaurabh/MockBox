import { ApiError, getToken, query, request } from "@/services/api";
import type { Page } from "@/types/api";
import type {
  ApiDocument, ApiSummary, Comparison, EntrySummary, Environment, EnvironmentInput, EnvironmentListing,
  MockResult, RecordedEntry, RecordingSession, SystemStatus, TrafficReplayInput, TrafficReplaySummary,
} from "@/types/advanced";

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
const env = "/api/environments";
const rec = "/api/recordings";
const spec = "/api/openapi/documents";

export const environmentApi = {
  list: () => request<EnvironmentListing>(env),
  get: (id: number) => request<Environment>(`${env}/${id}`),
  create: (input: EnvironmentInput) => request<Environment>(env, json("POST", input)),
  update: (id: number, input: EnvironmentInput) => request<Environment>(`${env}/${id}`, json("PUT", input)),
  remove: (id: number) => request<void>(`${env}/${id}`, { method: "DELETE" }),
  duplicate: (id: number) => request<Environment>(`${env}/${id}/duplicate`, { method: "POST" }),
  activate: (id: number | null) =>
    request<EnvironmentListing>(`${env}/active${query({ id: id ?? undefined })}`, { method: "PUT" }),
  export: (id: number, includeSecrets: boolean) =>
    request<object>(`${env}/${id}/export`, json("POST", { includeSecrets, confirmed: includeSecrets })),
  import: (file: unknown) => request<Environment>(`${env}/import`, json("POST", file)),
};

export const recordingApi = {
  list: () => request<RecordingSession[]>(rec),
  get: (id: number) => request<RecordingSession>(`${rec}/${id}`),
  start: (input: { name: string; maskBodyFields: boolean; includeBodies: boolean }) =>
    request<RecordingSession>(rec, json("POST", input)),
  change: (id: number, action: "pause" | "resume" | "stop") =>
    request<RecordingSession>(`${rec}/${id}/${action}`, { method: "POST" }),
  remove: (id: number) => request<void>(`${rec}/${id}`, { method: "DELETE" }),
  export: (id: number) => request<object>(`${rec}/${id}/export`),
  entries: (id: number, filters: object) => request<Page<EntrySummary>>(`${rec}/${id}/entries${query(filters)}`),
  entryIds: (id: number) => request<number[]>(`${rec}/${id}/entry-ids`),
  entry: (entryId: number) => request<RecordedEntry>(`${rec}/entries/${entryId}`),
  replay: (entryId: number, input: TrafficReplayInput) =>
    request<Comparison>(`${rec}/entries/${entryId}/replay`, json("POST", input)),
  replays: (filters: object) => request<Page<TrafficReplaySummary>>(`${rec}/replays${query(filters)}`),
  comparison: (id: number) => request<Comparison>(`${rec}/replays/${id}`),
};

export const openApiApi = {
  list: () => request<ApiSummary[]>(spec),
  get: (id: number) => request<ApiDocument>(`${spec}/${id}`),
  import: (input: { content?: string; fileName?: string; url?: string }) =>
    request<ApiDocument>(spec, json("POST", input)),
  remove: (id: number) => request<void>(`${spec}/${id}`, { method: "DELETE" }),
  createMocks: (id: number, operations: { method: string; path: string }[]) =>
    request<MockResult[]>(`${spec}/${id}/mocks`, json("POST", { operations })),
};

export const systemApi = { status: () => request<SystemStatus>("/api/system/status") };

/** Fetched rather than linked, so the access token header is sent. */
export async function downloadSpecification(id: number): Promise<{ blob: Blob; name: string }> {
  const token = getToken();
  const response = await fetch(`${spec}/${id}/export`, { headers: token ? { "X-MockBox-Token": token } : {} });
  if (!response.ok) throw new ApiError("The file could not be downloaded.", response.status, "HTTP_ERROR");
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
  return { blob: await response.blob(), name: name ?? `openapi-${id}.txt` };
}
