import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { run } from "../src/cli.js";
import { junit } from "../src/reports.js";

// A stand-in server for these tests only. It records what the CLI sends.
interface Seen { method: string; url: string; token?: string; auth?: string; body: unknown }
type Reply = { status?: number; body?: unknown; raw?: string };
let server: Server;
let origin: string;
let dir: string;
let seen: Seen[] = [];
let routes: Record<string, Reply> = {};

const read = async (r: IncomingMessage) => { let s = ""; for await (const c of r) s += c; return s; };

before(async () => {
  server = createServer(async (request, response) => {
    const raw = await read(request);
    let body: unknown = raw;
    try { body = raw ? JSON.parse(raw) : undefined; } catch { /* keep text */ }
    seen.push({ method: request.method!, url: request.url!, token: request.headers["x-mockbox-token"] as string, auth: request.headers.authorization, body });
    const reply = routes[`${request.method} ${request.url!.split("?")[0]}`] ?? { status: 404, body: { message: "Not found", code: "NOT_FOUND" } };
    response.writeHead(reply.status ?? 200, { "Content-Type": "application/json", "X-Kind": "demo" });
    response.end(reply.raw ?? JSON.stringify(reply.body ?? {}));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  dir = await mkdtemp(join(tmpdir(), "mockbox-cli-"));
});
after(async () => { server.close(); await rm(dir, { recursive: true, force: true }); });
beforeEach(() => { seen = []; routes = {}; });

async function cli(args: string[], env: Record<string, string> = {}, secret?: string) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(args, {
    env: { MOCKBOX_HOME: dir, MOCKBOX_SERVER: origin, ...env },
    log: (l) => out.push(l), warn: (l) => err.push(l), readSecret: async () => secret,
  });
  return { code, out: out.join("\n"), err: err.join("\n") };
}
const file = async (name: string, content: unknown) => {
  const path = join(dir, name);
  await writeFile(path, typeof content === "string" ? content : JSON.stringify(content));
  return path;
};

test("help works for the tool, a group and a command without contacting a server", async () => {
  for (const args of [["--help"], ["chaos", "--help"], ["env", "use", "--help"]]) {
    const result = await cli(args);
    assert.equal(result.code, 0, args.join(" "));
    assert.match(result.out, /Usage:/);
  }
  assert.equal(seen.length, 0);
});

test("rejects unknown commands, stray options and extra arguments", async () => {
  assert.equal((await cli(["projects", "list"])).code, 2);
  assert.equal((await cli(["env", "list", "--yes"])).code, 2);
  assert.equal((await cli(["env", "list", "extra"])).code, 2);
  assert.equal((await cli(["chaos", "enable", "abc", "--yes"])).code, 2);
  assert.equal(seen.length, 0);
});

test("login verifies the token against a protected route and saves it privately", async () => {
  routes = { "GET /api/health": { body: { version: "1", authRequired: true } }, "GET /api/system/status": { status: 401 } };
  const rejected = await cli(["login", "--token", "wrong"]);
  assert.equal(rejected.code, 2);
  await assert.rejects(stat(join(dir, "config.json")));

  routes["GET /api/system/status"] = { body: { version: "1" } };
  const accepted = await cli(["login", "--token-stdin"], {}, "good-token");
  assert.equal(accepted.code, 0, accepted.err);
  assert.equal(seen.at(-1)!.token, "good-token");
  assert.doesNotMatch(accepted.out, /good-token/);
  if (process.platform !== "win32") assert.equal((await stat(join(dir, "config.json"))).mode & 0o777, 0o600);

  routes["GET /api/recordings"] = { body: [] };
  await cli(["recordings", "list"]);
  assert.equal(seen.at(-1)!.token, "good-token");
  // The saved token must not follow a different server address.
  await cli(["recordings", "list", "--server", origin.replace("127.0.0.1", "localhost")]);
  assert.notEqual(seen.at(-1)!.token, "good-token");
  assert.equal((await cli(["logout"])).code, 0);
});

test("prints tables, JSON and removes terminal escape codes", async () => {
  routes = { "GET /api/recordings": { body: [{ id: 1, name: "evil\u001b[2Jname", status: "STOPPED", entryCount: 3 }] } };
  const human = await cli(["recordings", "list"]);
  assert.match(human.out, /ID +NAME +STATUS +REQUESTS/);
  assert.ok(!human.out.includes("\u001b"));
  const json = await cli(["recordings", "list", "--json"]);
  assert.equal(JSON.parse(json.out)[0].entryCount, 3);
});

test("exit code 3 when the server cannot be reached, with a JSON error", async () => {
  const result = await cli(["env", "list", "--json", "--server", "http://127.0.0.1:1"]);
  assert.equal(result.code, 3);
  assert.equal(JSON.parse(result.err).error.code, "CONNECTION");
});

test("replay and chaos activation need --yes", async () => {
  for (const args of [["requests", "replay", "5"], ["recordings", "replay", "2"], ["chaos", "enable", "1"], ["chaos", "enable", "--global"]]) {
    const result = await cli(args);
    assert.equal(result.code, 2, args.join(" "));
    assert.match(result.err, /--yes/);
  }
  assert.equal(seen.length, 0);
});

test("replays through the server with confirmation and reports mismatches", async () => {
  routes = { "POST /api/recordings/entries/5/replay": { body: { summary: { url: "u", originalStatus: 200, replayStatus: 500, errorMessage: null, durationMs: 3 }, statusMatches: false, body: { same: false } } } };
  const result = await cli(["requests", "replay", "5", "--yes"]);
  assert.equal(result.code, 1);
  assert.deepEqual({ ...(seen[0]!.body as object), runId: "x" }, { target: "LOCAL_MOCKS", environmentId: null, baseUrl: null, headers: null, body: null, runId: "x", confirmed: true });
});

test("test run passes, writes both reports and keeps secrets out of them", async () => {
  routes = { "GET /api/users/1": { body: { id: 1, user: { name: "Ada" } } } };
  const envFile = await file("env.json", {
    format: "mockbox-environment/1", baseUrl: origin,
    variables: [{ key: "api_token", value: "super-secret-token", secret: true }], defaultHeaders: [],
    auth: { type: "BEARER", secret: "{{api_token}}" },
  });
  const suite = await file("suite.json", { name: "Smoke", tests: [
    { name: "user", request: { method: "GET", path: "/api/users/1" }, expect: { status: 200, jsonEquals: { "user.name": "Ada" }, headers: { "x-kind": "demo" }, bodyContains: "Ada" } },
    { name: "echo", request: { method: "GET", path: "/api/users/1" }, expect: { bodyContains: "{{api_token}}" } },
  ] });
  // bodyContains is not expanded, so the second test fails and must not leak anything.
  const report = join(dir, "r.json");
  const xml = join(dir, "r.xml");
  const result = await cli(["test", "run", suite, "--env-file", envFile, "--report-json", report, "--report-junit", xml]);
  assert.equal(result.code, 1, result.err);
  assert.equal(seen[0]!.auth, "Bearer super-secret-token");
  const parsed = JSON.parse(await readFile(report, "utf8"));
  assert.deepEqual([parsed.total, parsed.passed, parsed.failed], [2, 1, 1]);
  for (const text of [await readFile(report, "utf8"), await readFile(xml, "utf8"), result.out]) {
    assert.ok(!text.includes("super-secret-token"));
  }
  assert.match(await readFile(xml, "utf8"), /tests="2" failures="1"/);
});

test("environment credentials are not sent to another origin", async () => {
  routes = { "GET /x": { body: {} } };
  const envFile = await file("env2.json", { format: "mockbox-environment/1", baseUrl: "https://elsewhere.example", variables: [{ key: "t", value: "abcd1234", secret: true }], defaultHeaders: [], auth: { type: "BEARER", secret: "{{t}}" } });
  const suite = await file("s2.json", { name: "s", baseUrl: origin, tests: [{ name: "a", request: { method: "GET", path: "/x" } }] });
  assert.equal((await cli(["test", "run", suite, "--env-file", envFile])).code, 0);
  assert.equal(seen[0]!.auth, undefined);
});

test("configuration mistakes send nothing", async () => {
  const typo = await file("typo.json", { name: "s", baseUrl: origin, tests: [{ name: "a", request: { method: "GET", path: "/x" }, expect: { staus: 200 } }] });
  const missing = await file("missing.json", { name: "s", baseUrl: origin, tests: [{ name: "a", request: { method: "GET", path: "/x" } }, { name: "b", request: { method: "GET", path: "/{{nope}}" } }] });
  for (const suite of [typo, missing, join(dir, "absent.json")]) assert.equal((await cli(["test", "run", suite])).code, 2);
  assert.equal(seen.length, 0);
});

test("recorded sessions need --allow-replay and skip masked values", async () => {
  routes = { "POST /api/login": { status: 201 } };
  await file("session.json", { format: "mockbox-session/1", entries: [{ method: "POST", path: "/api/login", queryParameters: { token: ["[REDACTED]"], page: ["2"] }, requestHeaders: { authorization: ["[REDACTED]"], "content-type": ["application/json"], host: ["old"] }, requestBody: "{}", responseStatus: 201 }] });
  const suite = await file("s3.json", { name: "s", baseUrl: origin, tests: [], recordedSession: "session.json" });
  assert.equal((await cli(["test", "run", suite])).code, 2);
  assert.equal(seen.length, 0);
  assert.equal((await cli(["test", "run", suite, "--allow-replay"])).code, 0);
  assert.equal(seen[0]!.url, "/api/login?page=2");
  assert.equal(seen[0]!.auth, undefined);
});

test("chaos suites need --allow-chaos and restore settings when tests fail", async () => {
  routes = {
    "GET /api/chaos/status": { body: { masterEnabled: false, activeRules: 0 } },
    "GET /api/chaos/rules": { body: [{ id: 4, state: "INACTIVE", config: {} }] },
    "POST /api/chaos/rules/4/activate": { body: { id: 4, state: "ARMED" } },
    "POST /api/chaos/rules/4/deactivate": { body: { id: 4, state: "INACTIVE" } },
    "PUT /api/chaos/master": { body: { masterEnabled: true, activeRules: 1 } },
    "GET /down": { status: 503 },
  };
  const suite = await file("c.json", { name: "c", baseUrl: origin, chaos: { ruleIds: [4], durationMinutes: 2 }, tests: [{ name: "a", request: { method: "GET", path: "/down" }, expect: { status: 200 } }] });
  assert.equal((await cli(["test", "run", suite])).code, 2);
  assert.equal(seen.length, 0);
  assert.equal((await cli(["test", "run", suite, "--allow-chaos"])).code, 1);
  const changes = seen.filter((s) => s.method !== "GET").map((s) => `${s.method} ${s.url} ${JSON.stringify(s.body ?? null)}`);
  assert.deepEqual(changes, [
    'POST /api/chaos/rules/4/activate {"durationMinutes":2,"confirmed":true}',
    'PUT /api/chaos/master {"enabled":true,"confirmed":true}',
    "POST /api/chaos/rules/4/deactivate null",
    'PUT /api/chaos/master {"enabled":false,"confirmed":false}',
  ]);
});

test("a chaos suite will not switch on other armed rules", async () => {
  routes = {
    "GET /api/chaos/status": { body: { masterEnabled: false } },
    "GET /api/chaos/rules": { body: [{ id: 4, state: "INACTIVE" }, { id: 9, state: "ARMED" }] },
  };
  const suite = await file("c2.json", { name: "c", baseUrl: origin, chaos: { ruleIds: [4] }, tests: [{ name: "a", request: { method: "GET", path: "/x" } }] });
  const result = await cli(["test", "run", suite, "--allow-chaos"]);
  assert.equal(result.code, 2);
  assert.ok(seen.every((s) => s.method === "GET"));
});

test("an unreachable API under test exits with 3", async () => {
  const suite = await file("u.json", { name: "u", baseUrl: "http://127.0.0.1:1", tests: [{ name: "a", request: { method: "GET", path: "/" } }] });
  assert.equal((await cli(["test", "run", suite])).code, 3);
});

test("recording export does not overwrite a file", async () => {
  routes = { "GET /api/recordings/1/export": { body: { entries: [] } } };
  const out = await file("keep.json", "original");
  assert.equal((await cli(["recordings", "export", "1", "--out", out])).code, 2);
  assert.equal(await readFile(out, "utf8"), "original");
});

test("JUnit output escapes XML", () => {
  const xml = junit({ suite: 'a<b>&"', startedAt: "now", durationMs: 1, total: 1, passed: 0, failed: 1, warnings: [], results: [{ name: "x\u0000", passed: false, status: 1, durationMs: 1, failures: ["<oops>"] }] });
  assert.ok(xml.includes("a&lt;b&gt;&amp;&quot;"));
  assert.ok(xml.includes("&lt;oops&gt;"));
  assert.ok(!xml.includes("\u0000"));

});
