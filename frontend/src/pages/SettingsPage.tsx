import { useState, type FormEvent } from "react";
import { Panel, PageHeader } from "@/components/Panel";
import { KeyValueTable } from "@/components/KeyValueTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServer } from "@/hooks/useServer";
import { getToken, setToken } from "@/services/api";
import { MOCK_BASE_URL } from "@/utils/format";
import { readLocalValue, writeLocalValue } from "@/utils/storage";

export function SettingsPage() {
  const server = useServer();
  const [workspace, setWorkspace] = useState(readLocalValue("mockbox.workspace") ?? "");
  const [token, setTokenText] = useState(getToken());
  const [saved, setSaved] = useState(false);

  const save = (event: FormEvent) => {
    event.preventDefault();
    writeLocalValue("mockbox.workspace", workspace.trim());
    setToken(token);
    setSaved(true);
  };

  return (
    <>
      <PageHeader title="General settings" />
      <div className="max-w-2xl space-y-4">
        <Panel className="p-4">
          <form onSubmit={save} className="space-y-3" onChange={() => setSaved(false)}>
            <label className="block space-y-1">
              <span className="font-medium">Workspace name</span>
              <Input value={workspace} maxLength={60} placeholder="Local Workspace" onChange={(e) => setWorkspace(e.target.value)} />
              <span className="block text-xs text-muted">A label shown in the top bar of this browser.</span>
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Management API token</span>
              <Input type="password" autoComplete="off" value={token} onChange={(e) => setTokenText(e.target.value)} />
              <span className="block text-xs text-muted">
                {server.health?.authRequired
                  ? "This server requires a token. Use the value of MOCKBOX_ADMIN_TOKEN."
                  : "This server does not require a token."} It is kept for this browser tab only.
              </span>
            </label>
            <div className="flex items-center gap-3">
              <Button type="submit" variant="primary">Save settings</Button>
              <span role="status" className="text-ok">{saved ? "Settings saved" : ""}</span>
            </div>
          </form>
        </Panel>
        <Panel className="p-4">
          <h2 className="mb-2 font-semibold">Server</h2>
          <KeyValueTable empty="" rows={[
            ["Status", server.status],
            ["Version", server.health?.version ?? "unknown"],
            ["Mock base URL", `${MOCK_BASE_URL}/mock`],
          ]} />
          <a className="mt-3 inline-block underline" href={`${MOCK_BASE_URL}/swagger-ui.html`} target="_blank" rel="noreferrer">
            Open API documentation (Swagger)
          </a>
        </Panel>
      </div>
    </>
  );
}
