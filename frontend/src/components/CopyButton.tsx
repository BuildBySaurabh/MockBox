import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

async function copyText(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  // Plain-HTTP origins other than localhost have no Clipboard API.
  const area = document.createElement("textarea");
  area.value = text;
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("copy failed");
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const onClick = () => {
    copyText(text).then(() => setState("done"), () => setState("failed"))
      .finally(() => setTimeout(() => setState("idle"), 1600));
  };
  return (
    <Button size="sm" variant="ghost" onClick={onClick} disabled={!text}>
      {state === "done" ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
      {state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label}
    </Button>
  );
}
