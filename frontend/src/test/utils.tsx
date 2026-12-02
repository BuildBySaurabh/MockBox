import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { App } from "@/App";
import type { MockEndpoint } from "@/types/api";

export const sampleEndpoint: MockEndpoint = {
  id: 1, name: "Get user", method: "GET", path: "/api/users/1", statusCode: 200,
  responseBody: '{"id":1}', responseHeaders: {}, description: null, enabled: true,
  createdAt: "2026-01-01T10:00:00Z", updatedAt: "2026-01-01T10:00:00Z",
};

export interface Call { method: string; url: string; body: unknown }
type Reply = { status?: number; body?: unknown };

/** What the top bar loads on every screen. */
const defaults: Record<string, Reply> = {
  "GET /api/health": { body: { status: "UP", version: "0.1.0", authRequired: false } },
  "GET /api/chaos/status": { body: { masterEnabled: false, activeRules: 0, maxLatencyMs: 30000, maxTimeoutMs: 60000, maxDurationMinutes: 1440 } },
  "GET /api/environments": { body: { environments: [], activeId: null, secretsAvailable: true } },
  "GET /api/recordings": { body: [] },
};

/** Test-only network stub keyed by "METHOD /url-prefix-without-query". */
export function stubApi(routes: Record<string, Reply | (() => Reply)>) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    calls.push({ method, url, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const key = `${method} ${url.split("?")[0]}`;
    const route = routes[key] ?? defaults[key];
    if (!route) throw new Error(`Unexpected request: ${key}`);
    const { status = 200, body } = typeof route === "function" ? route() : route;
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status, headers: { "Content-Type": "application/json" },
    });
  }));
  return calls;
}

export const renderApp = (path: string) =>
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
