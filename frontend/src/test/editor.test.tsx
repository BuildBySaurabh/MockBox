import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp, sampleEndpoint, stubApi } from "./utils";

describe("endpoint creation form", () => {
  it("blocks invalid input and sends nothing", async () => {
    const calls = stubApi({});
    const user = userEvent.setup();
    renderApp("/endpoints/new");

    await user.type(await screen.findByLabelText("URL path"), "api/no-slash");
    fireEvent.change(await screen.findByLabelText("Response body"), { target: { value: "{oops" } });
    await user.click(screen.getByRole("button", { name: "Save endpoint" }));

    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(screen.getByText("Path must start with '/'.")).toBeInTheDocument();
    expect(screen.getAllByText(/Invalid JSON/).length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("updates the live preview and posts a normalised payload", async () => {
    const calls = stubApi({
      "POST /api/endpoints": { status: 201, body: sampleEndpoint },
      "GET /api/endpoints": { body: [sampleEndpoint] },
    });
    const user = userEvent.setup();
    renderApp("/endpoints/new");

    await user.type(await screen.findByLabelText("Endpoint name"), "Get user");
    await user.type(screen.getByLabelText("URL path"), "/api/users/1/");
    expect(screen.getByTestId("request-line")).toHaveTextContent("http://localhost:8080/mock/api/users/1/");
    await user.click(screen.getByRole("button", { name: "Save endpoint" }));

    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({
      name: "Get user", method: "GET", path: "/api/users/1", statusCode: 200, responseHeaders: {}, enabled: true,
    });
  });

  it("shows a server-side duplicate error", async () => {
    const message = "An endpoint for GET /a already exists.";
    stubApi({
      "POST /api/endpoints": {
        status: 409, body: { code: "DUPLICATE_ENDPOINT", message, details: [{ field: "path", message }] },
      },
    });
    const user = userEvent.setup();
    renderApp("/endpoints/new");
    await user.type(await screen.findByLabelText("Endpoint name"), "A");
    await user.type(screen.getByLabelText("URL path"), "/a");
    await user.click(screen.getByRole("button", { name: "Save endpoint" }));

    await waitFor(() => expect(screen.getAllByText(message).length).toBeGreaterThan(0));
    expect(screen.getByRole("heading", { name: "New endpoint" })).toBeInTheDocument();
  });
});

describe("save and test", () => {
  it("moves a new endpoint to its edit route and opens the test dialog", async () => {
    stubApi({
      "POST /api/endpoints": { status: 201, body: sampleEndpoint },
      "GET /api/endpoints/1": { body: sampleEndpoint },
    });
    const user = userEvent.setup();
    renderApp("/endpoints/new");
    await user.type(await screen.findByLabelText("Endpoint name"), "Get user");
    await user.type(screen.getByLabelText("URL path"), "/api/users/1");
    await user.click(screen.getByRole("button", { name: "Save and test" }));

    expect(await screen.findByRole("dialog", { name: "Test Get user" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(await screen.findByText("Edit endpoint", { selector: "[aria-current=page]" })).toBeInTheDocument();
  });
});

describe("endpoint editing", () => {
  it("loads existing values and sends a PUT", async () => {
    const calls = stubApi({
      "GET /api/endpoints/1": { body: sampleEndpoint },
      "PUT /api/endpoints/1": { body: { ...sampleEndpoint, name: "Fetch user" } },
      "GET /api/endpoints": { body: [] },
    });
    const user = userEvent.setup();
    renderApp("/endpoints/1/edit");

    const name = await screen.findByLabelText("Endpoint name");
    expect(name).toHaveValue("Get user");
    await user.clear(name);
    await user.type(name, "Fetch user");
    await user.click(screen.getByRole("button", { name: "Save endpoint" }));

    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ name: "Fetch user" }));
  });
});
