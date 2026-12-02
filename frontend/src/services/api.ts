import type {
  DashboardStats, EndpointInput, FieldIssue, Health, MockEndpoint, Page,
  RequestDetail, RequestFilters, RequestSummary,
} from "@/types/api";
import { readSessionValue, writeSessionValue } from "@/utils/storage";

const TOKEN_KEY = "mockbox.token";

export const getToken = () => readSessionValue(TOKEN_KEY) ?? "";
export const setToken = (token: string) => writeSessionValue(TOKEN_KEY, token.trim());

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly details: FieldIssue[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("X-MockBox-Token", token);

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Cannot reach the MockBox server. Check that the backend is running.", 0, "NETWORK");
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { message?: string; code?: string; details?: FieldIssue[] }
      | null;
    throw new ApiError(
      body?.message ?? `The server returned ${response.status}. Check that the backend is running.`,
      response.status,
      body?.code ?? "HTTP_ERROR",
      body?.details ?? [],
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export function query(filters: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export const api = {
  health: () => request<Health>("/api/health"),
  stats: () => request<DashboardStats>("/api/dashboard/stats"),
  listEndpoints: () => request<MockEndpoint[]>("/api/endpoints"),
  getEndpoint: (id: number) => request<MockEndpoint>(`/api/endpoints/${id}`),
  createEndpoint: (input: EndpointInput) =>
    request<MockEndpoint>("/api/endpoints", { method: "POST", body: JSON.stringify(input) }),
  updateEndpoint: (id: number, input: EndpointInput) =>
    request<MockEndpoint>(`/api/endpoints/${id}`, { method: "PUT", body: JSON.stringify(input) }),
  deleteEndpoint: (id: number) => request<void>(`/api/endpoints/${id}`, { method: "DELETE" }),
  toggleEndpoint: (id: number) => request<MockEndpoint>(`/api/endpoints/${id}/toggle`, { method: "PATCH" }),
  listRequests: (filters: RequestFilters = {}) =>
    request<Page<RequestSummary>>(`/api/requests${query(filters)}`),
  getRequest: (id: number) => request<RequestDetail>(`/api/requests/${id}`),
  clearRequests: () => request<void>("/api/requests", { method: "DELETE" }),
};
