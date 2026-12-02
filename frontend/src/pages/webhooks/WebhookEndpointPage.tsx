import { Activity, Pencil, Power, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CodeBlock } from "@/components/CodeBlock";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { KeyValueTable } from "@/components/KeyValueTable";
import { Panel, PageHeader } from "@/components/Panel";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { WebhookStatusBadge } from "@/components/webhooks/Badges";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/hooks/useToast";
import { webhookApi } from "@/services/webhookApi";
import { formatTimestamp } from "@/utils/format";

export function WebhookEndpointPage() {
  const id = Number(useParams().id);
  const { data: e, error, reload } = useAsync(() => webhookApi.endpoint(id), `webhook-${id}`);
  const [confirm, setConfirm] = useState<"delete" | "clear" | null>(null);
  const navigate = useNavigate();
  const toast = useToast();
  const run = async (action: () => Promise<unknown>, done: string, after: () => void = reload) => {
    try { await action(); toast(done); after(); } catch (err) { toast((err as Error).message, "bad"); }
    setConfirm(null);
  };
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!e) return <Panel><Skeleton rows={8} /></Panel>;
  const method = e.allowedMethods.includes("POST") ? "POST" : e.allowedMethods[0];
  const example = `curl -i -X ${method} '${e.url}'${method === "GET" ? "" : ` \\\n  -H 'Content-Type: application/json' \\\n  -d '{"event":"payment.success"}'`}${e.hasSecret ? " \\\n  -H 'X-Webhook-Secret: YOUR_SECRET'" : ""}`;
  return (
    <>
      <PageHeader title={e.name} description={e.description ?? undefined} actions={<>
        <Button asChild><Link to={`/webhooks/events?endpointId=${e.id}`}><Activity className="size-3.5" /> View events</Link></Button>
        <Button asChild><Link to={`/webhooks/endpoints/${e.id}/edit`}><Pencil className="size-3.5" /> Edit</Link></Button>
        <Button onClick={() => run(() => webhookApi.toggle(e.id), e.enabled ? "Endpoint disabled" : "Endpoint enabled")}><Power className="size-3.5" /> {e.enabled ? "Disable" : "Enable"}</Button>
        <Button variant="danger" onClick={() => setConfirm("delete")}><Trash2 className="size-3.5" /> Delete</Button>
      </>} />
      <div className="max-w-3xl space-y-4">
        <Panel className="space-y-2 p-4">
          <div className="flex items-center gap-2"><h2 className="font-semibold">Webhook URL</h2><WebhookStatusBadge status={e.status} /></div>
          <div className="flex items-center gap-2 rounded-md border border-line-strong bg-bg py-1 pl-3 pr-1">
            <code className="min-w-0 flex-1 break-all font-mono text-[13px]">{e.url}</code>
            <CopyButton text={e.url} label="Copy URL" />
          </div>
          <p className="text-xs text-muted">Anyone with this URL can send requests to it{e.hasSecret ? " if they also know the secret" : ""}. Services on the internet cannot reach a localhost address without a tunnel or a deployed server.</p>
        </Panel>
        <Panel className="p-4">
          <KeyValueTable empty="" rows={[
            ["Allowed methods", e.allowedMethods.join(", ")],
            ["Secret", e.hasSecret ? "Required" : "Not required"],
            ["Expires", e.expiresAt ? formatTimestamp(e.expiresAt) : "Never"],
            ["Keeps", `Up to ${e.retentionMaxEvents} events${e.retentionDays ? `, for up to ${e.retentionDays} days` : ""}`],
            ["Events stored", `${e.eventCount} (${e.failedCount} failed)`],
            ["Created", formatTimestamp(e.createdAt)],
            ["Last received", e.lastReceivedAt ? formatTimestamp(e.lastReceivedAt) : "Never"],
          ]} />
          <Button size="sm" variant="ghost" className="mt-2" disabled={!e.eventCount} onClick={() => setConfirm("clear")}>Clear stored events</Button>
        </Panel>
        <CodeBlock title="Send a test request (bash)" text={example} />
      </div>
      <ConfirmDialog open={confirm === "delete"} title="Delete this webhook?" message="The URL stops working. Its events and replay history are permanently deleted."
        confirmLabel="Delete webhook" onClose={() => setConfirm(null)}
        onConfirm={() => run(() => webhookApi.remove(e.id), "Webhook deleted", () => navigate("/webhooks/endpoints"))} />
      <ConfirmDialog open={confirm === "clear"} title="Clear stored events?" message="All events for this endpoint are permanently deleted."
        confirmLabel="Delete events" onClose={() => setConfirm(null)}
        onConfirm={() => run(() => webhookApi.clearEvents(String(e.id)), "Events cleared")} />
    </>
  );
}
