const REFERENCE = /\{\{\s*([A-Za-z_][A-Za-z0-9_.-]{0,63})\s*}}/g;

/** Replaces {{name}}. Values are not expanded again, and a missing name is an error. */
export function resolve(template: string, values: Map<string, string>): string {
  const missing = new Set<string>();
  const result = template.replace(REFERENCE, (match, name: string) => {
    const value = values.get(name);
    if (value === undefined) { missing.add(name); return match; }
    return value;
  });
  if (missing.size) throw new Error(`Undefined variable: ${[...missing].join(", ")}`);
  return result;
}
