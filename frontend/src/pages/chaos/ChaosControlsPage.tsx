import { OctagonX } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { KeyValueTable } from "@/components/KeyValueTable";
import { Panel, PageHeader } from "@/components/Panel";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { chaosApi } from "@/services/chaosApi";
import { effect, formatMs, scope } from "@/utils/chaos";

export function ChaosControlsPage() {
  const { data: status, error, reload } = useAsync(chaosApi.status, "chaos-controls");
  const rules = useAsync(chaosApi.rules, "chaos-controls-rules");
  const bar = useStatusBar();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Error>();
  const armed = rules.data?.filter((r) => r.state === "ARMED" || r.state === "ACTIVE") ?? [];

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setFailure(undefined);
    try { await action(); toast(done); reload(); rules.reload(); bar.refresh(); } catch (e) { setFailure(e as Error); }
    setBusy(false);
    setConfirm(false);
  };

  return (
    <>
      <PageHeader title="Global controls" />
      <div className="max-w-2xl space-y-4">
        {(error || failure) && <ErrorState error={(failure ?? error)!} onRetry={reload} />}
        {!status ? !error && <Panel><Skeleton /></Panel> : (
          <>
            <Panel className="space-y-3 p-4">
              <h2 className="font-semibold">Chaos injection is <span className={status.masterEnabled ? "text-bad" : ""}>{status.masterEnabled ? "on" : "off"}</span></h2>
              <p className="text-muted">No request is affected unless this switch is on and a rule is activated. It is off on a new installation.</p>
              {status.masterEnabled
                ? <Button disabled={busy} onClick={() => run(() => chaosApi.setMaster(false), "Chaos injection turned off")}>Turn off chaos injection</Button>
                : <Button variant="danger" disabled={busy} onClick={() => setConfirm(true)}>Turn on chaos injection</Button>}
            </Panel>
            <Panel className="space-y-3 border-bad/40 p-4">
              <h2 className="font-semibold">Emergency stop</h2>
              <p className="text-muted">Turns off the global switch and every rule at once, without asking. Delays already in progress still finish.</p>
              <Button variant="danger" disabled={busy} onClick={() => run(chaosApi.disableAll, "All chaos disabled")}><OctagonX className="size-4" /> Disable all chaos</Button>
            </Panel>
            <Panel className="p-4">
              <h2 className="mb-2 font-semibold">Server limits</h2>
              <KeyValueTable empty="" rows={[
                ["Longest delay", formatMs(status.maxLatencyMs)],
                ["Longest timeout", formatMs(status.maxTimeoutMs)],
                ["Longest rule duration", `${status.maxDurationMinutes} minutes`],
              ]} />
              <p className="mt-2 text-xs text-muted">Set with MOCKBOX_CHAOS_MAX_LATENCY_MS, MOCKBOX_CHAOS_MAX_TIMEOUT_MS and MOCKBOX_CHAOS_MAX_DURATION_MINUTES.</p>
            </Panel>
          </>
        )}
      </div>
      <ConfirmDialog open={confirm} title="Turn on chaos injection?" cancelLabel="Cancel" confirmLabel="Turn on chaos"
        message={armed.length === 0
          ? "No rule is activated yet, so nothing changes until you activate one."
          : `These rules will start affecting requests immediately: ${armed.map((r) => `${r.config.name} (${effect(r.config)}, ${scope(r)})`).join("; ")}.`}
        busy={busy} onClose={() => setConfirm(false)} onConfirm={() => run(() => chaosApi.setMaster(true), "Chaos injection turned on")} />
      <p className="mt-4"><Link className="underline" to="/chaos/rules">Manage rules</Link></p>
    </>
  );
}
