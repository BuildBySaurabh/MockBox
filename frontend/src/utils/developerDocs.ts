export const CLI_INSTALL = `cd mockbox/cli
npm ci
npm run build
npm link        # makes the "mockbox" command available
mockbox --help`;

export const CLI_LOGIN = `# The token is only needed if the server sets MOCKBOX_ADMIN_TOKEN.
mockbox login --server http://localhost:8080
mockbox status`;

export const CLI_COMMANDS: { command: string; does: string }[] = [
  { command: "mockbox login [--server <url>] [--token <token>]", does: "Check the connection and save it in ~/.mockbox/config.json." },
  { command: "mockbox logout", does: "Delete the saved connection." },
  { command: "mockbox status", does: "Show the server and the active environment." },
  { command: "mockbox env list", does: "List environments." },
  { command: "mockbox env use <name|id>", does: "Make an environment active." },
  { command: "mockbox env import <file>", does: "Import an exported environment file." },
  { command: "mockbox api import <file|url>", does: "Import an OpenAPI definition." },
  { command: "mockbox requests list [--session <id>]", does: "List request history, or the requests in a recording." },
  { command: "mockbox requests replay <recorded-id> --yes", does: "Replay one recorded request." },
  { command: "mockbox recordings list | show <id> | export <id> [--out <file>]", does: "Inspect and export recordings." },
  { command: "mockbox recordings replay <id> --yes [--delay <ms>]", does: "Replay a whole recording in order." },
  { command: "mockbox chaos list", does: "List chaos rules and the global switch." },
  { command: "mockbox chaos enable <id> --yes [--duration <minutes>]", does: "Activate a rule. Use --global instead of an id for the global switch." },
  { command: "mockbox chaos disable <id> | --global", does: "Turn a rule or the global switch off." },
  { command: "mockbox chaos disable-all", does: "Emergency stop." },
  { command: "mockbox webhook list", does: "List webhooks." },
  { command: "mockbox webhook events [<webhook-id>]", does: "List captured events." },
  { command: "mockbox webhook inspect <event-id>", does: "Show one event." },
  { command: "mockbox webhook curl <event-id> --url <url>", does: "Print a cURL command for an event." },
  { command: "mockbox test run <suite.json> [options]", does: "Run API tests and write reports." },
];

export const CLI_TARGETS = `# Replay targets (default: this server's own mock endpoints)
mockbox requests replay 12 --yes
mockbox requests replay 12 --yes --env Staging
mockbox requests replay 12 --yes --base-url https://api.example.com`;

export const SUITE_EXAMPLE = `{
  "name": "Smoke tests",
  "baseUrl": "{{base_url}}",
  "tests": [
    {
      "name": "returns the user",
      "request": { "method": "GET", "path": "/api/users/1" },
      "expect": { "status": 200, "maxDurationMs": 2000, "jsonEquals": { "id": 1 } }
    }
  ]
}`;

export const TEST_RUN = `# Variables come from --env-file and from MOCKBOX_VAR_<name> environment variables.
MOCKBOX_VAR_base_url=http://localhost:8080/mock \\
  mockbox test run suite.json --report-junit report.xml --report-json report.json
# Exit codes: 0 passed, 1 tests failed, 2 usage or configuration, 3 connection problem`;

export const GITHUB_EXAMPLE = `name: api-tests
on: [push, pull_request]
jobs:
  api-tests:
    runs-on: ubuntu-latest
    env:
      MOCKBOX_VAR_base_url: \${{ vars.API_BASE_URL }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci && npm run build
        working-directory: cli
      - run: node cli/dist/main.js test run tests/suite.json --report-junit report.xml
      - uses: actions/upload-artifact@v4
        if: always()
        with: { name: api-test-report, path: report.xml }`;

export const GITLAB_EXAMPLE = `api-tests:
  image: node:22
  script:
    - (cd cli && npm ci && npm run build)
    - node cli/dist/main.js test run tests/suite.json --report-junit report.xml
  artifacts:
    when: always
    reports:
      junit: report.xml
  variables:
    MOCKBOX_VAR_base_url: $API_BASE_URL`;

export const JENKINS_EXAMPLE = `pipeline {
  agent { docker { image 'node:22' } }
  environment { MOCKBOX_VAR_base_url = "\${params.API_BASE_URL}" }
  parameters { string(name: 'API_BASE_URL', description: 'API under test') }
  stages {
    stage('API tests') {
      steps {
        sh 'cd cli && npm ci && npm run build'
        sh 'node cli/dist/main.js test run tests/suite.json --report-junit report.xml'
      }
    }
  }
  post { always { junit 'report.xml' } }
}`;
