/** A calendar day in the viewer's time zone as an inclusive-exclusive UTC range. */
export function dayRange(date: string): { from?: string; to?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return {};
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const from = new Date(year, month - 1, day);
  const to = new Date(year, month - 1, day + 1);
  if (Number.isNaN(from.getTime()) || year < 1970) return {};
  return { from: from.toISOString(), to: to.toISOString() };
}

/** Today's date in the viewer's time zone, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  return `${localToday(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
