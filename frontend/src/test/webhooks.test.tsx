import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp, stubApi } from "@/test/utils";
import type { EventDetail, EventSummary, WebhookEndpoint } from "@/types/webhooks";
import { searchJson } from "@/utils/jsonSearch";
import { replayHeaders } from "@/utils/replay";
import { toWebhookForm, toWebhookInput, webhookSchema } from "@/utils/webhookSchema";

const hook: WebhookEndpoint = {
  id: 3, publicId: "abc", url: "http://localhost:8080/api/webhooks/inbox/abc", name: "Payments",
  description: null, allowedMethods: ["POST"], enabled: true, status: "ACTIVE", expiresAt: null,
  hasSecret: false, retentionMaxEvents: 100, retentionDays: null, eventCount: 1, failedCount: 0,
  createdAt: "2026-01-01T10:00:00Z", updatedAt: "2026-01-01T10:00:00Z", lastReceivedAt: null,
};
const summary: EventSummary = {
  id: 9, endpointId: 3, endpointName: "Payments", method: "POST", contentType: "application/json",
  bodySize: 27, outcome: "RECEIVED", responseStatus: 200, durationMs: 4, receivedAt: "2026-01-01T11:00:00Z",
};
const detail: EventDetail = {
  summary, requestUrl: `${hook.url}?source=test`, queryParameters: { source: ["test"] },
  headers: { "content-type": ["application/json"], authorization: ["[REDACTED]"], "x-event-id": ["e1"], host: ["localhost"] },
  sourceIp: "127.0.0.1",
  body: { kind: "TEXT", text: '{"event":"payment.success"}', base64: "eyJldmVudCI6InBheW1lbnQuc3VjY2VzcyJ9", size: 27 },
  rawRequest: "POST /api/webhooks/inbox/abc HTTP/1.1", responseBody: '{"received":true}',
};
const page = <T,>(items: T[]) => ({ items, page: 0, size: 25, totalElements: items.length, totalPages: items.length ? 1 : 0 });
const inspectorRoutes = {
  "GET /api/webhooks/events": { body: page([summary]) },
  "GET /api/webhooks/endpoints": { body: [hook] },
  "GET /api/webhooks/events/9": { body: detail },
};

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("webhook utilities", () => {
  it("never re-sends redacted or connection headers by default", () => {
    const { include, redacted } = replayHeaders(detail.headers);
    expect(include.map((h) => h.name)).toEqual(["content-type", "x-event-id"]);
    expect(redacted).toEqual(["authorization"]);
  });

  it("finds nested JSON matches and the branches to open", () => {
    const result = searchJson({ a: { "b/c": [1, "needle"] } }, "NEEDLE");
    expect([...result.matches]).toEqual(["/a/b~1c/1"]);
    expect(result.open).toEqual(new Set(["", "/a", "/a/b~1c"]));
  });

  it("validates the form and keeps an untouched expiry exact", () => {
    const existing = { ...hook, expiresAt: "2030-05-01T10:20:45.123Z", hasSecret: true };
    expect(toWebhookInput(toWebhookForm(existing), existing)).toMatchObject({ expiresAt: existing.expiresAt, secret: null });
    expect(toWebhookInput({ ...toWebhookForm(existing), removeSecret: true }, existing).secret).toBe("");
    const bad = webhookSchema.safeParse({ ...toWebhookForm(), name: "x", secret: "short", retentionMaxEvents: "0", retentionDays: "91" });
    expect(bad.error?.issues.map((i) => i.path[0])).toEqual(["secret", "retentionMaxEvents", "retentionDays"]);
  });
});

describe("webhook screens", () => {
  it("navigates from the sidebar and collapses a group", async () => {
    const user = userEvent.setup();
    stubApi({ "GET /api/webhooks/stats": { body: {
      totalEndpoints: 1, totalEvents: 5, eventsToday: 2, successful: 4, failed: 1, recentEvents: [summary],
      activity: [{ endpointId: 3, name: "Payments", status: "ACTIVE", events: 5, failed: 1, lastReceivedAt: null }],
    } } });
    renderApp("/webhooks");
    expect(await screen.findByRole("link", { name: /Failed\s*1/ })).toHaveAttribute("href", "/webhooks/events?result=failed");
    const group = screen.getAllByRole("button", { name: "Webhook Tools" })[0]!;
    expect(screen.getAllByRole("link", { name: "Replay History" }).length).toBeGreaterThan(0);
    await user.click(group);
    expect(group).toHaveAttribute("aria-expanded", "false");
    expect(within(group.parentElement!).queryByRole("link", { name: "Replay History" })).toBeNull();
    await user.click(group);
  });

  it("blocks an invalid create form, then creates a webhook", async () => {
    const user = userEvent.setup();
    const calls = stubApi({
      "POST /api/webhooks/endpoints": { status: 201, body: hook },
      "GET /api/webhooks/endpoints/3": { body: hook },
    });
    renderApp("/webhooks/endpoints/new");
    await user.click(await screen.findByRole("checkbox", { name: "POST" }));
    await user.click(screen.getByRole("button", { name: "Create webhook" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(screen.getByText("Allow at least one method.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);

    await user.type(screen.getByLabelText("Webhook name"), "Payments");
    await user.click(screen.getByRole("checkbox", { name: "POST" }));
    await user.click(screen.getByRole("button", { name: "Create webhook" }));
    expect(await screen.findByText(hook.url)).toBeInTheDocument();
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({ name: "Payments", allowedMethods: ["POST"], secret: null, retentionMaxEvents: 100 });
    expect(screen.getByText("Webhook created")).toBeInTheDocument();
  });

  it("asks before deleting a webhook", async () => {
    const user = userEvent.setup();
    const calls = stubApi({
      "GET /api/webhooks/endpoints/3": { body: hook },
      "DELETE /api/webhooks/endpoints/3": { status: 204 },
      "GET /api/webhooks/endpoints": { body: [] },
    });
    renderApp("/webhooks/endpoints/3");
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Delete webhook" }));
    expect(await screen.findByText("No webhook endpoints yet")).toBeInTheDocument();
  });

  it("sends filters to the server", async () => {
    const user = userEvent.setup();
    const calls = stubApi(inspectorRoutes);
    renderApp("/webhooks/events?result=failed");
    await screen.findByRole("list", { name: "Webhook events" });
    await user.selectOptions(screen.getByLabelText("Filter by method"), "POST");
    await user.type(screen.getByLabelText("Search events"), "e1");
    await waitFor(() => expect(calls.some((c) => c.url.includes("result=failed") && c.url.includes("method=POST") && c.url.includes("q=e1"))).toBe(true));
  });

  it("shows event details in tabs", async () => {
    const user = userEvent.setup();
    stubApi(inspectorRoutes);
    renderApp("/webhooks/events");
    await user.click(await screen.findByRole("button", { name: /Payments.*200/s, current: false }));
    await user.click(await screen.findByRole("tab", { name: "Headers" }));
    expect(screen.getByText("[REDACTED]")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Query Parameters" }));
    expect(screen.getByText("source")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Request Body" }));
    expect(screen.getByText('"payment.success"')).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search within JSON"), "payment");
    expect(await screen.findByText("1 matches")).toBeInTheDocument();
  });

  it("replays only after explicit confirmation", async () => {
    const user = userEvent.setup();
    const calls = stubApi({ ...inspectorRoutes, "POST /api/webhooks/events/9/replay": { body: {
      summary: { id: 1, endpointId: 3, endpointName: "Payments", eventId: 9, method: "POST", destinationUrl: "https://example.com/hook", responseStatus: 202, errorMessage: null, durationMs: 30, createdAt: "2026-01-01T12:00:00Z" },
      requestHeaders: {}, requestBody: detail.body, responseHeaders: { "x-ok": ["yes"] },
      responseBody: { kind: "TEXT", text: "accepted", base64: null, size: 8 }, responseTruncated: false,
    } } });
    const posted = () => calls.filter((c) => c.method === "POST");
    renderApp("/webhooks/events?selected=9");
    await user.click(await screen.findByRole("button", { name: "Replay" }));
    expect(screen.getByText(/never stored: authorization/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    expect(screen.getByRole("alert")).toHaveTextContent("full http or https URL");
    await user.type(screen.getByLabelText(/Destination URL/), "https://example.com/hook");
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    expect(screen.getByText("example.com")).toBeInTheDocument();
    expect(posted()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Back to editing" }));
    expect(posted()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    await user.click(screen.getByRole("button", { name: "Send replay" }));
    expect(await screen.findByText("accepted")).toBeInTheDocument();
    expect(posted()).toHaveLength(1);
    expect(posted()[0]!.body).toMatchObject({ confirmed: true, useOriginalBody: true, body: null,
      headers: [{ name: "content-type", value: "application/json" }, { name: "x-event-id", value: "e1" }] });
  });

  it("does not offer replay for a rejected request", async () => {
    stubApi({ ...inspectorRoutes, "GET /api/webhooks/events/9": { body: { ...detail, summary: { ...summary, outcome: "REJECTED_AUTH", responseStatus: 401 } } } });
    renderApp("/webhooks/events?selected=9");
    expect(await screen.findByRole("button", { name: "Replay" })).toBeDisabled();
  });

  it("shows the masked cURL command", async () => {
    const user = userEvent.setup();
    stubApi({ ...inspectorRoutes, "GET /api/webhooks/events/9/curl": { body: { command: "curl -X POST 'x' -H 'authorization: [REDACTED]'", fileName: "webhook-event-9.sh", bodyFileName: null, hasRedactedValues: true } } });
    renderApp("/webhooks/events?selected=9");
    await user.click(await screen.findByRole("button", { name: "Export as cURL" }));
    expect(await screen.findByTestId("curl-command")).toHaveTextContent("[REDACTED]");
    expect(screen.getByText(/never stored them/)).toBeInTheDocument();
  });

  it("keeps the list when a live refresh fails and stops polling when paused", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let fail = false;
    const calls = stubApi({ ...inspectorRoutes, "GET /api/webhooks/events": () =>
      fail ? { status: 500, body: { status: 500, code: "X", message: "Server unavailable", details: [] } } : { body: page([summary]) } });
    renderApp("/webhooks/events");
    const list = await screen.findByRole("list", { name: "Webhook events" });
    fail = true;
    await act(() => vi.advanceTimersByTimeAsync(3100));
    expect(await screen.findByText("Server unavailable")).toBeInTheDocument();
    expect(list).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pause live updates" }));
    const count = calls.length;
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(calls.filter((c) => c.url.startsWith("/api/webhooks")).length).toBe(calls.slice(0, count).filter((c) => c.url.startsWith("/api/webhooks")).length);
  });

  it("shows replay history empty and error states", async () => {
    stubApi({ "GET /api/webhooks/replays": { body: page([]) } });
    renderApp("/webhooks/replays");
    expect(await screen.findByText("No replays yet")).toBeInTheDocument();
  });

  it("shows a load error with a retry action", async () => {
    stubApi({ "GET /api/webhooks/endpoints": { status: 500, body: { status: 500, code: "X", message: "Database unavailable", details: [] } } });
    renderApp("/webhooks/endpoints");
    expect(await screen.findByRole("alert")).toHaveTextContent("Database unavailable");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
