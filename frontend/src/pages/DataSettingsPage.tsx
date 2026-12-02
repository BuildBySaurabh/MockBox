import { useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Panel, PageHeader } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { api } from "@/services/api";
import { chaosApi } from "@/services/chaosApi";
import { webhookApi } from "@/services/webhookApi";

const STORES = [
  { id: "requests", title: "Request history", text: "Requests received by mock endpoints.", clear: () => api.clearRequests() },
  { id: "webhooks", title: "Webhook events", text: "Captured deliveries for every webhook. The webhooks themselves are kept.", clear: () => webhookApi.clearEvents() },
  { id: "chaos", title: "Chaos execution logs", text: "Log entries and dashboard figures. Rules are kept.", clear: () => chaosApi.clearExecutions() },
];

export function DataSettingsPage() {
  const toast = useToast();
  const [pending, setPending] = useState<(typeof STORES)[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await pending!.clear(); toast(`${pending!.title} cleared`); } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
    setPending(null);
  };
  return (
    <>
      <PageHeader title="Data management" description="Delete stored traffic. Mock endpoints, webhooks, rules and environments are not affected." />
      <div className="max-w-2xl space-y-4">
        <Panel>
          <ul className="divide-y divide-line">
            {STORES.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-48 flex-1"><p className="font-medium">{s.title}</p><p className="text-xs text-muted">{s.text}</p></div>
                <Button variant="danger" onClick={() => setPending(s)} aria-label={`Clear ${s.title.toLowerCase()}`}>Clear</Button>
              </li>
            ))}
          </ul>
        </Panel>
        <p>Recordings are deleted one at a time in the <Link className="underline" to="/traffic">Traffic recorder</Link>. Back up the database before removing anything you may need.</p>
      </div>
      <ConfirmDialog open={pending !== null} title={`Clear ${pending?.title.toLowerCase()}?`} message="This cannot be undone." confirmLabel="Clear permanently" busy={busy} onClose={() => setPending(null)} onConfirm={run} />
    </>
  );
}
