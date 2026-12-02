# MockBox CLI

Optional command line tool for MockBox. Needs Node.js 22 or later and has no runtime dependencies.

```bash
npm ci
npm run build
npm link          # optional: puts "mockbox" on your PATH
mockbox --help    # or: node dist/main.js --help
```

## Connecting

`mockbox login --server http://localhost:8080` checks the connection and saves it to
`~/.mockbox/config.json` (mode 0600; Windows relies on your user profile permissions).
If the server requires a token you are prompted for it, or pass it with `--token-stdin`.
`--token` also works but is visible in shell history and process lists.

Precedence: `--server` / `--token`, then `MOCKBOX_SERVER` / `MOCKBOX_TOKEN`, then the saved file.
A saved token is only sent to the server it was saved for. The token is stored unencrypted.

Add `--json` to any command for machine-readable output. `mockbox <command> --help` explains one command.

## Test suites

See `examples/suite.json`. Fields:

| Field | Meaning |
| --- | --- |
| `name` | Required. Used in reports. |
| `baseUrl` | May contain `{{variables}}`. Defaults to the environment file's base URL. |
| `tests[].request` | `method`, one of `path` or `url`, optional `headers` and `body` (string or JSON). |
| `tests[].expect` | `status`, `maxDurationMs`, `bodyContains`, `headers`, `jsonEquals` (`{"user.name": "Ada"}`). Without `status`, any 2xx or 3xx passes. |
| `tests[].repeat` | 1 to 100. Useful for rate limit or probability tests. |
| `recordedSession` | Path (relative to the suite) of an exported session. Each request must return its recorded status. Needs `--allow-replay`. |
| `chaos` | `{"ruleIds": [1], "durationMinutes": 5}`. Needs `--allow-chaos` and a MockBox connection. Rules and the global switch are restored afterwards. A killed process cannot restore them, but rules still expire. |

Variables come from `--env-file` (an exported MockBox environment) and from `MOCKBOX_VAR_<name>`
environment variables, which win. Exports omit secrets by default, so provide them through CI
secrets, for example `MOCKBOX_VAR_api_token`. Environment headers and authentication are only sent
to the environment's own origin. Values from secret variables, and `MOCKBOX_VAR_` values whose names
look sensitive, are masked in reports.

Recorded requests are sent by the CLI directly to the base URL. The server's replay destination
rules do not apply to them, so review a suite before running it.

Exit codes: `0` passed, `1` tests failed or the server refused, `2` usage or configuration,
`3` nothing could be reached. Reports: `--report-junit file.xml`, `--report-json file.json`.

## CI examples

`examples/github-actions.yml`, `examples/gitlab-ci.yml` and `examples/Jenkinsfile` are starting
points. They have not been run on those services. They expect your suite at `tests/suite.json`.
CI use is optional.

## Development

```bash
npm run typecheck
npm test
```
