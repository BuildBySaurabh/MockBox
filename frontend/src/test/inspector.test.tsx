import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp, stubApi } from "./utils";
import { dayRange } from "@/utils/dates";
import { formatJsonLossless } from "@/utils/format";

const summary = {
  id: 5, endpointId: 1, method: "POST", path: "/api/payments",
  responseStatus: 201, responseTimeMs: 12, createdAt: "2026-01-01T10:00:00Z",
};
const detail = {
  ...summary, endpointName: "Create payment", queryParameters: { currency: ["inr"] },
  requestHeaders: { authorization: ["[REDACTED]"] }, requestBody: '{"amount":10}',
  responseHeaders: { "Content-Type": "application/json" }, responseBody: '{"success":true}',
};
const page = { items: [summary], page: 0, size: 25, totalElements: 1, totalPages: 1 };

describe("request inspector", () => {
  it("renders the list, the selected request and every tab", async () => {
    stubApi({ "GET /api/requests": { body: page }, "GET /api/requests/5": { body: detail } });
    const user = userEvent.setup();
    renderApp("/requests");

    await user.click(await screen.findByRole("button", { name: /api\/payments/ }));
    expect(await screen.findByText("Create payment")).toBeInTheDocument();
    expect(screen.getByText("currency")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Headers" }));
    expect(screen.getByText("[REDACTED]")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy headers" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Request body" }));
    expect(screen.getByText(/"amount": 10/)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Response" }));
    expect(screen.getByText(/"success": true/)).toBeInTheDocument();
  });

  it("sends filters to the API", async () => {
    const calls = stubApi({ "GET /api/requests": { body: page } });
    const user = userEvent.setup();
    renderApp("/requests");
    await screen.findByRole("list", { name: "Captured requests" });

    await user.selectOptions(screen.getByLabelText("Filter by method"), "POST");
    await user.type(screen.getByLabelText("Filter by status code"), "201");
    await user.type(screen.getByLabelText("Filter by endpoint path"), "pay");

    await waitFor(() => {
      const url = new URL(calls.filter((c) => c.url.startsWith("/api/requests")).at(-1)!.url, "http://x");
      expect(Object.fromEntries(url.searchParams)).toMatchObject({ method: "POST", status: "201", path: "pay" });
    });
  });

  it("shows an empty state", async () => {
    stubApi({ "GET /api/requests": { body: { ...page, items: [], totalElements: 0, totalPages: 0 } } });
    renderApp("/requests");
    expect(await screen.findByText("No requests captured yet")).toBeInTheDocument();
  });
});

describe("overview", () => {
  it("renders statistics returned by the API", async () => {
    stubApi({
      "GET /api/dashboard/stats": { body: {
        totalEndpoints: 7, activeEndpoints: 6, totalRequests: 41, successfulRequests: 38,
        failedRequests: 3, averageResponseTimeMs: 4,
      } },
      "GET /api/requests": { body: page },
    });
    renderApp("/");
    expect(await screen.findByText("41")).toBeInTheDocument();
    expect(screen.getByText("6 active")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Inspect POST /api/payments" })).toHaveAttribute("href", "/requests?selected=5");
  });
});

describe("utilities", () => {
  it("formats JSON without losing large integers", () => {
    expect(formatJsonLossless('{"id":12345678901234567890,"a":[],"s":"{,}\\""}'))
      .toBe('{\n  "id": 12345678901234567890,\n  "a": [],\n  "s": "{,}\\""\n}');
  });

  it("turns a date into a 1-day range", () => {
    const { from, to } = dayRange("2026-03-10");
    expect(new Date(to!).getTime() - new Date(from!).getTime()).toBe(86_400_000);
    expect(dayRange("junk")).toEqual({});
  });
});
