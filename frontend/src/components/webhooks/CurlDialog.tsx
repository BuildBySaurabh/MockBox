import { Download } from "lucide-react";
import { useState, type FormEvent } from "react";
import { CopyButton } from "@/components/CopyButton";
import { ErrorState, Skeleton } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/hooks/useToast";
import { webhookApi } from "@/services/webhookApi";
import { saveFile } from "@/utils/download";

function CurlBody({ eventId }: { eventId: number }) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const { data, error } = useAsync(() => webhookApi.curl(eventId, url), `curl-${eventId}-${url}`);
  const toast = useToast();
  const apply = (e: FormEvent) => { e.preventDefault(); setUrl(text.trim()); };
  const downloadBody = () =>
    webhookApi.eventBody(eventId).then((blob) => saveFile(data!.bodyFileName!, blob), (e: Error) => toast(e.message, "bad"));

  return (
    <div className="space-y-3">
      <form onSubmit={apply} className="flex gap-2">
        <Input aria-label="Destination URL for the command" placeholder="Destination URL (default: the original URL)" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit">Update</Button>
      </form>
      {error ? <ErrorState error={error} /> : !data ? <Skeleton rows={4} /> : (
        <>
          <pre tabIndex={0} data-testid="curl-command" className="max-h-72 overflow-auto rounded-md border border-line bg-bg p-3 font-mono text-xs">{data.command}</pre>
          <p className="text-xs text-muted">
            For bash and similar shells. On Windows, run the .sh file in Git Bash or WSL.
            {data.hasRedactedValues && <span className="text-warn"> Sensitive values show as [REDACTED] because MockBox never stored them. Replace them before running.</span>}
            {data.bodyFileName && ` The body is binary: download ${data.bodyFileName} into the folder where you run the command.`}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            {data.bodyFileName && <Button onClick={downloadBody}><Download className="size-3.5" /> Download body</Button>}
            <Button onClick={() => saveFile(data.fileName, `#!/bin/sh\n${data.command}\n`)}><Download className="size-3.5" /> Download .sh</Button>
            <CopyButton text={data.command} label="Copy command" />
          </div>
        </>
      )}
    </div>
  );
}

export function CurlDialog({ eventId, onClose }: { eventId: number | null; onClose: () => void }) {
  return (
    <Dialog open={eventId !== null} onOpenChange={(o) => !o && onClose()} title="Export as cURL" className="w-[min(44rem,calc(100vw-2rem))]">
      {eventId !== null && <CurlBody eventId={eventId} />}
    </Dialog>
  );
}
