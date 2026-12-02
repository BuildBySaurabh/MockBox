import { Plus, RefreshCw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { WebhookStatusBadge } from "@/components/webhooks/Badges";
import { EventList } from "@/components/webhooks/EventList";
import { useAsync } from "@/hooks/useAsync";
import { webhookApi } from "@/services/webhookApi";
import { cn } from "@/utils/cn";
import { localToday } from "@/utils/dates";
import { formatTimestamp } from "@/utils/format";

const load = () => {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return webhookApi.stats(midnight.toISOString());
};

export function WebhookDashboardPage() {
  const { data, error, loading, reload } = useAsync(load, "webhook-stats");
  const navigate = useNavigate();
  const busiest = Math.max(1, ...(data?.activity.map((a) => a.events) ?? []));
  const cells = data && [
    { label: "Webhook endpoints", value: data.totalEndpoints, to: "/webhooks/endpoints" },
    { label: "Events stored", value: data.totalEvents, to: "/webhooks/events" },
    { label: "Received today", value: data.eventsToday, to: `/webhooks/events?date=${localToday()}` },
    { label: "Successful", value: data.successful, to: "/webhooks/events?result=success", tone: "text-ok" },
    { label: "Failed", value: data.failed, to: "/webhooks/events?result=failed", tone: data.failed ? "text-bad" : "" },
  ];
  return (
    <>
      <PageHeader title="Webhook inspector" description="Counts cover events currently kept under each endpoint's retention settings."
        actions={<>
          <Button onClick={reload} disabled={loading}><RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Refresh</Button>
          <Button asChild variant="primary"><Link to="/webhooks/endpoints/new"><Plus className="size-3.5" /> New webhook</Link></Button>
        </>} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {!data && !error && <Panel><Skeleton rows={6} /></Panel>}
      {data && cells && (
        <>
          <Panel className="mb-4 grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-5">
            {cells.map((c) => (
              <Link key={c.label} to={c.to} className="bg-panel px-4 py-3 last:col-span-2 hover:bg-raised sm:last:col-span-1">
                <span className="block text-xs text-muted">{c.label}</span>
                <span className={cn("block text-2xl font-semibold tabular-nums", c.tone)}>{c.value}</span>
              </Link>
            ))}
          </Panel>
          {data.totalEndpoints === 0 ? (
            <Panel><EmptyState title="No webhook endpoints yet">Create one to get a URL that records every request sent to it.</EmptyState></Panel>
          ) : (
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <Panel className="overflow-hidden">
                <h2 className="border-b border-line px-3 py-2 font-semibold">Recent events</h2>
                {data.recentEvents.length
                  ? <EventList events={data.recentEvents} onSelect={(id) => navigate(`/webhooks/events?selected=${id}`)} />
                  : <EmptyState title="Nothing received yet">Send a request to one of your webhook URLs.</EmptyState>}
              </Panel>
              <Panel>
                <h2 className="border-b border-line px-3 py-2 font-semibold">Endpoint activity</h2>
                <ul className="divide-y divide-line">
                  {data.activity.map((a) => (
                    <li key={a.endpointId}>
                      <Link to={`/webhooks/events?endpointId=${a.endpointId}`} className="block px-3 py-2 hover:bg-raised">
                        <span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{a.name}</span><WebhookStatusBadge status={a.status} /></span>
                        <span aria-hidden className="mt-1.5 flex h-1.5 overflow-hidden rounded bg-raised">
                          <span className="bg-ok" style={{ width: `${((a.events - a.failed) / busiest) * 100}%` }} />
                          <span className="bg-bad" style={{ width: `${(a.failed / busiest) * 100}%` }} />
                        </span>
                        <span className="mt-1 block text-xs text-muted">
                          {a.events} events, {a.failed} failed. {a.lastReceivedAt ? `Last received ${formatTimestamp(a.lastReceivedAt)}` : "Never received"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          )}
        </>
      )}
    </>
  );
}
