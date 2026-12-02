/** Control characters are removed so that captured traffic cannot send escape codes to the terminal. */
export const safe = (value: unknown) =>
  String(value ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "�");

export function table(headers: string[], rows: unknown[][]): string {
  if (rows.length === 0) return "Nothing to show.";
  const cells = [headers, ...rows.map((r) => r.map((c) => safe(c).replace(/[\n\t]/g, " ")))];
  const widths = headers.map((_, i) => Math.max(...cells.map((r) => (r[i] as string).length)));
  return cells.map((r) => r.map((c, i) => (c as string).padEnd(widths[i]!)).join("  ").trimEnd()).join("\n");
}
