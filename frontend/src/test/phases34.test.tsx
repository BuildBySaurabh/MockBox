import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp, stubApi } from "@/test/utils";
import { fromForm, toForm } from "@/utils/chaos";
import { checkEnvironment, blankEnvironment } from "@/utils/environment";

const status = { masterEnabled: false, activeRules: 0, maxLatencyMs: 30000, maxTimeoutMs: 60000, maxDurationMinutes: 1440 };
const rule = {
  id: 3, state: "INACTIVE", activeUntil: null, createdAt: "2026-01-01T10:00:00Z", updatedAt: "2026-01-01T10:00:00Z",
  config: { ...fromForm({ ...toForm(), name: "Slow orders", pathPattern: "/api/orders" }).input! },
};
const environment = {
  id: 7, name: "Staging", type: "STAGING", baseUrl: "https://staging.example.com", active: false, updatedAt: "2026-01-01T10:00:00Z",
  variables: [{ key: "api_token", value: null, secret: true, hasValue: true }], defaultHeaders: [],
  auth: { type: "BEARER", username: null, secret: "{{api_token}}", headerName: null },
};

describe("chaos rule form values", () => {
  it("converts seconds and rate limit units", () => {
    const delay = fromForm({ ...toForm(), name: "a", latencyUnit: "s", latencyMode: "random", latencyMin: "1", latencyMax: "2.5" });
    expect(delay.input).toMatchObject({ latencyMinMs: 1000, latencyMaxMs: 2500 });
    const limit = fromForm({ ...toForm(), name: "a", faultType: "RATE_LIMIT", rateLimit: "5", windowValue: "2", windowUnit: "60" });
    expect(limit.input).toMatchObject({ rateLimit: 5, windowSeconds: 120 });
  });

  it("enforces the server limits", () => {
    expect(fromForm({ ...toForm(), name: "a", latencyUnit: "s", latencyMax: "31" }, status).errors.latencyMaxMs).toBeTruthy();
    expect(fromForm({ ...toForm(), name: "a", probability: "101" }).errors.probability).toBeTruthy();
  });

  it("round-trips a saved rule", () => {
    expect(fromForm(toForm(rule.config)).input).toEqual(rule.config);
  });
});

describe("chaos screens", () => {
  it("shows validation errors and sends nothing", async () => {
    const calls = stubApi({ "GET /api/webhooks/endpoints": { body: [] } });
    renderApp("/chaos/rules/new");
    await userEvent.click(await screen.findByRole("button", { name: "Create rule" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("activates a rule only after a confirmation with a duration", async () => {
    const calls = stubApi({
      "GET /api/chaos/rules": { body: [rule] },
      "POST /api/chaos/rules/3/activate": { body: { ...rule, state: "ARMED" } },
    });
    renderApp("/chaos/rules");
    await userEvent.click(await screen.findByRole("button", { name: "Activate" }));
    const dialog = await screen.findByRole("dialog");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(within(dialog).getByText(/global chaos switch is off/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Activate rule" }));
    await waitFor(() => expect(calls.find((c) => c.method === "POST")?.body).toEqual({ durationMinutes: 15, confirmed: true }));
  });

  it("asks before turning on global chaos, but not before the emergency stop", async () => {
    const calls = stubApi({
      "GET /api/chaos/rules": { body: [] },
      "PUT /api/chaos/master": { body: { ...status, masterEnabled: true } },
      "POST /api/chaos/disable-all": { body: status },
    });
    renderApp("/chaos/controls");
    await userEvent.click(await screen.findByRole("button", { name: "Turn on chaos injection" }));
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Turn on chaos" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ enabled: true, confirmed: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /Disable all chaos/ }));
    await waitFor(() => expect(calls.some((c) => c.url === "/api/chaos/disable-all")).toBe(true));
  });

  it("shows an indicator while chaos is on", async () => {
    stubApi({ "GET /api/chaos/status": { body: { ...status, masterEnabled: true, activeRules: 2 } }, "GET /api/chaos/rules": { body: [] } });
    renderApp("/chaos/rules");
    expect(await screen.findByRole("link", { name: /Chaos on, 2 active/ })).toBeInTheDocument();
  });

  it("explains a failed load and lets the user retry", async () => {
    stubApi({ "GET /api/chaos/stats": { status: 500, body: { message: "Database unavailable", code: "ERROR" } } });
    renderApp("/chaos");
    expect(await screen.findByText(/Database unavailable/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("environments", () => {
  it("switches the active environment from the top bar", async () => {
    const listing = { environments: [environment], activeId: null, secretsAvailable: true };
    const calls = stubApi({
      "GET /api/environments": { body: listing },
      "PUT /api/environments/active": { body: { ...listing, activeId: 7 } },
    });
    renderApp("/developer");
    await screen.findByRole("option", { name: "Staging" });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Active environment" }), "7");
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.url === "/api/environments/active?id=7")).toBe(true));
  });

  it("exports without secrets unless the user asks", async () => {
    const calls = stubApi({
      "GET /api/environments": { body: { environments: [environment], activeId: null, secretsAvailable: true } },
      "POST /api/environments/7/export": { body: {} },
    });
    URL.createObjectURL = () => "blob:test";
    URL.revokeObjectURL = () => {};
    renderApp("/environments");
    await userEvent.click(await screen.findByRole("button", { name: "Export Staging" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("checkbox")).not.toBeChecked();
    await userEvent.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(calls.find((c) => c.method === "POST")?.body).toEqual({ includeSecrets: false, confirmed: false }));
  });

  it("refuses literal secrets", () => {
    const input = { ...blankEnvironment("https://a.example.com", "A"), auth: { type: "BEARER" as const, username: null, secret: "abc123", headerName: null } };
    expect(checkEnvironment(input).auth).toBeTruthy();
    expect(checkEnvironment({ ...blankEnvironment("https://a.example.com", "A"), defaultHeaders: [{ name: "Authorization", value: "Bearer x" }] }).defaultHeaders).toBeTruthy();
    expect(checkEnvironment({ ...blankEnvironment("https://user:pw@a.example.com", "A") }).baseUrl).toBeTruthy();
  });
});

const session = { id: 4, name: "Checkout", status: "STOPPED", maskBodyFields: true, includeBodies: true, environmentName: null, entryCount: 2, droppedCount: 0, createdAt: "2026-01-01T10:00:00Z", stoppedAt: "2026-01-01T10:01:00Z" };
const entry = (id: number) => ({ id, sessionId: 4, method: "POST", path: `/api/orders/${id}`, endpointName: "Orders", responseStatus: 201, durationMs: 5, recordedAt: "2026-01-01T10:00:00Z" });
const comparison = (id: number) => ({
  summary: { id: 90 + id, entryId: id, sessionId: 4, runId: "r", targetLabel: "Local mocks", url: `http://localhost:8080/mock/api/orders/${id}`, originalStatus: 201, replayStatus: 201, errorMessage: null, originalDurationMs: 5, durationMs: 9, createdAt: "2026-01-01T10:02:00Z" },
  sentHeaders: {}, sentBody: null, original: { status: 201, headers: {}, body: "{}", durationMs: 5 }, replay: { status: 201, headers: {}, body: "{}", durationMs: 9 },
  statusMatches: true, headers: [], body: { same: true, tooLarge: false, lines: [] }, responseTruncated: false, notes: null,
});

describe("traffic replay", () => {
  const routes = () => ({
    "GET /api/recordings/4": { body: session },
    "GET /api/recordings/4/entries": { body: { items: [entry(1), entry(2)], page: 0, size: 25, totalElements: 2, totalPages: 1 } },
    "GET /api/recordings/4/entry-ids": { body: [1, 2] },
    "POST /api/recordings/entries/1/replay": { body: comparison(1) },
    "POST /api/recordings/entries/2/replay": { body: comparison(2) },
  });

  it("sends nothing until the replay is confirmed, then sends in order under one run id", async () => {
    const calls = stubApi(routes());
    renderApp("/traffic/sessions/4");
    await screen.findByText("/api/orders/2");
    await userEvent.click(screen.getByRole("button", { name: "Replay session" }));
    const dialog = await screen.findByRole("dialog");
    const delay = within(dialog).getByRole("textbox", { name: /Delay between requests/ });
    await userEvent.clear(delay);
    await userEvent.type(delay, "0");
    await userEvent.click(within(dialog).getByRole("button", { name: "Review and send" }));
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await userEvent.click(within(dialog).getByRole("button", { name: "Send 2 requests" }));
    await within(dialog).findByText(/2 returned the original status/);
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts.map((c) => c.url)).toEqual(["/api/recordings/entries/1/replay", "/api/recordings/entries/2/replay"]);
    const bodies = posts.map((c) => c.body as { runId: string; confirmed: boolean; headers: unknown });
    expect(bodies[0]!.confirmed).toBe(true);
    expect(bodies[0]!.headers).toBeNull();
    expect(bodies[0]!.runId).toBe(bodies[1]!.runId);
  });

  it("replays only the selected requests, and stops at a configuration error", async () => {
    const calls = stubApi({ ...routes(), "POST /api/recordings/entries/2/replay": { status: 400, body: { message: "That destination is blocked.", code: "DESTINATION_BLOCKED" } } });
    renderApp("/traffic/sessions/4");
    await userEvent.click(await screen.findByRole("checkbox", { name: /\/api\/orders\/2/ }));
    await userEvent.click(screen.getByRole("button", { name: "Replay selected (1)" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Review and send" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Send 1 request" }));
    expect(await within(dialog).findByText(/destination is blocked/)).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });
});

describe("openapi and settings", () => {
  it("lists every validation problem from the server", async () => {
    stubApi({
      "GET /api/openapi/documents": { body: [] },
      "POST /api/openapi/documents": { status: 400, body: { message: "The definition is not valid.", code: "INVALID_SPECIFICATION", details: [{ field: "content", message: "info.title is required" }, { field: "content", message: "paths is required" }] } },
    });
    renderApp("/openapi");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Source/ }), "text");
    await userEvent.type(screen.getByRole("textbox", { name: "Definition text" }), "openapi: 3.0.0");
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText("info.title is required")).toBeInTheDocument();
    expect(screen.getByText("paths is required")).toBeInTheDocument();
  });

  it("confirms before clearing stored data", async () => {
    const calls = stubApi({ "DELETE /api/requests": { status: 204 } });
    renderApp("/settings/data");
    await userEvent.click(screen.getByRole("button", { name: "Clear request history" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Clear permanently" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
  });
});
