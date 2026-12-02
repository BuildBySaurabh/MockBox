import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { CliError, EXIT, usage } from "./errors.js";

export interface Config { server: string; token?: string }

export const configPath = (env: NodeJS.ProcessEnv) =>
  env.MOCKBOX_CONFIG || join(env.MOCKBOX_HOME || join(homedir(), ".mockbox"), "config.json");

export function normalizeServer(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw usage(`"${value}" is not a valid server URL.`); }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw usage("The server URL must be http or https, without credentials, query or fragment.");
  }
  return url.href.replace(/\/+$/, "");
}

export async function readConfig(env: NodeJS.ProcessEnv): Promise<Partial<Config>> {
  let text: string;
  try { text = await readFile(configPath(env), "utf8"); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw new CliError(`Cannot read ${configPath(env)}.`, EXIT.usage, "CONFIG");
  }
  try { return JSON.parse(text) as Partial<Config>; }
  catch { throw new CliError(`${configPath(env)} is not valid JSON. Run "mockbox logout" and log in again.`, EXIT.usage, "CONFIG"); }
}

export async function writeConfig(env: NodeJS.ProcessEnv, config: Config): Promise<string> {
  const path = configPath(env);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
  // writeFile only applies the mode to new files. Windows ignores it.
  await chmod(path, 0o600);
  return path;
}

export const removeConfig = (env: NodeJS.ProcessEnv) => rm(configPath(env), { force: true });

/** Options win over environment variables, which win over the saved file. */
export async function connection(env: NodeJS.ProcessEnv, server?: string, token?: string): Promise<Config> {
  const saved = await readConfig(env);
  const chosen = server || env.MOCKBOX_SERVER || saved.server || "http://localhost:8080";
  const normalized = normalizeServer(chosen);
  // A saved token is only sent to the server it was saved for.
  const savedToken = saved.server === normalized ? saved.token : undefined;
  return { server: normalized, token: token || env.MOCKBOX_TOKEN || savedToken };
}
