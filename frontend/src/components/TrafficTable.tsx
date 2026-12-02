import { Link } from "react-router-dom";
import { MethodBadge, StatusBadge } from "@/components/Badges";
import { Button } from "@/components/ui/button";
import type { RequestSummary } from "@/types/api";
import { formatDuration, formatTimestamp } from "@/utils/format";

export function TrafficTable({ requests }: { requests: RequestSummary[] }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left">
        <thead className="text-xs text-muted">
          <tr className="border-b border-line">
            {["Method", "Endpoint", "Status", "Response time", "Timestamp"].map((h) => (
              <th key={h} className="px-3 py-2 font-medium">{h}</th>
            ))}
            <th className="px-3 py-2"><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {requests.map((r) => (
            <tr key={r.id} className="border-b border-line last:border-0 hover:bg-raised/60">
              <td className="px-3 py-1.5"><MethodBadge method={r.method} /></td>
              <td className="max-w-xs truncate px-3 py-1.5 font-mono text-xs" title={r.path}>{r.path}</td>
              <td className="px-3 py-1.5"><StatusBadge status={r.responseStatus} /></td>
              <td className="px-3 py-1.5 tabular-nums">{formatDuration(r.responseTimeMs)}</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-muted">{formatTimestamp(r.createdAt)}</td>
              <td className="px-3 py-1 text-right">
                <Button asChild size="sm" variant="ghost">
                  <Link to={`/requests?selected=${r.id}`} aria-label={`Inspect ${r.method} ${r.path}`}>Inspect</Link>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
