import { readFile } from "node:fs/promises";
import { dirname, resolve as resolvePath } from "node:path";
import { CliError, EXIT, usage } from "./errors.js";
import { resolve } from "./variables.js";

export interface Expect {
  status?: number;
  maxDurationMs?: number;
  bodyContains?: string;
  jsonEquals?: Record<string, unknown>;
  headers?: Record<string, string>;
}
export interface TestCase {
  name: string;
  request: { method: string; path?: string; url?: string; headers?: Record<string, string>; body?: unknown };
  expect?: Expect;
  repeat?: number;
}
export interface Suite {
  name: string;
  baseUrl?: string;
  tests: TestCase[];
  recordedSession?: string;
  chaos?: { ruleIds: number[]; durationMinutes?: number };
}

interface EnvironmentFile {
  format: string;
  baseUrl: string;
  variables: { key: string; value: string | null; secret: boolean }[];
  defaultHeaders: { name: string; value: string }[];
  auth: { type: string; username?: string | null; secret?: string | null; headerName?: string | null };
}
export interface RunEnvironment { baseUrl?: string; values: Map<string, string>; headers: [string, string][]; secrets: string[] }

export interface Prepared {
  name: string;
  method: string;
  url: string;
  headers: [string, string][];
  body?: string;
  expect: Expect;
}
export interface Result { name: string; passed: boolean; status: number | null; durationMs: number; failures: string[] }

async function readJson(path: string, what: string): Promise<unknown> {
  let text: string;
  try { text = await readFile(path, "utf8"); } catch { throw usage(`Cannot read the ${what} file ${path}.`); }
  try { return JSON.parse(text.replace(/^﻿/, "")); } catch (e) { throw usage(`The ${what} file is not valid JSON: ${(e as Error).message}`); }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export async function loadSuite(path: string): Promise<Suite> {
  const suite = await readJson(path, "suite");
  const bad = (message: string) => usage(`Invalid suite: ${message}`);
  if (!isObject(suite)) throw bad("it must be a JSON object.");
  if (typeof suite.name !== "string" || !suite.name) throw bad('"name" is required.');
  const tests = suite.tests ?? [];
  if (!Array.isArray(tests)) throw bad('"tests" must be a list.');
  tests.forEach((t, i) => {
    if (!isObject(t) || typeof t.name !== "string" || !isObject(t.request)) throw bad(`test ${i + 1} needs "name" and "request".`);
    const r = t.request;
    if (typeof r.method !== "string") throw bad(`"${t.name}" needs request.method.`);
    if ((typeof r.path === "string") === (typeof r.url === "string")) throw bad(`"${t.name}" needs exactly one of request.path or request.url.`);
    if (t.repeat !== undefined && !(Number.isInteger(t.repeat) && (t.repeat as number) >= 1 && (t.repeat as number) <= 100)) {
      throw bad(`"${t.name}" repeat must be from 1 to 100.`);
    }
    if (t.expect !== undefined && !isObject(t.expect)) throw bad(`"${t.name}" expect must be an object.`);
    const unknown = Object.keys((t.expect as object) ?? {}).filter((k) => !["status", "maxDurationMs", "bodyContains", "jsonEquals", "headers"].includes(k));
    // A misspelt expectation would otherwise pass silently.
    if (unknown.length) throw bad(`"${t.name}" has unknown expectations: ${unknown.join(", ")}.`);
  });
  if (suite.chaos !== undefined) {
    const ids = isObject(suite.chaos) ? suite.chaos.ruleIds : undefined;
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every((n) => Number.isInteger(n) && n > 0)) throw bad("chaos.ruleIds must list rule ids.");
  }
  if (tests.length === 0 && typeof suite.recordedSession !== "string") throw bad("it has no tests and no recordedSession.");
  return { ...(suite as unknown as Suite), tests: tests as TestCase[] };
}

export async function loadEnvironment(path: string | undefined, processEnv: NodeJS.ProcessEnv): Promise<RunEnvironment> {
  const values = new Map<string, string>();
  const secrets: string[] = [];
  let file: EnvironmentFile | undefined;
  if (path) {
    file = (await readJson(path, "environment")) as EnvironmentFile;
    if (file?.format !== "mockbox-environment/1" || !Array.isArray(file.variables)) throw usage("This is not an exported MockBox environment file.");
    for (const v of file.variables) if (v.value !== null) { values.set(v.key, v.value); if (v.secret) secrets.push(v.value); }
  }
  for (const [name, value] of Object.entries(processEnv)) {
    if (name.startsWith("MOCKBOX_VAR_") && value !== undefined) {
      const key = name.slice("MOCKBOX_VAR_".length);
      values.set(key, value);
      // Names alone cannot show what is secret, so CI-provided values that look sensitive are masked.
      if (/token|secret|password|key|credential|auth/i.test(key)) secrets.push(value);
    }
  }
  const headers: [string, string][] = [];
  let baseUrl: string | undefined;
  if (file) {
    try {
      baseUrl = resolve(file.baseUrl, values);
      for (const h of file.defaultHeaders ?? []) headers.push([h.name, resolve(h.value, values)]);
      const auth = file.auth ?? { type: "NONE" };
      if (auth.type !== "NONE") {
        const credential = resolve(auth.secret ?? "", values);
        if (auth.type === "BEARER") headers.push(["Authorization", `Bearer ${credential}`]);
        if (auth.type === "API_KEY") headers.push([auth.headerName ?? "X-API-Key", credential]);
        if (auth.type === "BASIC") {
          const pair = Buffer.from(`${resolve(auth.username ?? "", values)}:${credential}`).toString("base64");
          secrets.push(pair);
          headers.push(["Authorization", `Basic ${pair}`]);
        }
      }
    } catch (e) {
      throw usage(`Environment file: ${(e as Error).message}. Export it with secrets, or set MOCKBOX_VAR_<name>.`);
    }
  }
  return { baseUrl, values, headers, secrets };
}

export function mask(text: string, secrets: string[]): string {
  let out = text;
  for (const s of [...secrets].filter((x) => x.length >= 4).sort((a, b) => b.length - a.length)) out = out.replaceAll(s, "[REDACTED]");
  return out;
}

function merge(...lists: [string, string][][]): [string, string][] {
  let result: [string, string][] = [];
  for (const list of lists) {
    const names = new Set(list.map(([n]) => n.toLowerCase()));
    result = [...result.filter(([n]) => !names.has(n.toLowerCase())), ...list];
  }
  return result;
}

function httpUrl(url: string): string {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw usage(`"${url}" is not a valid URL. Check baseUrl.`); }
  if (!/^https?:$/.test(parsed.protocol)) throw usage("Only http and https URLs can be tested.");
  return parsed.href;
}

const REDACTED = "[REDACTED]";
const SKIPPED = /^(host|content-length|connection|transfer-encoding|accept-encoding|expect|te|trailer|upgrade|keep-alive|forwarded|x-forwarded-.*|proxy-.*|x-mockbox-token)$/i;

interface SessionFile {
  format: string;
  entries: { method: string; path: string; queryParameters: Record<string, string[]>; requestHeaders: Record<string, string[]>; requestBody: string | null; responseStatus: number }[];
}

/** Resolves every request before anything is sent, so a configuration mistake sends nothing. */
export async function prepare(suite: Suite, suitePath: string, env: RunEnvironment, allowReplay: boolean): Promise<Prepared[]> {
  const base = () => {
    let value: string | undefined;
    try { value = suite.baseUrl ? resolve(suite.baseUrl, env.values) : env.baseUrl; }
    catch (e) { throw usage(`baseUrl: ${(e as Error).message}`); }
    if (!value) throw usage('Set "baseUrl" in the suite or pass --env-file.');
    return value.replace(/\/+$/, "");
  };
  const prepared: Prepared[] = [];
  for (const test of suite.tests) {
    try {
      const own = Object.entries(test.request.headers ?? {}).map(([n, v]): [string, string] => [n, resolve(v, env.values)]);
      const rawBody = test.request.body;
      const body = rawBody === undefined ? undefined : resolve(typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody), env.values);
      const json: [string, string][] = rawBody !== undefined && typeof rawBody !== "string" ? [["Content-Type", "application/json"]] : [];
      let url: string;
      let inherited = env.headers;
      if (test.request.url !== undefined) {
        url = httpUrl(resolve(test.request.url, env.values));
        // Environment credentials are for its own host only.
        if (!env.baseUrl || new URL(url).origin !== new URL(env.baseUrl).origin) inherited = [];
      } else {
        const path = resolve(test.request.path!, env.values);
        url = httpUrl(base() + (path.startsWith("/") ? path : `/${path}`));
        // Likewise when the suite overrides the environment's base URL.
        if (env.baseUrl && new URL(url).origin !== new URL(env.baseUrl).origin) inherited = [];
      }
      for (let i = 0; i < (test.repeat ?? 1); i++) {
        prepared.push({
          name: (test.repeat ?? 1) > 1 ? `${test.name} (${i + 1} of ${test.repeat})` : test.name,
          method: test.request.method.toUpperCase(), url, headers: merge(json, inherited, own), body, expect: test.expect ?? {},
        });
      }
    } catch (e) {
      if (e instanceof CliError) throw e;
      throw usage(`Test "${test.name}": ${(e as Error).message}`);
    }
  }
  if (suite.recordedSession) {
    if (!allowReplay) throw new CliError("This suite replays recorded traffic. Add --allow-replay to confirm.", EXIT.usage, "CONFIRMATION_REQUIRED");
    const path = resolvePath(dirname(suitePath), suite.recordedSession);
    const session = (await readJson(path, "recorded session")) as SessionFile;
    if (session?.format !== "mockbox-session/1" || !Array.isArray(session.entries)) throw usage("recordedSession must be an exported MockBox session.");
    const origin = base();
    for (const [i, entry] of session.entries.entries()) {
      const search = new URLSearchParams();
      for (const [name, list] of Object.entries(entry.queryParameters ?? {})) for (const v of list) if (v !== REDACTED) search.append(name, v);
      const headers = Object.entries(entry.requestHeaders ?? {})
        .filter(([n]) => !SKIPPED.test(n))
        .flatMap(([n, list]) => list.filter((v) => v !== REDACTED).map((v): [string, string] => [n, v]));
      const query = search.toString();
      prepared.push({
        name: `recorded ${i + 1}: ${entry.method} ${entry.path}`,
        method: entry.method,
        url: httpUrl(origin + entry.path + (query ? `?${query}` : "")),
        headers: merge(headers, env.headers),
        body: entry.requestBody ?? undefined,
        expect: { status: entry.responseStatus },
      });
    }
  }
  return prepared;
}

function lookup(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((node, key) => (typeof node === "object" && node !== null && Object.hasOwn(node, key) ? (node as Record<string, unknown>)[key] : undefined), value);
}

const canonical = (value: unknown): string => JSON.stringify(value, (_key, v) =>
  isObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v) ?? "undefined";

export async function execute(test: Prepared, env: RunEnvironment, timeoutMs: number): Promise<Result> {
  const started = performance.now();
  const failures: string[] = [];
  let status: number | null = null;
  let body = "";
  let responseHeaders: Headers | undefined;
  try {
    const response = await fetch(test.url, {
      method: test.method, headers: test.headers, redirect: "manual", signal: AbortSignal.timeout(timeoutMs),
      body: test.method === "GET" || test.method === "HEAD" ? undefined : test.body,
    });
    status = response.status;
    responseHeaders = response.headers;
    body = await response.text();
  } catch (e) {
    const error = e as Error & { cause?: { code?: string } };
    failures.push(error.name === "TimeoutError" ? `No response within ${timeoutMs} ms` : `Request failed: ${error.cause?.code ?? error.name}`);
  }
  const durationMs = Math.round(performance.now() - started);
  if (status !== null) {
    const expect = test.expect;
    if (expect.status !== undefined) { if (status !== expect.status) failures.push(`Expected status ${expect.status}, got ${status}`); }
    else if (status < 200 || status >= 400) failures.push(`Expected a successful status, got ${status}`);
    if (expect.maxDurationMs !== undefined && durationMs > expect.maxDurationMs) failures.push(`Took ${durationMs} ms, more than ${expect.maxDurationMs} ms`);
    if (expect.bodyContains !== undefined && !body.includes(expect.bodyContains)) failures.push(`Body does not contain "${expect.bodyContains}"`);
    for (const [name, wanted] of Object.entries(expect.headers ?? {})) {
      const actual = responseHeaders?.get(name);
      if (actual !== wanted) failures.push(`Header ${name}: expected "${wanted}", got ${actual === null ? "nothing" : `"${actual}"`}`);
    }
    if (expect.jsonEquals) {
      let json: unknown;
      let parsed = true;
      try { json = JSON.parse(body); } catch { parsed = false; failures.push("Body is not JSON"); }
      if (parsed) for (const [path, wanted] of Object.entries(expect.jsonEquals)) {
        const actual = lookup(json, path);
        if (canonical(actual) !== canonical(wanted)) failures.push(`${path}: expected ${canonical(wanted)}, got ${canonical(actual).slice(0, 200)}`);
      }
    }
  }
  return { name: mask(test.name, env.secrets), passed: failures.length === 0, status, durationMs, failures: failures.map((f) => mask(f, env.secrets)) };
}
