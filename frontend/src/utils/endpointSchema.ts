import { z } from "zod";
import { HTTP_METHODS, type EndpointInput, type MockEndpoint } from "@/types/api";
import { jsonProblem } from "@/utils/format";
import { BODYLESS_STATUSES } from "@/utils/status";

// Mirrors the backend rules so users see problems early. The server remains authoritative.
const SEGMENT = /^[A-Za-z0-9._~!$&'()+,;=:@-]+$/;
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/;
const HEADER_VALUE = /^[\t\x20-\x7E]*$/;
const BLOCKED_HEADERS = new Set([
  "connection", "content-length", "host", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade", "set-cookie", "clear-site-data",
  "strict-transport-security", "content-security-policy", "x-content-type-options",
]);

export const normalizePath = (path: string) => {
  const trimmed = path.trim();
  return trimmed.length > 1 && trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
};

export function pathProblem(raw: string): string | null {
  const path = normalizePath(raw);
  if (!path.startsWith("/")) return "Path must start with '/'.";
  if (path === "/") return "Path must contain at least one segment.";
  if (path.length > 512) return "Path must be at most 512 characters.";
  const segments = path.slice(1).split("/");
  if (segments.some((s) => s === "")) return "Path must not contain empty segments.";
  if (segments.some((s) => s === "." || s === "..")) return "Path must not contain '.' or '..' segments.";
  if (!segments.every((s) => SEGMENT.test(s))) {
    return "Unsupported characters. No query strings, wildcards, spaces, '%' or {variables}.";
  }
  if (segments[0]!.toLowerCase() === "mock") return "Leave out /mock. MockBox adds it for you.";
  return null;
}

export const endpointSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name.").max(100, "Use 100 characters or fewer."),
    method: z.enum(HTTP_METHODS),
    path: z.string().superRefine((value, ctx) => {
      const problem = pathProblem(value);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
    statusCode: z.number().int().min(200).max(599),
    description: z.string().max(1000, "Use 1000 characters or fewer."),
    enabled: z.boolean(),
    headers: z.array(z.object({ name: z.string(), value: z.string() })).max(50, "At most 50 headers."),
    responseBody: z.string().max(262144, "The body is larger than 256 KB."),
  })
  .superRefine((form, ctx) => {
    if (form.responseBody.trim()) {
      if (BODYLESS_STATUSES.includes(form.statusCode)) {
        ctx.addIssue({ code: "custom", path: ["responseBody"], message: `Status ${form.statusCode} cannot have a body. Clear it or change the status.` });
      } else if (jsonProblem(form.responseBody)) {
        ctx.addIssue({ code: "custom", path: ["responseBody"], message: `Invalid JSON: ${jsonProblem(form.responseBody)}` });
      }
    }
    const seen = new Set<string>();
    form.headers.forEach((header, index) => {
      const name = header.name.trim();
      if (!name && !header.value) return;
      const lower = name.toLowerCase();
      const issue = (field: "name" | "value", message: string) =>
        ctx.addIssue({ code: "custom", path: ["headers", index, field], message });
      if (!HEADER_NAME.test(name)) issue("name", "Invalid header name.");
      else if (BLOCKED_HEADERS.has(lower) || lower.startsWith("access-control-")) issue("name", "MockBox manages this header.");
      else if (seen.has(lower)) issue("name", "Duplicate header.");
      seen.add(lower);
      if (!HEADER_VALUE.test(header.value)) issue("value", "Use printable ASCII only.");
    });
  });

export type EndpointForm = z.infer<typeof endpointSchema>;

export const emptyForm: EndpointForm = {
  name: "", method: "GET", path: "", statusCode: 200, description: "", enabled: true,
  headers: [], responseBody: '{\n  "success": true\n}',
};

export const toForm = (e: MockEndpoint): EndpointForm => ({
  name: e.name,
  method: e.method,
  path: e.path,
  statusCode: e.statusCode,
  description: e.description ?? "",
  enabled: e.enabled,
  headers: Object.entries(e.responseHeaders).map(([name, value]) => ({ name, value })),
  responseBody: e.responseBody ?? "",
});

export const toInput = (form: EndpointForm): EndpointInput => ({
  name: form.name.trim(),
  method: form.method,
  path: normalizePath(form.path),
  statusCode: form.statusCode,
  description: form.description.trim() || null,
  enabled: form.enabled,
  responseHeaders: Object.fromEntries(
    form.headers.filter((h) => h.name.trim()).map((h) => [h.name.trim(), h.value]),
  ),
  responseBody: form.responseBody.trim() ? form.responseBody : null,
});
