import { Plus, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { TrafficTable } from "@/components/TrafficTable";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { api } from "@/services/api";
import { cn } from "@/utils/cn";
import { formatDuration } from "@/utils/format";

const load = async () => {
  const [stats, recent] = await Promise.all([api.stats(), api.listRequests({ size: 10 })]);
  return { stats, recent: recent.items };
};

export function OverviewPage() {
  const { data, error, loading, reload } = useAsync(load, "overview");
  const stats = data?.stats;
  const cells = stats && [
    { label: "Mock endpoints", value: stats.totalEndpoints, note: `${stats.activeEndpoints} active` },
    { label: "Captured requests", value: stats.totalRequests,
      note: stats.totalRequests ? `${formatDuration(stats.averageResponseTimeMs)} average` : "none yet" },
    { label: "Successful", value: stats.successfulRequests, note: "status below 400", tone: "text-ok" },
    { label: "Failed", value: stats.failedRequests, note: "status 400 and above", tone: stats.failedRequests ? "text-bad" : "" },
  ];

  return (
    <>
      <PageHeader title="Overview" actions={
        <>
          <Button onClick={reload} disabled={loading}>
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Refresh
          </Button>
          <Button asChild variant="primary">
            <Link to="/endpoints/new"><Plus className="size-3.5" /> Quick create endpoint</Link>
          </Button>
        </>
      } />
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {!data && !error && <Panel><Skeleton rows={6} /></Panel>}
      {cells && (
        <>
          <Panel className="mb-4 grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-4">
            {cells.map((c) => (
              <dl key={c.label} className="bg-panel px-4 py-3">
                <dt className="text-xs text-muted">{c.label}</dt>
                <dd className={cn("text-2xl font-semibold tabular-nums", c.tone)}>{c.value}</dd>
                <dd className="text-xs text-muted">{c.note}</dd>
              </dl>
            ))}
          </Panel>
          <Panel>
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <h2 className="font-semibold">Recent HTTP traffic</h2>
              <Link to="/requests" className="text-xs text-muted hover:text-fg">View all requests</Link>
            </div>
            {data.recent.length ? <TrafficTable requests={data.recent} /> : (
              <EmptyState title="No traffic yet">
                Create a mock endpoint, then press Test or call its URL from your application.
              </EmptyState>
            )}
          </Panel>
        </>
      )}
    </>
  );
}
