import { query, request } from "@/services/api";
import type { Page } from "@/types/api";
import type { ChaosRule, ChaosStats, ChaosStatus, EndpointRules, Execution, RuleInput } from "@/types/chaos";

const base = "/api/chaos";
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const chaosApi = {
  status: () => request<ChaosStatus>(`${base}/status`),
  setMaster: (enabled: boolean) => request<ChaosStatus>(`${base}/master`, json("PUT", { enabled, confirmed: enabled })),
  disableAll: () => request<ChaosStatus>(`${base}/disable-all`, { method: "POST" }),
  rules: () => request<ChaosRule[]>(`${base}/rules`),
  rule: (id: number) => request<ChaosRule>(`${base}/rules/${id}`),
  create: (input: RuleInput) => request<ChaosRule>(`${base}/rules`, json("POST", input)),
  update: (id: number, input: RuleInput) => request<ChaosRule>(`${base}/rules/${id}`, json("PUT", input)),
  remove: (id: number) => request<void>(`${base}/rules/${id}`, { method: "DELETE" }),
  duplicate: (id: number) => request<ChaosRule>(`${base}/rules/${id}/duplicate`, { method: "POST" }),
  activate: (id: number, durationMinutes: number) =>
    request<ChaosRule>(`${base}/rules/${id}/activate`, json("POST", { durationMinutes, confirmed: true })),
  deactivate: (id: number) => request<ChaosRule>(`${base}/rules/${id}/deactivate`, { method: "POST" }),
  stats: () => request<ChaosStats>(`${base}/stats`),
  endpoints: () => request<EndpointRules[]>(`${base}/endpoints`),
  executions: (filters: object) => request<Page<Execution>>(`${base}/executions${query(filters)}`),
  execution: (id: number) => request<Execution>(`${base}/executions/${id}`),
  clearExecutions: () => request<void>(`${base}/executions`, { method: "DELETE" }),
};
