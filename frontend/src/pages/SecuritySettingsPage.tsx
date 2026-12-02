import { KeyValueTable } from "@/components/KeyValueTable";
import { Panel, PageHeader } from "@/components/Panel";
import { ErrorState, Skeleton } from "@/components/States";
import { useAsync } from "@/hooks/useAsync";
import { systemApi } from "@/services/advancedApi";

export function SecuritySettingsPage() {
  const { data, error, reload } = useAsync(systemApi.status, "system-status");
  return (
    <>
      <PageHeader title="Security" description="How this server is configured. These settings are changed with environment variables, not in the browser." />
      <div className="max-w-2xl space-y-4">
        {error && <ErrorState error={error} onRetry={reload} />}
        {!data && !error && <Panel><Skeleton /></Panel>}
        {data && (
          <>
            <Panel className="p-4">
              <KeyValueTable empty="" rows={[
                ["Management token", data.tokenRequired ? "Required" : "Not required"],
                ["Secret storage", data.secretsAvailable ? "Available (AES-256-GCM)" : "Unavailable"],
                ["Internal replay destinations allowed", data.replayAllowedTargets.join(", ") || "None"],
              ]} />
            </Panel>
            {!data.tokenRequired && <p className="text-warn">Anyone who can reach this server can manage it. Set MOCKBOX_ADMIN_TOKEN before exposing it beyond your own computer.</p>}
            {!data.secretsAvailable && <p className="text-warn">Set MOCKBOX_ENCRYPTION_KEY to store secret environment variables. Keep the key safe: stored secrets cannot be read without it.</p>}
          </>
        )}
        <Panel className="p-4">
          <h2 className="mb-1 font-semibold">What is masked</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Authorization, cookie, API key and similar headers are masked before anything is saved.</li>
            <li>Recordings can also mask sensitive JSON and form fields by name. Webhook and request history bodies are stored as received.</li>
            <li>Secret environment values are encrypted, never returned to the browser, and exported only if you ask and confirm.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
