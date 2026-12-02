import { Copy, Pencil, Power, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { chaosApi } from "@/services/chaosApi";
import type { ChaosRule } from "@/types/chaos";
import { effect, scope } from "@/utils/chaos";

function ActivateForm({ rule, onDone, onClose }: { rule: ChaosRule; onDone: () => void; onClose: () => void }) {
  const { chaos, refresh } = useStatusBar();
  const toast = useToast();
  const [minutes, setMinutes] = useState(String(rule.config.durationMinutes));
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const max = chaos?.maxDurationMinutes ?? 1440;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = Number(minutes);
    if (!Number.isInteger(value) || value < 1 || value > max) { setError(new Error(`Enter a duration from 1 to ${max} minutes.`)); return; }
    setBusy(true);
    try {
      await chaosApi.activate(rule.id, value);
      toast("Rule activated");
      refresh();
      onDone();
      onClose();
    } catch (failure) { setError(failure as Error); setBusy(false); }
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      <p><strong>{effect(rule.config)}</strong> for {rule.config.probability}% of matching requests: {scope(rule)}.</p>
      {chaos && !chaos.masterEnabled && <p className="text-warn">The global chaos switch is off, so the rule will not affect anything until you turn it on in Global controls.</p>}
      <label className="block space-y-1">
        <span className="font-medium">Turn off automatically after (minutes)</span>
        <Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      </label>
      {error && <ErrorState error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="danger" disabled={busy}>Activate rule</Button>
      </div>
    </form>
  );
}

export function RuleActions({ rule, onChanged }: { rule: ChaosRule; onChanged: () => void }) {
  const toast = useToast();
  const { refresh } = useStatusBar();
  const [dialog, setDialog] = useState<"activate" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const on = rule.state === "ACTIVE" || rule.state === "ARMED";

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await action(); toast(done); onChanged(); refresh(); } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
    setDialog(null);
  };

  return (
    <div className="flex flex-wrap gap-1">
      {on
        ? <Button size="sm" disabled={busy} onClick={() => run(() => chaosApi.deactivate(rule.id), "Rule turned off")}><Power className="size-3.5" /> Turn off</Button>
        : <Button size="sm" disabled={busy} onClick={() => setDialog("activate")}><Power className="size-3.5" /> Activate</Button>}
      <Button size="sm" variant="ghost" asChild><Link to={`/chaos/rules/${rule.id}/edit`} aria-label={`Edit ${rule.config.name}`}><Pencil className="size-3.5" /></Link></Button>
      <Button size="sm" variant="ghost" disabled={busy} aria-label={`Duplicate ${rule.config.name}`} onClick={() => run(() => chaosApi.duplicate(rule.id), "Rule duplicated")}><Copy className="size-3.5" /></Button>
      <Button size="sm" variant="ghost" disabled={busy} aria-label={`Delete ${rule.config.name}`} onClick={() => setDialog("delete")}><Trash2 className="size-3.5" /></Button>
      <Dialog open={dialog === "activate"} onOpenChange={(o) => !o && setDialog(null)} title={`Activate "${rule.config.name}"`}>
        <ActivateForm rule={rule} onDone={onChanged} onClose={() => setDialog(null)} />
      </Dialog>
      <ConfirmDialog open={dialog === "delete"} title={`Delete "${rule.config.name}"?`} message="The rule stops immediately. Its execution logs are kept."
        confirmLabel="Delete rule" busy={busy} onClose={() => setDialog(null)} onConfirm={() => run(() => chaosApi.remove(rule.id), "Rule deleted")} />
    </div>
  );
}
