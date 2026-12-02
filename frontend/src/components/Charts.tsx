import { useState } from "react";
import { cn } from "@/utils/cn";

export interface Point { label: string; value: number; detail: string }

/** One series of columns on a single axis. Values are also available as a table. */
export function ColumnChart({ title, points, tone = "bg-info", format = String }: { title: string; points: Point[]; tone?: string; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(0, ...points.map((p) => p.value));
  const shown = hover === null ? undefined : points[hover];
  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <button type="button" className="text-xs text-muted underline" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</button>
      </figcaption>
      {table ? (
        <div className="mt-2 max-h-40 overflow-y-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">{title}</caption>
            <tbody>{points.map((p) => <tr key={p.label} className="border-b border-line"><th scope="row" className="py-1 text-left font-normal text-muted">{p.label}</th><td className="text-right">{p.detail}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          <p className="mt-1 min-h-5 text-xs text-muted">{shown ? `${shown.label}: ${shown.detail}` : max === 0 ? "Nothing in this period" : `Highest: ${format(max)}`}</p>
          <div role="img" aria-label={`${title}. ${max === 0 ? "No data" : `Highest value ${format(max)}`}. Use Show table for every value.`}
            className="flex h-24 items-end gap-0.5 border-b border-line-strong" onMouseLeave={() => setHover(null)}>
            {points.map((p, i) => (
              <div key={p.label} className="flex h-full min-w-0 flex-1 items-end" title={`${p.label}: ${p.detail}`} onMouseEnter={() => setHover(i)}>
                <div className={cn("w-full rounded-t", tone, hover !== null && hover !== i && "opacity-50")} style={{ height: p.value === 0 ? 0 : `${Math.max(3, (p.value / max) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-xs text-muted"><span>{points[0]?.label}</span><span>{points[points.length - 1]?.label}</span></div>
        </>
      )}
    </figure>
  );
}

/** Labelled horizontal bars; the number is written beside every bar. */
export function BarList({ title, rows, empty }: { title: string; rows: { label: string; value: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="min-w-0">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {rows.every((r) => r.value === 0) ? <p className="text-xs text-muted">{empty}</p> : (
        <ul className="space-y-1.5 text-xs">
          {rows.map((r) => (
            <li key={r.label} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-2">
              <span className="truncate">{r.label}</span>
              <span aria-hidden className="h-2.5"><span className="block h-full rounded-r bg-info" style={{ width: `${(r.value / max) * 100}%` }} /></span>
              <span className="text-right font-mono">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
