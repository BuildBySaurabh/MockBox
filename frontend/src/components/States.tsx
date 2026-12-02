import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api";

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const unauthorized = error instanceof ApiError && error.status === 401;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-bad/40 bg-bad/5 p-3">
      <AlertTriangle className="size-4 shrink-0 text-bad" />
      <p className="min-w-0 flex-1">
        {error.message}{" "}
        {unauthorized && <Link className="underline" to="/settings">Enter the token in Settings.</Link>}
      </p>
      {onRetry && <Button size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-md text-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-7 animate-pulse rounded bg-raised" />
      ))}
    </div>
  );
}
