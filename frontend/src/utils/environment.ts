import type { Environment, EnvironmentInput, EnvAuth, Variable } from "@/types/advanced";

export const isSensitiveName = (name: string) => /authorization|cookie|token|secret|password|passwd|api[-_]?key|credential|signature/i.test(name);

export const blankEnvironment = (baseUrl = "", name = ""): EnvironmentInput => ({
  name, type: "DEVELOPMENT", baseUrl, variables: [], defaultHeaders: [],
  auth: { type: "NONE", username: null, secret: null, headerName: null },
});

export const toInput = (e: Environment): EnvironmentInput => ({
  name: e.name, type: e.type, baseUrl: e.baseUrl,
  variables: e.variables.map((v) => ({ ...v, value: v.secret ? "" : v.value })),
  defaultHeaders: e.defaultHeaders, auth: e.auth,
});

export type EnvErrors = Partial<Record<"name" | "baseUrl" | "variables" | "defaultHeaders" | "auth", string>>;

const NAME = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/;
const REFERENCE = /^\{\{\s*[A-Za-z_][A-Za-z0-9_.-]{0,63}\s*}}$/;

/** The same checks the server makes, so most problems show before saving. */
export function checkEnvironment(input: EnvironmentInput): EnvErrors {
  const errors: EnvErrors = {};
  if (!input.name.trim()) errors.name = "Enter a name.";
  const base = input.baseUrl.trim();
  if (!base.startsWith("{{")) {
    let ok = false;
    try {
      const url = new URL(base.replace(/\{\{[^{}]*}}/g, "x"));
      ok = /^https?:$/.test(url.protocol) && !url.username && !url.password && !url.search && !url.hash;
    } catch { ok = false; }
    if (!ok) errors.baseUrl = "Enter an http or https URL without credentials, query or fragment.";
  }
  const seen = new Set<string>();
  for (const v of input.variables) {
    if (!NAME.test(v.key)) errors.variables = `"${v.key}" is not a valid name. Use letters, digits, dot, dash or underscore.`;
    else if (seen.has(v.key)) errors.variables = `"${v.key}" is listed twice.`;
    else if (!v.secret && isSensitiveName(v.key)) errors.variables = `"${v.key}" looks sensitive. Mark it as secret.`;
    else if (v.secret && !v.value && !v.hasValue) errors.variables = `Enter a value for "${v.key}".`;
    seen.add(v.key);
  }
  for (const h of input.defaultHeaders) {
    if (!h.name.trim()) errors.defaultHeaders = "Every header needs a name.";
    else if (isSensitiveName(h.name) && !h.value.includes("{{")) errors.defaultHeaders = `Store the value of "${h.name}" in a secret variable and write {{name}} here.`;
  }
  if (input.auth.type !== "NONE" && !REFERENCE.test(input.auth.secret ?? "")) {
    errors.auth = "Enter a secret variable reference such as {{api_token}}.";
  }
  return errors;
}

export const cleanAuth = (auth: EnvAuth): EnvAuth => ({
  type: auth.type,
  username: auth.type === "BASIC" ? auth.username : null,
  secret: auth.type === "NONE" ? null : auth.secret,
  headerName: auth.type === "API_KEY" ? auth.headerName : null,
});

export const newVariable = (): Variable => ({ key: "", value: "", secret: false, hasValue: false });
