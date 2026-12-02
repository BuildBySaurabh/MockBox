const MAX_MATCHES = 500;

export const childPath = (parent: string, key: string) => `${parent}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;

/** Paths of matching keys or primitive values, plus every ancestor that must be open to see them. */
export function searchJson(root: unknown, text: string) {
  const matches = new Set<string>();
  const open = new Set<string>();
  const needle = text.trim().toLowerCase();
  if (!needle) return { matches, open, capped: false };
  const stack: { value: unknown; key: string; path: string; parents: string[] }[] =
    [{ value: root, key: "", path: "", parents: [] }];
  while (stack.length && matches.size < MAX_MATCHES) {
    const { value, key, path, parents } = stack.pop()!;
    const isObject = typeof value === "object" && value !== null;
    if (key.toLowerCase().includes(needle) || (!isObject && String(value).toLowerCase().includes(needle))) {
      matches.add(path);
      parents.forEach((p) => open.add(p));
    }
    if (isObject) {
      const entries = Object.entries(value);
      const next = [...parents, path];
      for (let i = entries.length - 1; i >= 0; i--) {
        const [k, v] = entries[i]!;
        stack.push({ value: v, key: Array.isArray(value) ? "" : k, path: childPath(path, k), parents: next });
      }
    }
  }
  return { matches, open, capped: matches.size >= MAX_MATCHES };
}
