import { Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { CopyButton } from "@/components/CopyButton";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WebhookStatusBadge } from "@/components/webhooks/Badges";
import { useAsync } from "@/hooks/useAsync";
import { webhookApi } from "@/services/webhookApi";
import { formatTimestamp } from "@/utils/format";

export function WebhookEndpointsPage() {
  const { data, error, loading, reload } = useAsync(webhookApi.endpoints, "webhook-endpoints");
  const [filter, setFilter] = useState("");
  const visible = (data ?? []).filter((e) => `${e.name} ${e.description ?? ""}`.toLowerCase().includes(filter.toLowerCase()));
  const create = <Button asChild variant="primary"><Link to="/webhooks/endpoints/new"><Plus className="size-3.5" /> New webhook</Link></Button>;
  return (
    <>
      <PageHeader title="Webhook endpoints" actions={<><Button onClick={reload} disabled={loading}><RefreshCw className="size-3.5" /> Refresh</Button>{create}</>} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data?.length === 0 && <Panel><EmptyState title="No webhook endpoints yet" action={create}>Each endpoint gets its own hard-to-guess URL.</EmptyState></Panel>}
      {!!data?.length && (
        <>
          <Input aria-label="Filter webhook endpoints" placeholder="Filter by name or description" className="mb-3 max-w-sm" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <Panel>
            {visible.length === 0 ? <EmptyState title="No endpoints match this filter" /> : (
              <ul className="divide-y divide-line">
                {visible.map((e) => (
                  <li key={e.id} className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/webhooks/endpoints/${e.id}`} className="font-medium hover:underline">{e.name}</Link>
                      <WebhookStatusBadge status={e.status} />
                      <span className="ml-auto text-xs text-muted">{e.eventCount} events</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{e.url}</code>
                      <CopyButton text={e.url} label="Copy URL" />
                    </div>
                    <p className="text-xs text-muted">
                      {e.allowedMethods.join(", ")}. Created {formatTimestamp(e.createdAt)}. {e.lastReceivedAt ? `Last received ${formatTimestamp(e.lastReceivedAt)}.` : "No requests yet."}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
    </>
  );
}
