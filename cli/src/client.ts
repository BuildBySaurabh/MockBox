import type { Config } from "./config.js";
import { CliError, EXIT } from "./errors.js";

export class Client {
  private readonly config: Config;
  constructor(config: Config) { this.config = config; }

  get server() { return this.config.server; }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (this.config.token) headers["X-MockBox-Token"] = this.config.token;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      // Redirects are refused so the token cannot be forwarded to another host.
      response = await fetch(this.config.server + path, {
        method, headers, redirect: "error", signal: AbortSignal.timeout(90_000),
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new CliError(`Cannot reach MockBox at ${this.config.server}. Is the backend running?`, EXIT.connection, "CONNECTION");
    }
    const text = await response.text();
    let parsed: unknown;
    try { parsed = text ? JSON.parse(text) : undefined; } catch { parsed = undefined; }
    if (!response.ok) {
      const error = parsed as { message?: string; code?: string; details?: { field: string; message: string }[] } | undefined;
      if (response.status === 401) {
        throw new CliError('The server rejected the access token. Run "mockbox login --token <token>" or set MOCKBOX_TOKEN.', EXIT.usage, "UNAUTHORIZED");
      }
      const details = error?.details?.map((d) => `\n  ${d.field}: ${d.message}`).join("") ?? "";
      throw new CliError((error?.message ?? `The server returned HTTP ${response.status}.`) + details, EXIT.failed, error?.code ?? "HTTP_ERROR");
    }
    if (text && parsed === undefined) {
      throw new CliError(`${this.config.server} did not answer with JSON. Is it a MockBox server?`, EXIT.connection, "NOT_MOCKBOX");
    }
    return parsed as T;
  }

  get<T>(path: string) { return this.request<T>("GET", path); }
}

export function query(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text ? `?${text}` : "";
}
