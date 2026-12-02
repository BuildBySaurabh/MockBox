import { Pause, Play, Square } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useStatusBar } from "@/hooks/useStatusBar";
import { useToast } from "@/hooks/useToast";
import { recordingApi } from "@/services/advancedApi";
import type { RecordingSession } from "@/types/advanced";

export function RecordingControls({ session, onChanged }: { session: RecordingSession; onChanged: () => void }) {
  const toast = useToast();
  const { refresh } = useStatusBar();
  const [busy, setBusy] = useState(false);
  if (session.status === "STOPPED") return null;
  const change = async (action: "pause" | "resume" | "stop", done: string) => {
    setBusy(true);
    try { await recordingApi.change(session.id, action); toast(done); onChanged(); refresh(); } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  };
  return (
    <div className="flex gap-2">
      {session.status === "RECORDING"
        ? <Button disabled={busy} onClick={() => change("pause", "Recording paused")}><Pause className="size-3.5" /> Pause</Button>
        : <Button disabled={busy} onClick={() => change("resume", "Recording resumed")}><Play className="size-3.5" /> Resume</Button>}
      <Button variant="danger" disabled={busy} onClick={() => change("stop", "Recording stopped")}><Square className="size-3.5" /> Stop</Button>
    </div>
  );
}

export const SESSION_STATUS = {
  RECORDING: ["Recording", "text-bad"],
  PAUSED: ["Paused", "text-warn"],
  STOPPED: ["Stopped", "text-muted"],
} as const;
