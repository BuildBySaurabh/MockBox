import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp, sampleEndpoint, stubApi } from "./utils";

describe("endpoint list", () => {
  it("shows a skeleton, then the endpoints", async () => {
    stubApi({ "GET /api/endpoints": { body: [sampleEndpoint] } });
    renderApp("/endpoints");
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    expect(await screen.findByText("/api/users/1")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    stubApi({ "GET /api/endpoints": { body: [] } });
    renderApp("/endpoints");
    expect(await screen.findByText("No mock endpoints yet")).toBeInTheDocument();
  });

  it("deletes only after confirmation", async () => {
    let deleted = false;
    const calls = stubApi({
      "GET /api/endpoints": () => ({ body: deleted ? [] : [sampleEndpoint] }),
      "DELETE /api/endpoints/1": () => { deleted = true; return { status: 204 }; },
    });
    const user = userEvent.setup();
    renderApp("/endpoints");

    await user.click(await screen.findByRole("button", { name: "Delete Get user" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete endpoint" }));

    expect(await screen.findByText("No mock endpoints yet")).toBeInTheDocument();
  });

  it("toggles through the API", async () => {
    const calls = stubApi({
      "GET /api/endpoints": { body: [sampleEndpoint] },
      "PATCH /api/endpoints/1/toggle": { body: { ...sampleEndpoint, enabled: false } },
    });
    const user = userEvent.setup();
    renderApp("/endpoints");
    await user.click(await screen.findByRole("switch", { name: "Get user enabled" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
  });

  it("sends a real mock request from the Test button and shows the response", async () => {
    const calls = stubApi({
      "GET /api/endpoints": { body: [sampleEndpoint] },
      "GET /mock/api/users/1": { body: { name: "from-network" } },
    });
    const user = userEvent.setup();
    renderApp("/endpoints");
    await user.click(await screen.findByRole("button", { name: "Test" }));
    await user.click(screen.getByRole("button", { name: "Send request" }));

    const response = await screen.findByRole("region", { name: "Test response" });
    expect(response).toHaveTextContent("from-network");
    expect(response).toHaveTextContent("content-type");
    expect(calls.some((c) => c.url === "/mock/api/users/1")).toBe(true);
  });
});

describe("API error handling", () => {
  it("shows the server message and recovers on retry", async () => {
    let attempts = 0;
    stubApi({
      "GET /api/endpoints": () => (attempts++ === 0
        ? { status: 503, body: { code: "DATABASE_ERROR", message: "The database is unavailable." } }
        : { body: [sampleEndpoint] }),
    });
    const user = userEvent.setup();
    renderApp("/endpoints");

    expect(await screen.findByRole("alert")).toHaveTextContent("The database is unavailable.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("/api/users/1")).toBeInTheDocument();
  });

  it("points to Settings when a token is required", async () => {
    stubApi({ "GET /api/endpoints": { status: 401, body: { message: "Token required." } } });
    renderApp("/endpoints");
    expect(await screen.findByRole("link", { name: "Enter the token in Settings." })).toBeInTheDocument();
  });
});
