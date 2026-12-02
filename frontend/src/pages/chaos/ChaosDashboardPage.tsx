import { RefreshCw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ExecutionList } from "@/components/chaos/ExecutionList";
import { BarList, ColumnChart } from "@/components/Charts";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { usePoll } from "@/hooks/usePoll";
import { chaosApi } from "@/services/chaosApi";
import { FAULT_TYPES } from "@/types/chaos";
import { FAULT_LABELS, formatMs } from "@/utils/chaos";

export function ChaosDashboardPage() {
  const navigate = useNavigate();
  const { data, error, reload } = useAsync(chaosApi.stats, "chaos-stats");
  usePoll(reload, 10_000);
  const hour = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const timeline = data?.timeline ?? [];

  return (
    <>
      <PageHeader title="Chaos dashboard" description="What chaos rules have done to mock and webhook requests. Based on the newest 2,000 execution logs."
        actions={<><Button onClick={reload}><RefreshCw className="size-3.5" /> Refresh</Button><Button variant="primary" asChild><Link to="/chaos/rules/new">New rule</Link></Button></>} />
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
            {[
              ["Rules", data.totalRules], ["Active rules", data.activeRules], ["Requests affected", data.requestsAffected],
              ["Injected failures", data.failures], ["Average injected delay", formatMs(data.averageLatencyMs)], ["Rate limit events", data.rateLimitEvents],
            ].map(([label, value]) => (
              <div key={label} className="bg-panel p-3"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 text-xl font-semibold">{value}</dd></div>
            ))}
          </dl>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel className="p-4"><ColumnChart title="Requests affected, last 24 hours" points={timeline.map((b) => ({ label: hour(b.start), value: b.total, detail: `${b.total} affected` }))} /></Panel>
            <Panel className="p-4"><ColumnChart title="Failure share" tone="bg-bad" format={(n) => `${n}%`}
              points={timeline.map((b) => { const rate = b.total ? Math.round((b.failures / b.total) * 100) : 0; return { label: hour(b.start), value: rate, detail: b.total ? `${rate}% (${b.failures} of ${b.total} affected requests)` : "No affected requests" }; })} /></Panel>
            <Panel className="p-4"><ColumnChart title="Average injected delay" format={formatMs} points={timeline.map((b) => ({ label: hour(b.start), value: b.averageLatencyMs, detail: formatMs(b.averageLatencyMs) }))} /></Panel>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel className="p-4"><BarList title="Injected status codes" empty="No status codes injected yet." rows={Object.entries(data.byStatus).map(([label, value]) => ({ label: `HTTP ${label}`, value }))} /></Panel>
            <Panel className="p-4"><BarList title="By fault type" empty="No faults injected yet." rows={FAULT_TYPES.map((t) => ({ label: FAULT_LABELS[t], value: data.byFault[t] ?? 0 }))} /></Panel>
          </div>
          <Panel>
            <div className="flex items-center justify-between border-b border-line px-3 py-2"><h2 className="font-semibold">Recent activity</h2><Link className="text-xs underline" to="/chaos/logs">All execution logs</Link></div>
            {data.recent.length === 0
              ? <EmptyState title="No requests have been affected">Create a rule, activate it, turn on the global switch, then send a request to a mock endpoint.</EmptyState>
              : <ExecutionList items={data.recent} onSelect={(e) => navigate(`/chaos/logs?selected=${e.id}`)} />}
          </Panel>
        </div>
      )}
    </>
  );
}
