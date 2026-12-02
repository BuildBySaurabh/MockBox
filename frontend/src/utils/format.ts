export const MOCK_BASE_URL = (import.meta.env.VITE_PUBLIC_MOCK_BASE_URL || "http://localhost:8080")
  .replace(/\/$/, "");

export const mockUrl = (path: string) => `${MOCK_BASE_URL}/mock${path.startsWith("/") ? path : `/${path}`}`;

export const formatTimestamp = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });

export const formatDuration = (ms: number) => (ms < 1 ? "<1 ms" : `${Math.round(ms)} ms`);

/** Returns indented JSON, or the original text when it is not JSON. */
export function prettyJson(text: string): string {
  try { return JSON.stringify(JSON.parse(text), null, 2); } catch { return text; }
}

export function jsonProblem(text: string): string | null {
  if (!text.trim()) return null;
  try { JSON.parse(text); return null; } catch (error) { return (error as Error).message; }
}

/**
 * Reformats without parsing into JavaScript numbers, so large IDs keep every digit.
 * Call only with text that is already valid JSON.
 */
export function formatJsonLossless(text: string): string {
  let out = "";
  let depth = 0;
  let inString = false;
  const newline = () => "\n" + "  ".repeat(depth);
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (inString) {
      out += c;
      if (c === "\\") out += text[++i] ?? "";
      else if (c === '"') inString = false;
    } else if (c === '"') { inString = true; out += c; }
    else if (c === "{" || c === "[") {
      let j = i + 1;
      while (/\s/.test(text[j] ?? "")) j++;
      if (text[j] === (c === "{" ? "}" : "]")) { out += c + text[j]; i = j; }
      else { depth++; out += c + newline(); }
    } else if (c === "}" || c === "]") { depth--; out += newline() + c; }
    else if (c === ",") out += c + newline();
    else if (c === ":") out += ": ";
    else if (!/\s/.test(c)) out += c;
  }
  return out;
}

export function displayBody(text: string): string {
  return jsonProblem(text) === null ? formatJsonLossless(text) : text;
}

const shellQuote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;

export function curlCommand(method: string, url: string, body?: string): string {
  const parts = [`curl -i -X ${method} ${shellQuote(url)}`];
  if (body && method !== "GET") {
    parts.push("-H 'Content-Type: application/json'", `-d ${shellQuote(body)}`);
  }
  return parts.join(" \\\n  ");
}
