import { Loader2, Plus, Send, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ErrorState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { ReplayResult } from "@/components/webhooks/ReplayResult";
import { useToast } from "@/hooks/useToast";
import { webhookApi } from "@/services/webhookApi";
import type { EventDetail, ReplayDetail } from "@/types/webhooks";
import { replayHeaders } from "@/utils/replay";

function destinationHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) && !parsed.username ? parsed.host : null;
  } catch { return null; }
}

function ReplayForm({ event }: { event: EventDetail }) {
  const initial = replayHeaders(event.headers);
  const [url, setUrl] = useState("");
  const [headers, setHeaders] = useState(() => initial.include.map((h, key) => ({ ...h, key })));
  const [nextKey, setNextKey] = useState(initial.include.length);
  const [useOriginal, setUseOriginal] = useState(true);
  const [body, setBody] = useState(event.body.text ?? "");
  const [step, setStep] = useState<"edit" | "confirm" | "sending">("edit");
  const [result, setResult] = useState<ReplayDetail>();
  const [error, setError] = useState<Error>();
  const toast = useToast();
  const host = destinationHost(url.trim());

  const review = (e: FormEvent) => {
    e.preventDefault();
    if (!host) { setError(new Error("Enter a full http or https URL without a username or password.")); return; }
    setError(undefined);
    setStep("confirm");
  };

  const send = async () => {
    setStep("sending");
    try {
      const replay = await webhookApi.replay(event.summary.id, {
        url: url.trim(),
        headers: headers.filter((h) => h.name.trim()).map(({ name, value }) => ({ name: name.trim(), value })),
        useOriginalBody: useOriginal,
        body: useOriginal ? null : body,
        confirmed: true,
      });
      setResult(replay);
      toast(replay.summary.errorMessage ? "Replay failed" : "Replay sent", replay.summary.errorMessage ? "bad" : "ok");
    } catch (e) { setError(e as Error); }
    setStep("edit");
  };

  const edit = (key: number, change: Partial<{ name: string; value: string }>) =>
    setHeaders((list) => list.map((h) => (h.key === key ? { ...h, ...change } : h)));

  if (step !== "edit") {
    return (
      <div className="space-y-3">
        <p>This sends a real <strong>{event.summary.method}</strong> request to <strong className="break-all">{host}</strong>. The destination may act on it, for example by processing a payment event again.</p>
        <p className="break-all rounded-md border border-line bg-bg p-2 font-mono text-xs">{url.trim()}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setStep("edit")} disabled={step === "sending"}>Back to editing</Button>
          <Button variant="primary" onClick={send} disabled={step === "sending"}>
            {step === "sending" ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Send replay
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form noValidate onSubmit={review} className="space-y-3">
        <label className="block space-y-1">
          <span className="font-medium">Destination URL</span>
          <Input className="font-mono" placeholder="https://your-app.example.com/webhooks" value={url} onChange={(e) => setUrl(e.target.value)} />
          <span className="block text-xs text-muted">Local and private addresses are blocked unless the server lists them in MOCKBOX_REPLAY_ALLOWED_TARGETS.</span>
        </label>
        <fieldset className="space-y-1.5">
          <legend className="font-medium">Headers</legend>
          {initial.redacted.length > 0 && <p className="text-xs text-warn">Not included because their values were never stored: {initial.redacted.join(", ")}. Add them with real values if the destination needs them.</p>}
          {headers.map((h, i) => (
            <div key={h.key} className="flex gap-2">
              <Input aria-label={`Replay header ${i + 1} name`} className="font-mono" value={h.name} onChange={(e) => edit(h.key, { name: e.target.value })} />
              <Input aria-label={`Replay header ${i + 1} value`} className="font-mono" value={h.value} onChange={(e) => edit(h.key, { value: e.target.value })} />
              <Button size="icon" variant="ghost" aria-label={`Remove replay header ${i + 1}`} onClick={() => setHeaders((l) => l.filter((x) => x.key !== h.key))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <Button size="sm" onClick={() => { setHeaders((l) => [...l, { key: nextKey, name: "", value: "" }]); setNextKey(nextKey + 1); }}><Plus className="size-3.5" /> Add header</Button>
        </fieldset>
        <div className="space-y-1.5">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-(--ok)" checked={useOriginal} disabled={event.body.kind === "BINARY"} onChange={(e) => setUseOriginal(e.target.checked)} />
            Send the original body unchanged{event.body.kind === "BINARY" && " (binary bodies cannot be edited)"}
          </label>
          {!useOriginal && <Textarea aria-label="Replay body" rows={7} className="font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} />}
        </div>
        {error && <ErrorState error={error} />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link className="text-xs text-muted underline" to={`/webhooks/replays?eventId=${event.summary.id}`}>Replay history for this event</Link>
          <Button type="submit" variant="primary">Review and send</Button>
        </div>
      </form>
      {result && <div className="border-t border-line pt-3"><ReplayResult replay={result} /></div>}
    </div>
  );
}

export function ReplayDialog({ event, onClose }: { event: EventDetail | null; onClose: () => void }) {
  return (
    <Dialog open={event !== null} onOpenChange={(o) => !o && onClose()} title={event ? `Replay event ${event.summary.id}` : "Replay"} className="w-[min(46rem,calc(100vw-2rem))]">
      {event && <ReplayForm key={event.summary.id} event={event} />}
    </Dialog>
  );
}
