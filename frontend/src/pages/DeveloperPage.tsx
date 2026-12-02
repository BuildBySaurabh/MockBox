import { CodeBlock } from "@/components/CodeBlock";
import { Panel, PageHeader } from "@/components/Panel";
import { Tabs } from "@/components/ui/tabs";
import * as docs from "@/utils/developerDocs";

export function DeveloperPage() {
  return (
    <>
      <PageHeader title="CLI and CI/CD" description="The command line tool ships in the cli folder of this project and needs Node.js 22 or later. It is optional: everything else works without it." />
      <div className="space-y-4">
        <Panel className="space-y-3 p-4">
          <h2 className="font-semibold">Install</h2>
          <CodeBlock title="Install from the project folder" text={docs.CLI_INSTALL} />
          <CodeBlock title="Connect to a server" text={docs.CLI_LOGIN} />
          <p className="text-xs text-muted">In CI, set MOCKBOX_SERVER and MOCKBOX_TOKEN as protected variables instead of logging in. Add --json to any command for machine-readable output.</p>
        </Panel>
        <Panel className="p-4">
          <h2 className="mb-2 font-semibold">Command reference</h2>
          <dl className="divide-y divide-line">
            {docs.CLI_COMMANDS.map((c) => <div key={c.command} className="grid grid-cols-1 gap-1 py-1.5 lg:grid-cols-2"><dt className="break-words font-mono text-xs">{c.command}</dt><dd className="text-muted">{c.does}</dd></div>)}
          </dl>
          <div className="mt-3"><CodeBlock title="Replay targets" text={docs.CLI_TARGETS} /></div>
        </Panel>
        <Panel className="space-y-3 p-4">
          <h2 className="font-semibold">API tests</h2>
          <CodeBlock title="suite.json" text={docs.SUITE_EXAMPLE} />
          <CodeBlock title="Run the suite" text={docs.TEST_RUN} />
          <p className="max-w-[75ch] text-xs text-muted">A suite can also run a recorded session export (requires --allow-replay) and activate chaos rules for the duration of the run (requires --allow-chaos). They are turned off again afterwards, even if tests fail.</p>
        </Panel>
        <Panel>
          <h2 className="px-4 pt-4 font-semibold">Pipeline examples</h2>
          <p className="px-4 pb-2 text-xs text-muted">Starting points to adapt. They have not been run on these services.</p>
          <Tabs tabs={[
            { id: "github", label: "GitHub Actions", content: <CodeBlock title=".github/workflows/api-tests.yml" text={docs.GITHUB_EXAMPLE} /> },
            { id: "gitlab", label: "GitLab CI", content: <CodeBlock title=".gitlab-ci.yml" text={docs.GITLAB_EXAMPLE} /> },
            { id: "jenkins", label: "Jenkins", content: <CodeBlock title="Jenkinsfile" text={docs.JENKINS_EXAMPLE} /> },
          ]} />
        </Panel>
      </div>
    </>
  );
}
