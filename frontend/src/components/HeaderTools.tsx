import { Bell, Circle, Flame, Plus, Settings } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { environmentApi } from "@/services/advancedApi";
import { chaosApi } from "@/services/chaosApi";
import { webhookApi } from "@/services/webhookApi";
import { FAULT_LABELS } from "@/utils/chaos";
import { formatTimestamp } from "@/utils/format";

export function EnvironmentSelector() {
  const { environments, refresh } = useStatusBar();
  const toast = useToast();
  if (!environments) return null;
  const change = async (value: string) => {
    try {
      await environmentApi.activate(value ? Number(value) : null);
      toast(value ? "Environment changed" : "No environment is active");
      refresh();
    } catch (e) { toast((e as Error).message, "bad"); }
  };
  return (
    <Select aria-label="Active environment" className="h-7 w-auto max-w-44 text-xs" value={environments.activeId ?? ""} onChange={(e) => void change(e.target.value)}>
      <option value="">No environment</option>
      {environments.environments.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
    </Select>
  );
}

export function Indicators() {
  const { chaos, recording } = useStatusBar();
  return (
    <>
      {chaos?.masterEnabled && (
        <Link to="/chaos/controls" className="inline-flex items-center gap-1.5 rounded-md border border-bad/50 px-2 py-1 text-xs font-medium text-bad">
          <Flame className="size-3.5" /> Chaos on, {chaos.activeRules} active
        </Link>
      )}
      {recording && (
        <Link to="/traffic" className="inline-flex items-center gap-1.5 rounded-md border border-line-strong px-2 py-1 text-xs">
          <Circle className={`size-2.5 fill-current ${recording.status === "RECORDING" ? "text-bad" : "text-warn"}`} />
          {recording.status === "RECORDING" ? "Recording" : "Recording paused"}
        </Link>
      )}
    </>
  );
}

const CREATE = [
  ["/endpoints/new", "Mock endpoint"],
  ["/webhooks/endpoints/new", "Webhook"],
  ["/chaos/rules/new", "Chaos rule"],
  ["/environments/new", "Environment"],
  ["/traffic", "Traffic recording"],
  ["/openapi", "OpenAPI import"],
] as const;

export function QuickCreate() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" aria-label="Quick create" onClick={() => setOpen(true)}><Plus className="size-3.5" /><span className="hidden xl:inline">Create</span></Button>
      <Dialog open={open} onOpenChange={setOpen} title="Create" className="w-[min(22rem,calc(100vw-2rem))]">
        <ul>{CREATE.map(([to, label]) => <li key={to}><Link to={to} onClick={() => setOpen(false)} className="block rounded-md p-2 hover:bg-raised">{label}</Link></li>)}</ul>
      </Dialog>
    </>
  );
}

function ActivityList({ onDone }: { onDone: () => void }) {
  const { data, error, reload } = useAsync(async () => {
    const [chaos, webhooks] = await Promise.all([chaosApi.executions({ page: 0, size: 8 }), webhookApi.events({ page: 0, size: 8 })]);
    return [
      ...chaos.items.map((e) => ({ key: `c${e.id}`, at: e.createdAt, to: `/chaos/logs?selected=${e.id}`, text: `${FAULT_LABELS[e.faultType]} injected on ${e.method} ${e.path}` })),
      ...webhooks.items.map((e) => ({ key: `w${e.id}`, at: e.receivedAt, to: `/webhooks/events?selected=${e.id}`, text: `Webhook ${e.endpointName} received ${e.method} (${e.responseStatus})` })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  }, "activity");
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Skeleton rows={4} />;
  if (data.length === 0) return <p className="text-muted">No chaos or webhook activity yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {data.map((a) => <li key={a.key}><Link to={a.to} onClick={onDone} className="block py-2 hover:underline"><span className="break-all">{a.text}</span><span className="block text-xs text-muted">{formatTimestamp(a.at)}</span></Link></li>)}
    </ul>
  );
}

export function ActivityButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="icon" variant="ghost" aria-label="Recent activity" onClick={() => setOpen(true)}><Bell className="size-4" /></Button>
      <Dialog open={open} onOpenChange={setOpen} title="Recent activity">{open && <ActivityList onDone={() => setOpen(false)} />}</Dialog>
    </>
  );
}

export function SettingsLink() {
  return <Button size="icon" variant="ghost" asChild><Link to="/settings" aria-label="Open settings"><Settings className="size-4" /></Link></Button>;
}
