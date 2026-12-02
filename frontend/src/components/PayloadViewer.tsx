import { CopyButton } from "@/components/CopyButton";
import { JsonViewer, LargeText } from "@/components/JsonViewer";
import { KeyValueTable } from "@/components/KeyValueTable";
import type { Payload } from "@/types/webhooks";
import { jsonProblem } from "@/utils/format";

function hexPreview(base64: string): string {
  const bytes = atob(base64.slice(0, 344)).slice(0, 256);
  const rows: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const chunk = [...bytes.slice(i, i + 16)];
    rows.push(`${i.toString(16).padStart(4, "0")}  ${chunk.map((c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join(" ").padEnd(47)}  ${chunk.map((c) => (c >= " " && c <= "~" ? c : ".")).join("")}`);
  }
  return rows.join("\n");
}

/** Picks a safe presentation for a stored body. Content is only ever rendered as text. */
export function PayloadViewer({ body, contentType, empty }: { body: Payload; contentType?: string | null; empty: string }) {
  if (body.kind === "NONE") {
    return <p className="text-muted">{body.size > 0 ? `A body of ${body.size.toLocaleString()} bytes was not stored because the request was rejected.` : empty}</p>;
  }
  if (body.kind === "BINARY") {
    return (
      <div className="space-y-2">
        <p className="text-muted">Binary data, {body.size.toLocaleString()} bytes, {contentType ?? "no content type"}. The first bytes are shown below.</p>
        <div className="rounded-md border border-line bg-bg"><pre tabIndex={0} className="overflow-auto p-3 font-mono text-xs">{hexPreview(body.base64!)}</pre></div>
      </div>
    );
  }
  const text = body.text!;
  if (jsonProblem(text) === null) return <JsonViewer key={text} text={text} />;
  const form = contentType?.toLowerCase().startsWith("application/x-www-form-urlencoded");
  return (
    <div className="space-y-3">
      {form && <KeyValueTable rows={[...new URLSearchParams(text)].slice(0, 200)} empty="No form fields." />}
      <div className="rounded-md border border-line bg-bg">
        <div className="flex items-center justify-between border-b border-line py-1 pl-3 pr-1">
          <span className="text-xs text-muted">{contentType ?? "Plain text"}</span>
          <CopyButton text={text} />
        </div>
        <LargeText key={text} text={text} />
      </div>
    </div>
  );
}
