import type { WebhookStatus } from "@/types/webhooks";
import { cn } from "@/utils/cn";

export function WebhookStatusBadge({ status }: { status: WebhookStatus }) {
  const tone = { ACTIVE: "text-ok border-ok/40", DISABLED: "text-muted border-line-strong", EXPIRED: "text-warn border-warn/40" }[status];
  return <span className={cn("rounded border px-1.5 py-px text-xs", tone)}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}

export const outcomeLabel = (outcome: string) =>
  outcome === "RECEIVED" ? "Received" : `Rejected: ${outcome.replace("REJECTED_", "").replaceAll("_", " ").toLowerCase()}`;

export const formatBytes = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
