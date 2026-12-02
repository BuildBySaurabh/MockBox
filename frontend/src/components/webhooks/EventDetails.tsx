import { Download, RotateCw, Terminal, Trash2 } from "lucide-react";
import { useState } from "react";
import { MethodBadge, StatusBadge } from "@/components/Badges";
import { CodeBlock } from "@/components/CodeBlock";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { LargeText } from "@/components/JsonViewer";
import { KeyValueTable } from "@/components/KeyValueTable";
import { PayloadViewer } from "@/components/PayloadViewer";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/tabs";
import { formatBytes, outcomeLabel } from "@/components/webhooks/Badges";
import { CurlDialog } from "@/components/webhooks/CurlDialog";
import { ReplayDialog } from "@/components/webhooks/ReplayDialog";
import { flattenValues } from "@/components/webhooks/ReplayResult";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/hooks/useToast";
import { webhookApi } from "@/services/webhookApi";
import type { EventDetail } from "@/types/webhooks";
import { saveFile } from "@/utils/download";
import { displayBody, formatDuration, formatTimestamp } from "@/utils/format";

function Details({ event, onDeleted }: { event: EventDetail; onDeleted: () => void }) {
  const { summary } = event;
  const [replaying, setReplaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();
  const headers = flattenValues(event.headers);

  const download = () => webhookApi.eventBody(summary.id)
    .then((blob) => saveFile(`webhook-event-${summary.id}-body.bin`, blob), (e: Error) => toast(e.message, "bad"));
  const remove = () => webhookApi.removeEvent(summary.id)
    .then(() => { toast("Event deleted"); onDeleted(); }, (e: Error) => toast(e.message, "bad"))
    .finally(() => setDeleting(false));

  return (
    <>
      <div className="space-y-2 px-4 py-3">
        <div className="flex items-center gap-2">
          <MethodBadge method={summary.method} className="w-auto" />
          <h2 className="min-w-0 flex-1 truncate font-semibold">Event {summary.id}, {summary.endpointName}</h2>
          <StatusBadge status={summary.responseStatus} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" disabled={summary.outcome !== "RECEIVED"} title={summary.outcome === "RECEIVED" ? undefined : "Rejected requests cannot be replayed"} onClick={() => setReplaying(true)}><RotateCw className="size-3.5" /> Replay</Button>
          <Button size="sm" onClick={() => setExporting(true)}><Terminal className="size-3.5" /> Export as cURL</Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}><Trash2 className="size-3.5" /> Delete</Button>
        </div>
      </div>
      <Tabs tabs={[
        { id: "overview", label: "Overview", content: (
          <div className="space-y-3">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 break-all font-mono text-xs">{event.requestUrl}</p>
              <CopyButton text={event.requestUrl} label="Copy URL" />
            </div>
            <KeyValueTable empty="" rows={[
              ["Processing", outcomeLabel(summary.outcome)],
              ["Response status", String(summary.responseStatus)],
              ["Duration", formatDuration(summary.durationMs)],
              ["Received", formatTimestamp(summary.receivedAt)],
              ["Content type", summary.contentType ?? "Not provided"],
              ["Body size", formatBytes(summary.bodySize)],
              ["Source IP", event.sourceIp ?? "Not available"],
            ]} />
            <p className="text-xs text-muted">Behind a proxy or Docker, the source IP is the proxy's address.</p>
          </div>
        ) },
        { id: "headers", label: "Headers", content: (
          <div className="space-y-2">
            <div className="flex justify-end"><CopyButton text={headers.map(([k, v]) => `${k}: ${v}`).join("\n")} label="Copy headers" /></div>
            <KeyValueTable rows={headers} empty="No headers." />
          </div>
        ) },
        { id: "query", label: "Query Parameters", content: <KeyValueTable rows={flattenValues(event.queryParameters)} empty="This request had no query parameters." /> },
        { id: "body", label: "Request Body", content: (
          <div className="space-y-2">
            {event.body.base64 && <div className="flex justify-end"><Button size="sm" onClick={download}><Download className="size-3.5" /> Download raw body</Button></div>}
            <PayloadViewer body={event.body} contentType={summary.contentType} empty="This request had no body." />
          </div>
        ) },
        { id: "raw", label: "Raw Request", content: (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">Rebuilt from stored data. Header order and casing may differ from what was sent.</p>
              <CopyButton text={event.rawRequest} label="Copy request" />
            </div>
            <div className="rounded-md border border-line bg-bg"><LargeText text={event.rawRequest} /></div>
          </div>
        ) },
        { id: "response", label: "Response", content: (
          <CodeBlock title={`MockBox replied ${summary.responseStatus}`} text={displayBody(event.responseBody)} empty="No response body." />
        ) },
      ]} />
      <ReplayDialog event={replaying ? event : null} onClose={() => setReplaying(false)} />
      <CurlDialog eventId={exporting ? summary.id : null} onClose={() => setExporting(false)} />
      <ConfirmDialog open={deleting} title="Delete this event?" message="The captured request is permanently removed. Replay records are kept."
        confirmLabel="Delete event" onConfirm={remove} onClose={() => setDeleting(false)} />
    </>
  );
}

export function EventDetails({ id, onDeleted }: { id: number; onDeleted: () => void }) {
  const { data, error, reload } = useAsync(() => webhookApi.event(id), `event-${id}`);
  if (error) return <div className="p-3"><ErrorState error={error} onRetry={reload} /></div>;
  if (!data) return <Skeleton rows={8} />;
  return <Details event={data} onDeleted={onDeleted} />;
}
