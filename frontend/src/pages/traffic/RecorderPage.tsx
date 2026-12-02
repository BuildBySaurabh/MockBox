import { Circle, Download, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Check, Field } from "@/components/Field";
import { Panel, PageHeader } from "@/components/Panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { RecordingControls, SESSION_STATUS } from "@/components/traffic/RecordingControls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { usePoll } from "@/hooks/usePoll";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { recordingApi } from "@/services/advancedApi";
import type { RecordingSession } from "@/types/advanced";
import { saveFile } from "@/utils/download";
import { formatTimestamp } from "@/utils/format";

function StartForm({ onStarted }: { onStarted: () => void }) {
  const [name, setName] = useState("");
  const [includeBodies, setBodies] = useState(true);
  const [maskBodyFields, setMask] = useState(true);
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError(new Error("Name the session.")); return; }
    setBusy(true);
    setError(undefined);
    try { await recordingApi.start({ name: name.trim(), includeBodies, maskBodyFields }); setName(""); onStarted(); } catch (failure) { setError(failure as Error); }
    setBusy(false);
  };
  return (
    <Panel className="mb-4 p-4">
      <form noValidate onSubmit={submit} className="space-y-3">
        <h2 className="font-semibold">New recording</h2>
        <div className="max-w-md"><Field label="Session name"><Input maxLength={100} placeholder="Checkout flow" value={name} onChange={(e) => setName(e.target.value)} /></Field></div>
        <Check label="Store request and response bodies" checked={includeBodies} onChange={setBodies} />
        <Check label="Mask password, token, secret and API key fields in JSON and form bodies" checked={maskBodyFields && includeBodies} disabled={!includeBodies} onChange={setMask} />
        {includeBodies && !maskBodyFields && <p role="alert" className="text-xs text-warn">Bodies will be stored exactly as received, including any passwords in them.</p>}
        <p className="max-w-[75ch] text-xs text-muted">Authorization, cookie and API key headers are always masked. Masking finds fields by name, so it cannot catch secrets in other fields or in plain text bodies.</p>
        {error && <ErrorState error={error} />}
        <Button type="submit" variant="primary" disabled={busy}><Circle className="size-3 fill-current" /> Start recording</Button>
      </form>
    </Panel>
  );
}

export function RecorderPage() {
  const bar = useStatusBar();
  const toast = useToast();
  const { data, error, reload } = useAsync(recordingApi.list, `recordings-${bar.recording?.id}-${bar.recording?.status}`);
  const [deleting, setDeleting] = useState<RecordingSession | null>(null);
  const open = data?.find((s) => s.status !== "STOPPED");
  usePoll(reload, 3000, open?.status === "RECORDING");
  const changed = () => { reload(); bar.refresh(); };

  const exportSession = async (s: RecordingSession) => {
    try {
      saveFile(`${s.name.replace(/[^A-Za-z0-9_-]+/g, "-")}.mockbox-session.json`, JSON.stringify(await recordingApi.export(s.id), null, 2));
    } catch (e) { toast((e as Error).message, "bad"); }
  };
  const remove = async () => {
    try { await recordingApi.remove(deleting!.id); toast("Session deleted"); changed(); } catch (e) { toast((e as Error).message, "bad"); }
    setDeleting(null);
  };

  return (
    <>
      <PageHeader title="Traffic recorder" description="Records requests that reach your /mock endpoints into a session you can inspect, export and replay. Nothing is replayed automatically." />
      {error && <div className="mb-3"><ErrorState error={error} onRetry={reload} /></div>}
      {open ? (
        <Panel className="mb-4 flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-48 flex-1" role="status">
            <p className="font-semibold"><span className={SESSION_STATUS[open.status][1]}>{SESSION_STATUS[open.status][0]}</span> {open.name}</p>
            <p className="text-xs text-muted">{open.entryCount} captured{open.droppedCount > 0 && `, ${open.droppedCount} not stored because the session is full`}</p>
          </div>
          <Button asChild><Link to={`/traffic/sessions/${open.id}`}>View requests</Link></Button>
          <RecordingControls session={open} onChanged={changed} />
        </Panel>
      ) : data && <StartForm onStarted={changed} />}
      {!data && !error && <Panel><Skeleton /></Panel>}
      {data && (
        <Panel>
          <h2 className="border-b border-line px-3 py-2 font-semibold">Sessions</h2>
          {data.length === 0 ? <EmptyState title="No sessions yet">Start a recording, then send requests to a mock endpoint.</EmptyState> : (
            <ul className="divide-y divide-line">
              {data.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <Link to={`/traffic/sessions/${s.id}`} className="min-w-48 flex-1 hover:underline">
                    <span className="font-medium">{s.name}</span>
                    <span className="block text-xs text-muted">{formatTimestamp(s.createdAt)}, {s.entryCount} requests{s.environmentName && `, environment ${s.environmentName}`}</span>
                  </Link>
                  <span className={`text-xs ${SESSION_STATUS[s.status][1]}`}>{SESSION_STATUS[s.status][0]}</span>
                  <Button size="sm" onClick={() => exportSession(s)}><Download className="size-3.5" /> Export</Button>
                  <Button size="sm" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => setDeleting(s)}><Trash2 className="size-3.5" /></Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      <ConfirmDialog open={deleting !== null} title={`Delete ${deleting?.name ?? ""}?`} message="Its recorded requests and replay results are deleted. This cannot be undone." confirmLabel="Delete session" onClose={() => setDeleting(null)} onConfirm={remove} />
    </>
  );
}
