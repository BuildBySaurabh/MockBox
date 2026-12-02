import { readFile, stat, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { integer, positiveId, text, type Options } from "./args.js";
import { Client, query } from "./client.js";
import { connection, removeConfig, writeConfig } from "./config.js";
import { CliError, EXIT, usage } from "./errors.js";
import { safe, table } from "./output.js";
import { junit, type Report } from "./reports.js";
import { execute, loadEnvironment, loadSuite, prepare, type Result } from "./suite.js";

export interface Context {
  env: NodeJS.ProcessEnv;
  options: Options;
  /** Positional arguments after the command words. */
  args: string[];
  log: (line: string) => void;
  warn: (line: string) => void;
  readSecret: () => Promise<string | undefined>;
}

/** Each command returns data for --json and a human-readable form. */
export interface Output { data: unknown; human: string; exitCode?: number }

export interface Command {
  words: string;
  usage: string;
  does: string;
  options?: string[];
  run: (context: Context) => Promise<Output>;
}

const client = async (c: Context) => new Client(await connection(c.env, text(c.options.server), text(c.options.token)));

interface Environment { id: number; name: string; type: string; baseUrl: string; active: boolean }
interface Listing { environments: Environment[]; activeId: number | null }
interface Session { id: number; name: string; status: string; entryCount: number }
interface Page<T> { items: T[]; page: number; totalPages: number; totalElements: number }
interface Rule { id: number; state: string; config: { name: string; faultType: string; probability: number; priority: number } }
interface ChaosStatus { masterEnabled: boolean; activeRules: number }
interface Comparison { summary: { id: number; url: string; originalStatus: number; replayStatus: number | null; errorMessage: string | null; durationMs: number }; statusMatches: boolean; body: { same: boolean }; notes: string | null }

function confirm(c: Context, what: string) {
  if (c.options.yes !== true) {
    throw new CliError(`${what} Add --yes to confirm.`, EXIT.usage, "CONFIRMATION_REQUIRED");
  }
}

const paging = (c: Context) => ({
  page: integer(c.options.page, "page", 0, 1_000_000),
  size: integer(c.options.size, "size", 1, 100) ?? 50,
});

const pageNote = (p: Page<unknown>) => (p.totalPages > 1 ? `\nPage ${p.page} of 0 to ${p.totalPages - 1}, ${p.totalElements} in total. Use --page.` : "");

async function findEnvironment(api: Client, wanted: string): Promise<Environment> {
  const { environments } = await api.get<Listing>("/api/environments");
  // Names win over ids, so an environment called "2" is still reachable.
  const found = environments.find((e) => e.name === wanted) ?? environments.find((e) => String(e.id) === wanted);
  if (!found) throw new CliError(`There is no environment "${wanted}".`, EXIT.failed, "NOT_FOUND");
  return found;
}

async function replayTarget(c: Context, api: Client) {
  const env = text(c.options.env);
  const baseUrl = text(c.options["base-url"]);
  if (env && baseUrl) throw usage("Use --env or --base-url, not both.");
  if (env) return { target: "ENVIRONMENT", environmentId: (await findEnvironment(api, env)).id, baseUrl: null, label: `environment ${env}` };
  if (baseUrl) return { target: "URL", environmentId: null, baseUrl, label: baseUrl };
  return { target: "LOCAL_MOCKS", environmentId: null, baseUrl: null, label: "this server's mock endpoints" };
}

async function replay(c: Context, api: Client, ids: number[], delayMs: number): Promise<Output> {
  const { label, ...target } = await replayTarget(c, api);
  const runId = crypto.randomUUID();
  const results: Comparison[] = [];
  for (const [index, id] of ids.entries()) {
    if (index > 0 && delayMs) await new Promise((r) => setTimeout(r, delayMs));
    results.push(await api.request<Comparison>("POST", `/api/recordings/entries/${id}/replay`, {
      ...target, headers: null, body: null, runId, confirmed: true,
    }));
  }
  const matched = results.filter((r) => r.statusMatches).length;
  const rows = results.map((r) => [r.summary.url, r.summary.originalStatus, r.summary.replayStatus ?? r.summary.errorMessage,
    r.summary.replayStatus === null ? "-" : r.body.same ? "same" : "differs", `${r.summary.durationMs} ms`]);
  return {
    data: { runId, target: label, total: results.length, statusMatched: matched, results },
    human: `${table(["URL", "ORIGINAL", "REPLAY", "BODY", "TIME"], rows)}\n${matched} of ${results.length} returned the original status.`,
    exitCode: matched === results.length ? EXIT.ok : EXIT.failed,
  };
}

async function readSmallFile(path: string, limit: number): Promise<string> {
  try {
    if ((await stat(path)).size > limit) throw usage(`${path} is larger than ${limit} bytes.`);
    return await readFile(path, "utf8");
  } catch (e) {
    if (e instanceof CliError) throw e;
    throw usage(`Cannot read ${path}.`);
  }
}

async function runTests(c: Context): Promise<Output> {
  const path = c.args[0];
  if (!path) throw usage("Give the suite file.");
  const suite = await loadSuite(path);
  const env = await loadEnvironment(text(c.options["env-file"]), c.env);
  const timeout = integer(c.options.timeout, "timeout", 100, 300_000) ?? 30_000;
  const prepared = await prepare(suite, path, env, c.options["allow-replay"] === true);
  if (suite.chaos && c.options["allow-chaos"] !== true) {
    throw new CliError("This suite activates chaos rules. Add --allow-chaos to confirm.", EXIT.usage, "CONFIRMATION_REQUIRED");
  }

  const warnings: string[] = [];
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const results: Result[] = [];
  let restore: (() => Promise<void>) | undefined;
  try {
    if (suite.chaos) {
      const api = await client(c);
      const status = await api.get<ChaosStatus>("/api/chaos/status");
      const rules = await api.get<Rule[]>("/api/chaos/rules");
      const missing = suite.chaos.ruleIds.filter((id) => !rules.some((r) => r.id === id));
      if (missing.length) throw usage(`Chaos rules not found: ${missing.join(", ")}.`);
      const already = rules.filter((r) => r.state === "ACTIVE" || r.state === "ARMED").map((r) => r.id);
      const others = already.filter((id) => !suite.chaos!.ruleIds.includes(id));
      // Turning on the global switch would also start these.
      if (!status.masterEnabled && others.length) {
        throw usage(`Other chaos rules are armed (${others.join(", ")}). Turn them off before this run.`);
      }
      const activated: number[] = [];
      let switched = false;
      restore = async () => {
        const steps = [
          ...activated.map((id) => () => api.request("POST", `/api/chaos/rules/${id}/deactivate`)),
          ...(switched ? [() => api.request("PUT", "/api/chaos/master", { enabled: false, confirmed: false })] : []),
        ];
        for (const step of steps) {
          try { await step(); } catch (e) { warnings.push(`Could not restore chaos settings: ${(e as Error).message}`); }
        }
      };
      for (const id of suite.chaos.ruleIds) {
        if (already.includes(id)) continue;
        await api.request("POST", `/api/chaos/rules/${id}/activate`, { durationMinutes: suite.chaos.durationMinutes ?? 5, confirmed: true });
        activated.push(id);
      }
      if (!status.masterEnabled) {
        await api.request("PUT", "/api/chaos/master", { enabled: true, confirmed: true });
        switched = true;
      }
    }
    for (const test of prepared) results.push(await execute(test, env, timeout));
  } finally {
    await restore?.();
  }
  const failed = results.filter((r) => !r.passed).length;
  const report: Report = {
    suite: suite.name, startedAt, durationMs: Math.round(performance.now() - started),
    total: results.length, passed: results.length - failed, failed, results, warnings,
  };
  const jsonPath = text(c.options["report-json"]);
  const junitPath = text(c.options["report-junit"]);
  try {
    if (jsonPath) await writeFile(jsonPath, JSON.stringify(report, null, 2) + "\n");
    if (junitPath) await writeFile(junitPath, junit(report));
  } catch (e) {
    throw usage(`Cannot write the report: ${(e as Error).message}`);
  }
  warnings.forEach(c.warn);
  const lines = results.map((r) => `${r.passed ? "PASS" : "FAIL"}  ${safe(r.name)} (${r.status ?? "no response"}, ${r.durationMs} ms)${r.failures.map((f) => `\n        ${safe(f)}`).join("")}`);
  const unreachable = results.length > 0 && results.every((r) => r.status === null && r.failures.some((f) => f.startsWith("Request failed")));
  return {
    data: report,
    human: `${lines.join("\n")}\n\n${report.passed} passed, ${report.failed} failed`,
    exitCode: unreachable ? EXIT.connection : failed || warnings.length ? EXIT.failed : EXIT.ok,
  };
}

const TARGET_OPTIONS = ["yes", "env", "base-url"];

export const COMMANDS: Command[] = [
  { words: "login", usage: "login [--server <url>] [--token <token>] [--token-stdin]", does: "Check the connection and save it.", options: ["token-stdin"],
    async run(c) {
      let token = text(c.options.token);
      if (c.options["token-stdin"] === true) token = await c.readSecret();
      const config = await connection(c.env, text(c.options.server), token);
      const api = new Client(config);
      const health = await api.get<{ version: string; authRequired: boolean }>("/api/health");
      if (health.authRequired && !config.token) {
        config.token = await c.readSecret();
        if (!config.token) throw usage("This server needs a token. Use --token-stdin or MOCKBOX_TOKEN.");
      }
      // Health is public, so verify the token against a protected route before saving it.
      await new Client(config).get("/api/system/status");
      const path = await writeConfig(c.env, health.authRequired ? config : { server: config.server });
      return { data: { server: config.server, version: health.version, configFile: path }, human: `Connected to ${config.server} (version ${health.version}). Saved to ${path}.` };
    } },
  { words: "logout", usage: "logout", does: "Delete the saved connection.",
    async run(c) { await removeConfig(c.env); return { data: { loggedOut: true }, human: "Saved connection removed." }; } },
  { words: "status", usage: "status", does: "Show the server, active environment and chaos state.",
    async run(c) {
      const api = await client(c);
      const system = await api.get<{ version: string }>("/api/system/status");
      const environments = await api.get<Listing>("/api/environments");
      const chaos = await api.get<ChaosStatus>("/api/chaos/status");
      const active = environments.environments.find((e) => e.active)?.name ?? null;
      return { data: { server: api.server, version: system.version, activeEnvironment: active, chaos },
        human: `Server: ${api.server} (version ${system.version})\nActive environment: ${safe(active ?? "none")}\nChaos: ${chaos.masterEnabled ? `on, ${chaos.activeRules} active` : "off"}` };
    } },
  { words: "env list", usage: "env list", does: "List environments.",
    async run(c) {
      const data = await (await client(c)).get<Listing>("/api/environments");
      return { data, human: table(["ID", "NAME", "TYPE", "BASE URL", "ACTIVE"], data.environments.map((e) => [e.id, e.name, e.type, e.baseUrl, e.active ? "yes" : ""])) };
    } },
  { words: "env use", usage: "env use <name|id>", does: "Make an environment active.",
    async run(c) {
      if (!c.args[0]) throw usage("Give the environment name or id.");
      const api = await client(c);
      const found = await findEnvironment(api, c.args[0]);
      await api.request("PUT", `/api/environments/active?id=${found.id}`);
      return { data: { id: found.id, name: found.name }, human: `${safe(found.name)} is now active.` };
    } },
  { words: "env import", usage: "env import <file>", does: "Import an exported environment file.",
    async run(c) {
      if (!c.args[0]) throw usage("Give the environment file.");
      let file: unknown;
      try { file = JSON.parse((await readSmallFile(c.args[0], 262_144)).replace(/^﻿/, "")); }
      catch (e) { if (e instanceof CliError) throw e; throw usage("The file is not valid JSON."); }
      const created = await (await client(c)).request<Environment>("POST", "/api/environments/import", file);
      return { data: created, human: `Imported ${safe(created.name)} with id ${created.id}.` };
    } },
  { words: "api import", usage: "api import <file|url>", does: "Import an OpenAPI 3.0 or 3.1 definition.",
    async run(c) {
      const source = c.args[0];
      if (!source) throw usage("Give a file or URL.");
      const body = /^https?:\/\//i.test(source) ? { url: source }
        : { content: await readSmallFile(source, 1_000_000), fileName: basename(source) };
      const data = await (await client(c)).request<{ summary: { id: number; title: string; operationCount: number } }>("POST", "/api/openapi/documents", body);
      return { data: data.summary, human: `Imported ${safe(data.summary.title)} with ${data.summary.operationCount} operations (id ${data.summary.id}).` };
    } },
  { words: "requests list", usage: "requests list [--session <id>] [--method <m>] [--path <text>] [--status <code>] [--page <n>]", does: "List request history, or a recording's requests.",
    options: ["session", "method", "path", "status", "page", "size"],
    async run(c) {
      const session = c.options.session === undefined ? undefined : positiveId(text(c.options.session), "session");
      const filters = { method: text(c.options.method)?.toUpperCase(), path: text(c.options.path), status: integer(c.options.status, "status", 100, 599), ...paging(c) };
      const base = session ? `/api/recordings/${session}/entries` : "/api/requests";
      const data = await (await client(c)).get<Page<{ id: number; method: string; path: string; responseStatus: number; recordedAt?: string; createdAt?: string }>>(base + query(filters));
      return { data, human: table(["ID", "METHOD", "PATH", "STATUS", "TIME"], data.items.map((r) => [r.id, r.method, r.path, r.responseStatus, r.recordedAt ?? r.createdAt])) + pageNote(data) };
    } },
  { words: "requests replay", usage: "requests replay <recorded-id> --yes [--env <name> | --base-url <url>]", does: "Replay one recorded request.", options: TARGET_OPTIONS,
    async run(c) {
      const id = positiveId(c.args[0], "recorded request");
      confirm(c, "This sends a real request.");
      return replay(c, await client(c), [id], 0);
    } },
  { words: "recordings list", usage: "recordings list", does: "List recording sessions.",
    async run(c) {
      const data = await (await client(c)).get<Session[]>("/api/recordings");
      return { data, human: table(["ID", "NAME", "STATUS", "REQUESTS"], data.map((s) => [s.id, s.name, s.status, s.entryCount])) };
    } },
  { words: "recordings show", usage: "recordings show <id>", does: "Show one recording session.",
    async run(c) {
      const data = await (await client(c)).get<Session>(`/api/recordings/${positiveId(c.args[0], "session")}`);
      return { data, human: `${safe(data.name)}\nStatus: ${data.status}\nRequests: ${data.entryCount}` };
    } },
  { words: "recordings export", usage: "recordings export <id> [--out <file>]", does: "Export a recording as JSON.", options: ["out"],
    async run(c) {
      const data = await (await client(c)).get<{ entries: unknown[] }>(`/api/recordings/${positiveId(c.args[0], "session")}/export`);
      const out = text(c.options.out);
      if (!out) return { data, human: JSON.stringify(data, null, 2) };
      try { await writeFile(out, JSON.stringify(data, null, 2) + "\n", { flag: "wx" }); }
      catch { throw usage(`Cannot write ${out}. Existing files are not overwritten.`); }
      return { data: { file: out, entries: data.entries.length }, human: `Wrote ${data.entries.length} requests to ${out}.` };
    } },
  { words: "recordings replay", usage: "recordings replay <id> --yes [--delay <ms>] [--env <name> | --base-url <url>]", does: "Replay a whole recording in order.", options: [...TARGET_OPTIONS, "delay"],
    async run(c) {
      const id = positiveId(c.args[0], "session");
      const delay = integer(c.options.delay, "delay", 0, 60_000) ?? 500;
      confirm(c, "This sends every recorded request for real.");
      const api = await client(c);
      const ids = await api.get<number[]>(`/api/recordings/${id}/entry-ids`);
      if (ids.length === 0) throw new CliError("The recording has no requests.", EXIT.failed, "EMPTY");
      return replay(c, api, ids, delay);
    } },
  { words: "chaos list", usage: "chaos list", does: "List chaos rules and the global switch.",
    async run(c) {
      const api = await client(c);
      const status = await api.get<ChaosStatus>("/api/chaos/status");
      const rules = await api.get<Rule[]>("/api/chaos/rules");
      return { data: { status, rules }, human: `Global switch: ${status.masterEnabled ? "on" : "off"}\n${table(["ID", "NAME", "FAULT", "CHANCE", "PRIORITY", "STATE"], rules.map((r) => [r.id, r.config.name, r.config.faultType, `${r.config.probability}%`, r.config.priority, r.state]))}` };
    } },
  { words: "chaos enable", usage: "chaos enable <id>|--global --yes [--duration <minutes>]", does: "Activate a rule, or the global switch.", options: ["yes", "global", "duration"],
    async run(c) {
      if (c.options.global === true) {
        if (c.args.length) throw usage("Give a rule id or --global, not both.");
        confirm(c, "Every armed rule will start affecting requests.");
        const data = await (await client(c)).request<ChaosStatus>("PUT", "/api/chaos/master", { enabled: true, confirmed: true });
        return { data, human: `Global switch on. Active rules: ${data.activeRules}.` };
      }
      const id = positiveId(c.args[0], "rule");
      const durationMinutes = integer(c.options.duration, "duration", 1, 100_000) ?? null;
      confirm(c, "This rule will affect matching requests.");
      const api = await client(c);
      const rule = await api.request<Rule>("POST", `/api/chaos/rules/${id}/activate`, { durationMinutes, confirmed: true });
      const note = rule.state === "ARMED" ? ' The global switch is off. Run "mockbox chaos enable --global --yes" to start it.' : "";
      return { data: rule, human: `Rule ${id} is ${rule.state.toLowerCase()}.${note}` };
    } },
  { words: "chaos disable", usage: "chaos disable <id>|--global", does: "Turn off a rule, or the global switch.", options: ["global"],
    async run(c) {
      if (c.options.global === true) {
        if (c.args.length) throw usage("Give a rule id or --global, not both.");
        const data = await (await client(c)).request<ChaosStatus>("PUT", "/api/chaos/master", { enabled: false, confirmed: false });
        return { data, human: "Global switch off." };
      }
      const id = positiveId(c.args[0], "rule");
      const rule = await (await client(c)).request<Rule>("POST", `/api/chaos/rules/${id}/deactivate`);
      return { data: rule, human: `Rule ${id} is off.` };
    } },
  { words: "chaos disable-all", usage: "chaos disable-all", does: "Emergency stop: global switch and every rule off.",
    async run(c) {
      const data = await (await client(c)).request<ChaosStatus>("POST", "/api/chaos/disable-all");
      return { data, human: "All chaos disabled." };
    } },
  { words: "webhook list", usage: "webhook list", does: "List webhooks.",
    async run(c) {
      const data = await (await client(c)).get<{ id: number; name: string; status: string; eventCount: number; url: string }[]>("/api/webhooks/endpoints");
      return { data, human: table(["ID", "NAME", "STATUS", "EVENTS", "URL"], data.map((w) => [w.id, w.name, w.status, w.eventCount, w.url])) };
    } },
  { words: "webhook events", usage: "webhook events [<webhook-id>] [--page <n>]", does: "List captured events.", options: ["page", "size"],
    async run(c) {
      const endpointId = c.args[0] === undefined ? undefined : positiveId(c.args[0], "webhook");
      const data = await (await client(c)).get<Page<{ id: number; endpointName: string; method: string; outcome: string; responseStatus: number; receivedAt: string }>>(`/api/webhooks/events${query({ endpointId, ...paging(c) })}`);
      return { data, human: table(["ID", "WEBHOOK", "METHOD", "OUTCOME", "STATUS", "RECEIVED"], data.items.map((e) => [e.id, e.endpointName, e.method, e.outcome, e.responseStatus, e.receivedAt])) + pageNote(data) };
    } },
  { words: "webhook inspect", usage: "webhook inspect <event-id>", does: "Show one captured event.",
    async run(c) {
      const data = await (await client(c)).get<{ rawRequest: string; responseBody: string; summary: { responseStatus: number } }>(`/api/webhooks/events/${positiveId(c.args[0], "event")}`);
      return { data, human: `${safe(data.rawRequest)}\n\n--- Response ${data.summary.responseStatus} ---\n${safe(data.responseBody)}` };
    } },
  { words: "webhook curl", usage: "webhook curl <event-id> --url <url>", does: "Print a cURL command for an event.", options: ["url"],
    async run(c) {
      const id = positiveId(c.args[0], "event");
      const url = text(c.options.url);
      if (!url) throw usage("Give the destination with --url.");
      const data = await (await client(c)).get<{ command: string; bodyFileName: string | null; hasRedactedValues: boolean }>(`/api/webhooks/events/${id}/curl${query({ url })}`);
      if (data.bodyFileName) c.warn(`The body is binary. Download it from the web app and save it as ${safe(data.bodyFileName)}.`);
      if (data.hasRedactedValues) c.warn("Some values were masked. Replace [REDACTED] before running the command.");
      // Printed as the server quoted it; escape codes are still removed.
      return { data, human: safe(data.command) };
    } },
  { words: "test run", usage: "test run <suite.json> [--env-file <file>] [--report-json <file>] [--report-junit <file>] [--timeout <ms>] [--allow-replay] [--allow-chaos]", does: "Run API tests and write reports.",
    options: ["env-file", "report-json", "report-junit", "timeout", "allow-replay", "allow-chaos"], run: runTests },
];
