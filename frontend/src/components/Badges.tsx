import { cn } from "@/utils/cn";
import { METHOD_TONE, statusTone } from "@/utils/status";

export function MethodBadge({ method, className }: { method: string; className?: string }) {
  return (
    <span className={cn("inline-block w-14 shrink-0 font-mono text-xs font-semibold", METHOD_TONE[method] ?? "text-muted", className)}>
      {method}
    </span>
  );
}

export function StatusBadge({ status }: { status: number }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-mono text-xs font-medium", statusTone(status))}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}
