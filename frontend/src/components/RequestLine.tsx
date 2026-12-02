import { CopyButton } from "@/components/CopyButton";
import { MethodBadge } from "@/components/Badges";
import { MOCK_BASE_URL } from "@/utils/format";

/** The one thing a developer needs from any mock: method plus the exact URL to call. */
export function RequestLine({ method, path }: { method: string; path: string }) {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return (
    <div className="flex items-center gap-2 rounded-md border border-line-strong bg-bg py-1 pl-3 pr-1">
      <MethodBadge method={method} className="w-auto pr-1 text-sm" />
      <code data-testid="request-line" className="min-w-0 flex-1 break-all font-mono text-[13px]">
        <span className="text-muted">{MOCK_BASE_URL}/mock</span>
        <span>{suffix}</span>
      </code>
      <CopyButton text={`${MOCK_BASE_URL}/mock${suffix}`} label="Copy URL" />
    </div>
  );
}
