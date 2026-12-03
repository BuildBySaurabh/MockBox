<div align="center">

# MockBox

**A fake API server that runs on your laptop, writes down everything your app says to it, and breaks on command.**

Mock APIs, catch webhooks, inject failures, record traffic, replay it. No account, no cloud, no waiting for the backend team.

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Java 21](https://img.shields.io/badge/Java-21-orange.svg)
![Spring Boot 3.5](https://img.shields.io/badge/Spring%20Boot-3.5-6db33f.svg)
![React 19](https://img.shields.io/badge/React-19-61dafb.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg)

[Quick start](#quick-start) · [A five minute tour](#a-five-minute-tour) · [Guides](#guides) · [CLI and CI](#command-line-tool-and-ci) · [Security](#security) · [Contributing](#contributing)

</div>

---

> **Heads up: early release.** The frontend and the command line tool are built, type-checked and tested. The Java backend has been written and checked carefully, but it has **not yet been compiled with Maven or run end to end** (the machine it was written on could not reach Maven Central). Please run `mvn clean verify` first and open an issue with the output if anything fails. See [Project status](#project-status) for exactly what has and has not been verified.

<!-- Add screenshots here once you have them, for example:
![Dashboard](docs/screenshots/dashboard.png)
-->

## Why MockBox exists

Building against someone else's API is slow in boring ways. The sandbox is down. The rate limit kicks in halfway through a demo. The payment provider will not return a `503` when you actually want one. Or the API simply does not exist yet.

So you write a throwaway mock server, again, and it never tells you what your app really sent.

MockBox is the version of that throwaway server you would build if you had a free week:

- You click together an endpoint (or import an OpenAPI file) and your app gets the exact status, headers and JSON you chose.
- Every request is saved, so you can see the headers, query string and body your app really sent.
- When you are ready to be mean to your own code, you switch on chaos: slow answers, random errors, rate limits, timeouts, dropped connections.
- Webhooks get a real inbox you can inspect and replay.
- It all runs locally and keeps your data on your machine.

  

## Screenshots

<div align="center">

<table>
  <tr>
    <td align="center" width="50%">
      <h3>Edit EndPoint</h3>
      <img src="https://github.com/user-attachments/assets/627990de-4d44-4271-8e4d-222aa517a264" width="100%" alt="MockBox Dashboard"/>
    </td>
    <td align="center" width="50%">
      <h3>Testing</h3>
      <img src="https://github.com/user-attachments/assets/6cc0c6c5-682a-44ac-ab71-acccd44dc423" width="100%" alt="MockBox Mock Endpoints"/>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <h3>Request Inspector</h3>
      <img src="https://github.com/user-attachments/assets/f84e1b66-9c4c-4f50-8690-70084bf7d92a" width="100%" alt="MockBox Request Inspector"/>
    </td>
    <td align="center" width="50%">
      <h3>Overviewg</h3>
      <img src="https://github.com/user-attachments/assets/a3e7c463-5a2f-474b-9e0b-e4c98c5cbb43" width="100%" alt="MockBox Chaos Testing"/>
    </td>
  </tr>
</table>

</div>



## What you can do with it

| | |
|---|---|
| **Mock endpoints** | `GET`, `POST`, `PUT`, `PATCH` and `DELETE` under `/mock`, with custom status, headers and JSON body. Edit them live, no restart. |
| **Request inspector** | Every call, with headers, query, body and the answer you sent. Search, filter, copy as cURL. |
| **Webhook inbox** | Unique URLs that accept anything, with optional secrets and expiry. Read each event, then replay it to your own server when you decide to. |
| **Chaos testing** | Delay, HTTP errors, rate limits, timeouts and connection resets, with probability, priority, auto-expiry, logs and an emergency stop. |
| **Traffic recorder** | Record what hits your mocks, mask sensitive fields, export a session, replay it and see a diff of old versus new answers. |
| **OpenAPI import** | Load an OpenAPI 3.0 or 3.1 file (JSON or YAML), browse it, and create mocks from the operations you pick. |
| **Environments** | Named setups (Local, Staging...) with variables, default headers and auth. Secrets are encrypted at rest. |
| **CLI and CI** | A small Node tool that runs test suites against any HTTP server and writes JUnit or JSON reports. |

## Quick start

Pick whichever route you prefer.

### Option 1: Docker

You need Docker with Compose v2.

```bash
git clone https://github.com/YOUR_USERNAME/mockbox.git
cd mockbox
docker compose up --build
```

The first build takes a few minutes. When `docker compose ps` shows everything healthy, open:

| What | Where |
|---|---|
| Dashboard | http://localhost:5173 |
| Backend and your mocks | http://localhost:8080 |
| Swagger UI (management API) | http://localhost:8080/swagger-ui.html |

Stop it with `docker compose down`. Your data stays in a Docker volume. (`docker compose down -v` deletes it, so only add `-v` if you mean it.)

### Option 2: Run it directly

You need JDK 21, Maven 3.9+ and Node 22+. Use two terminals.

```bash
# Terminal 1: backend (uses a small file database in backend/data)
cd backend
mvn clean verify        # runs the tests, wait for BUILD SUCCESS
mvn spring-boot:run

# Terminal 2: dashboard
cd frontend
npm ci
npm run dev
```

Then open http://localhost:5173.

<details>
<summary><b>On Windows PowerShell</b></summary>

```powershell
# Window 1
cd mockbox\backend
mvn clean verify
mvn spring-boot:run

# Window 2
cd mockbox\frontend
npm ci
npm run dev
```

Check your tools first with `java -version`, `mvn -version` and `node -v`. Use `curl.exe` instead of `curl` in PowerShell, because plain `curl` is an alias for something else there.

</details>

> **Port clash?** MockBox uses 8080 and 5173. Other projects keep working as long as they use different ports. To move the backend, set `SERVER_PORT` before starting it.

## A five minute tour

Make sure MockBox is running, then try this.

**1. Create a mock.** In the dashboard open **Mock Endpoints** and add one, or use the API:

```bash
curl -X POST http://localhost:8080/api/endpoints \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Get User",
    "method": "GET",
    "path": "/api/users/1",
    "statusCode": 200,
    "responseBody": "{\"id\":1,\"name\":\"John Doe\",\"role\":\"developer\"}",
    "responseHeaders": {"X-Mock": "true"}
  }'
```

**2. Call it.** Mocks live under `/mock`, so your path gets that prefix:

```bash
curl -i http://localhost:8080/mock/api/users/1
```

**3. Look at what happened.** Open **Request Inspector**. Your call is there, with headers, body and the answer you sent.

**4. Point your real app at it.** Change your app's API base URL to `http://localhost:8080/mock`. Now when your app misbehaves, you can see exactly what it sent.

**5. Be unkind to it.** In **Chaos Rules**, add a rule for `/api/users/**` with a 2 second delay. Turn chaos on in **Global Controls**, activate the rule, and watch whether your app's loading state actually works.

That is the whole loop: mock, call, inspect, break.

## Guides

### Mock endpoints

A mock is a method, a path, a status code, optional headers and an optional JSON body.

- Paths match exactly and are case-sensitive. A trailing slash is ignored and the query string does not affect matching.
- No wildcards or path variables yet. An imported OpenAPI path such as `/orders/{id}` becomes a fixed example path.
- Don't type `/mock` into the path field. MockBox adds it.
- The body must be valid JSON or empty. `204`, `205` and `304` cannot have a body.
- A disabled endpoint answers `503 ENDPOINT_DISABLED`. A path nobody created answers `404 MOCK_NOT_FOUND`.

### Testing your app against MockBox

1. Write down the calls your app makes.
2. Create one mock for each (or import an OpenAPI file).
3. Set your app's API base URL to `http://localhost:8080/mock`.
4. Use the app, then check **Request Inspector** to confirm every call arrived with the headers and body you expected. A call that never shows up, or shows up wrong, is a bug in your app.

If your app runs inside a Docker container, `localhost` means the container, not your machine, and MockBox listens on your machine's loopback by default. Running the app directly while you test is the simplest fix.

### Webhooks

A webhook is a message another service sends you when something happens. MockBox gives you an address that catches them.

1. Open **Webhook Endpoints** and create one. You can add a secret, an expiry date and a retention limit.
2. Copy the URL. It looks like `http://localhost:8080/api/webhooks/inbox/<id>`.
3. Send something to it:

   ```bash
   curl -i -X POST "http://localhost:8080/api/webhooks/inbox/<id>" \
     -H 'Content-Type: application/json' \
     -d '{"event":"payment.success"}'
   ```
4. Open **Webhook Events**. You will see headers, a formatted JSON view and the raw body. You can search, filter, download the raw body, or copy a cURL command (secret values show as `[REDACTED]`).

**Replaying** sends a stored event to a destination you choose, and only after you confirm. MockBox never replays on its own. To protect your machine it refuses private and internal addresses unless you allow them first:

```powershell
$env:MOCKBOX_REPLAY_ALLOWED_TARGETS = "localhost:3000"
```

Signature headers are hidden in storage, so a replayed message does not carry the original signature.

Heads up: a provider on the internet cannot reach `localhost`. To receive real webhooks you need a temporary tunnel or a deployed instance.

### Chaos testing

Chaos is **off by default**. Nothing is touched until the global switch is on and a rule is activated. Chaos only affects mock endpoints and webhook inboxes, never MockBox's own management API.

| Fault | What your app sees |
|---|---|
| Delay | The normal answer, but late |
| HTTP error | 400, 401, 403, 404, 408, 500, 502, 503 or 504, with an optional body |
| Rate limit | `429` after N requests per window, optionally per client, with `Retry-After` |
| Timeout | Waits, then answers 408 or 504, or closes the connection |
| Connection reset | The connection is cut with no answer |

To use it: create a rule (new rules are saved turned off), turn chaos on under **Global Controls**, activate the rule for a number of minutes, then check **Execution Logs**. If you need everything to stop right now, press **Disable all chaos**.

Rules with higher priority are tried first. A request gets at most one fault. Affected responses carry `X-MockBox-Chaos` and `X-MockBox-Request-Id` headers.

Upper limits are configurable (`MOCKBOX_CHAOS_MAX_LATENCY_MS`, `MOCKBOX_CHAOS_MAX_TIMEOUT_MS`, `MOCKBOX_CHAOS_MAX_DURATION_MINUTES`).

### Recording and replay

1. Open **Traffic Recorder** and start a recording. Choose whether to mask sensitive JSON and form fields (recommended).
2. Send requests to your `/mock` endpoints.
3. Stop the recording. Inspect or export the session.
4. To replay, pick a target (your local mocks, an environment, or a URL), review it and confirm. Open **Traffic Replays** to compare each original answer with the new one.

Worth knowing:

- Recording only sees traffic sent to `/mock/**`. MockBox is not a proxy.
- Masked values are never sent again. The screen tells you when something was skipped.
- A session replay is driven by the browser (or the CLI) and stops if you close it.

### OpenAPI import

Upload a JSON or YAML file up to 1 MB, paste the text, or give a URL. OpenAPI 3.0 and 3.1 are supported, Swagger 2.0 is not. Browse the operations, then create mocks for the ones you pick. Existing endpoints are skipped, never overwritten. Validation is structural, and `$ref`s that point to other files are not followed.

### Environments

An environment is a saved setup: a base URL, variables you reference as `{{name}}`, default headers and an authentication method (none, bearer, basic or API key). Secret variables are encrypted with AES-256-GCM and are never sent back to the browser.

To store secrets you need an encryption key. Create one once, and keep it somewhere safe, because **without the key the secrets cannot be read again**:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

```powershell
$env:MOCKBOX_ENCRYPTION_KEY = "<your key>"
mvn spring-boot:run
```

(On macOS or Linux: `openssl rand -base64 32`.)

Exports leave secrets out unless you ask for them and confirm. An export that includes secrets contains them as plain text.

## Command line tool and CI

The CLI is optional. It needs Node 22+ and has no runtime dependencies.

```bash
cd cli
npm ci
npm run build
node dist/main.js --help
```

### Test any HTTP server

A suite is a JSON file. This one checks your own API and does not need MockBox to be running:

```json
{
  "name": "My API checks",
  "baseUrl": "http://localhost:3000",
  "tests": [
    {
      "name": "GET request works",
      "request": {
        "method": "GET",
        "path": "/get"
      },
      "expect": {
        "status": 200
      }
    },
    {
      "name": "POST request works",
      "request": {
        "method": "POST",
        "path": "/post",
        "headers": {
          "Content-Type": "application/json"
        },
        "body": {
          "project": "MockBox",
          "type": "API Testing"
        }
      },
      "expect": {
        "status": 200
      }
    },
    {
      "name": "PUT request works",
      "request": {
        "method": "PUT",
        "path": "/put"
      },
      "expect": {
        "status": 200
      }
    },
    {
      "name": "404 response testing",
      "request": {
        "method": "GET",
        "path": "/status/404"
      },
      "expect": {
        "status": 404
      }
    },
    {
      "name": "Response headers testing",
      "request": {
        "method": "GET",
        "path": "/response-headers?X-MockBox=Test"
      },
      "expect": {
        "status": 200
      }
    }
  ]
}
```

```bash
node dist/main.js test run my-tests.json --report-junit report.xml
```

You can assert on `status`, `maxDurationMs`, `bodyContains`, `headers` and `jsonEquals`, and repeat a test up to 100 times (handy for rate limits). Exit code `0` means everything passed, `1` means something failed, `2` means a usage or configuration problem, `3` means the server could not be reached.

Use `{{variables}}` for anything sensitive and supply values through `MOCKBOX_VAR_<name>` environment variables. They are masked in reports.

Only point tests at servers you own or are allowed to test. A "create a user" test really creates a user.

### In CI

`cli/examples/` contains starting points for GitHub Actions, GitLab CI and Jenkins. They have not been run on those services yet, so treat them as drafts.

Other commands include `login`, `env`, `api import`, `requests`, `recordings`, `chaos` and `webhook`. Run `node dist/main.js <command> --help` for details, or read [`cli/README.md`](cli/README.md).

## Configuration

Everything is optional for local use. Copy `.env.example` to `.env` for Docker, or set environment variables for a direct run.

| Variable | What it does | Default |
|---|---|---|
| `MOCKBOX_ADMIN_TOKEN` | Requires the `X-MockBox-Token` header on the management API | empty |
| `MOCKBOX_ENCRYPTION_KEY` | 32 random bytes in Base64, needed for secret variables | empty |
| `MOCKBOX_REPLAY_ALLOWED_TARGETS` | Internal `host:port` places that replay may reach | empty |
| `MOCKBOX_PUBLIC_BASE_URL` | Base address shown in webhook URLs | `http://localhost:8080` |
| `MOCKBOX_MAX_REQUEST_BODY_BYTES` | Largest body a mock accepts (max 1 MB) | `262144` |
| `MOCKBOX_WEBHOOK_MAX_BODY_BYTES` | Largest webhook body (max 1 MB) | `524288` |
| `MOCKBOX_WEBHOOK_RATE_LIMIT` | Webhook requests per minute | `300` |
| `MOCKBOX_CHAOS_MAX_LATENCY_MS` | Longest delay a chaos rule may use | `30000` |
| `MOCKBOX_CHAOS_MAX_TIMEOUT_MS` | Longest timeout a chaos rule may use | `60000` |
| `MOCKBOX_CHAOS_MAX_DURATION_MINUTES` | Longest time a rule may stay active | `1440` |
| `POSTGRES_PASSWORD` | Database password in Docker. Set it before the first start | local-only default |
| `SERVER_PORT` | Backend port | `8080` |

## API overview

The full, interactive reference is in Swagger UI at `/swagger-ui.html`. The groups are:

| Base path | What it covers |
|---|---|
| `/api/endpoints` | Mock endpoints: list, create, replace, delete, enable or disable |
| `/api/requests`, `/api/dashboard/stats` | Request history and numbers for the overview |
| `/api/webhooks/...` | Webhook endpoints, events, replay, cURL export, and the public inbox at `/api/webhooks/inbox/{id}` |
| `/api/chaos/...` | Status, global switch, emergency stop, rules, statistics, endpoints and execution logs |
| `/api/environments/...` | Create, copy, activate, export and import environments |
| `/api/recordings/...` | Recording controls, recorded entries, replay and comparisons |
| `/api/openapi/documents/...` | Import, browse, export and create mocks |
| `/api/system/status` | Security-related settings (never secret values) |
| `/api/health` | Status and version |
| `/mock/**` | Where your mock traffic goes |

Errors share one JSON shape with a machine-readable `code` and a readable `message`.

## Security

MockBox is built for **your own machine**. By default it listens on loopback only and refuses requests with unexpected `Host` headers.

What it does for you:

- `Authorization`, `Cookie`, `Set-Cookie`, API-key style headers and similar are redacted before anything is stored.
- Environment secrets are encrypted at rest and never returned to the browser.
- Outbound requests (replays and URL imports) go through destination rules that block private and internal addresses unless you allow them, and connect to the address they validated to prevent DNS tricks.
- Replays, exports with secrets, and turning chaos on all need an explicit confirmation. Nothing replays itself.
- Mock responses are served with `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`.
- No secrets are committed. `.env` files are ignored by git.

What it does **not** do, so you can decide for yourself:

- Request and webhook **bodies are stored as sent** and are not encrypted. Don't send real passwords or customer data to a mock.
- There are **no user accounts**. If you set a token, it is one shared password.
- The CLI keeps its access token unencrypted in your user profile.
- Body masking in recordings works by field name, so it can miss secrets that don't look like secrets.

If you expose MockBox beyond localhost, set a long random `MOCKBOX_ADMIN_TOKEN`, set `MOCKBOX_ALLOW_UNAUTHENTICATED` to `false`, put HTTPS in front, and keep it on a private network if you can. It is a single-instance tool, not a multi-user service.

## How it is built

```mermaid
flowchart LR
  App[Your app] -->|any method /mock/**| Router
  Browser --> UI["Dashboard :5173"]
  UI -->|/api/**| Backend
  subgraph Backend["Spring WebFlux :8080"]
    Router[Router function] --> Handler[Mock handler]
    Handler --> Chaos[Chaos engine]
    Handler -. async .-> Capture[Request capture and recorder]
    API[REST controllers] --> Services
  end
  Handler --> DB[(PostgreSQL or H2)]
  Capture --> DB
  Services --> DB
```

- **One generic route** handles everything under `/mock/**` and looks the endpoint up by method and path. Management APIs live under `/api`, so a mock can never shadow them.
- **Non-blocking server, blocking database.** JPA calls run on Reactor's bounded-elastic scheduler so event-loop threads stay free.
- **History is written in the background.** A new record can show up a moment after the response. If the queue (1000) fills, captures are dropped and logged rather than slowing your app.
- **Flyway owns the schema.** Migrations `V1` to `V6` are append-only. Never edit one that has been released.

| Layer | Tools |
|---|---|
| Backend | Java 21, Spring Boot 3.5, WebFlux, Spring Data JPA, Flyway, springdoc |
| Database | PostgreSQL 16 (Docker), H2 file database (local), H2 in memory (tests) |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Radix UI, React Router, React Hook Form, Zod |
| CLI | Node 22, TypeScript, no runtime dependencies |
| Tests and CI | JUnit 5, Spring Boot Test, Vitest, Testing Library, GitHub Actions |

```
mockbox/
  backend/    Spring Boot app, Flyway migrations, tests
  frontend/   React dashboard
  cli/        command line tool and CI examples
  scripts/    smoke-test.sh
  docker-compose.yml
  .env.example
```

## Project status

Honest table, because you deserve to know before you rely on it:

| Check | Status |
|---|---|
| Frontend tests, type check, production build | Passing (47 tests) |
| CLI tests and build | Passing (16 tests) |
| Chaos engine, encryption, masking, diffing and OpenAPI parsing (checked in a standalone harness) | 75 checks passing |
| Database migrations `V1` to `V6` on PostgreSQL 16 over existing data | Passing (applied directly with `psql`, not through Flyway) |
| Backend sources type-checked against hand-written stand-ins for Spring and friends | Passing after one real fix. This is **not** a real Spring compile |
| **`mvn clean verify`, JUnit tests, app start-up, runtime JPA behaviour** | **Not yet run** |
| **Docker build and start, smoke test, CI workflows** | **Not yet run** |

Until `mvn clean verify` is green on a normal machine, treat the backend as unproven. Run it, then tell us what happens. That feedback is the most useful contribution right now.

Once the backend is running, `scripts/smoke-test.sh` exercises the main flows end to end against a live instance and cleans up after itself.

## Known limitations

- Mock paths are static: no path variables, wildcards or conditional responses.
- Only `GET`, `POST`, `PUT`, `PATCH` and `DELETE`. Response bodies must be JSON or empty.
- Request bodies are decoded as UTF-8, so binary payloads are not preserved.
- The in-browser tester cannot send a body with `GET` or show `3xx` answers. Use cURL for those.
- Recording covers `/mock/**` only. Body masking handles JSON and form bodies by field name.
- Connection reset works on direct HTTP/1.1 connections. Behind a proxy it usually shows up as a `502`.
- The emergency stop does not cancel delays already in progress.
- Rate-limit counters and chaos caches live in memory, per instance.
- Webhook search covers the address and headers, not the body. Events that chaos touched still count as received.
- One workspace, one shared token. No projects, collections or user accounts.
- Spring Boot 3.5 has reached the end of its open-source support, so plan to move to a supported line.

## Roadmap

Ideas, roughly in order of how much they'd help:

1. Path variables and matching rules on query, header or body
2. Import and export of mock endpoints as JSON
3. A live request stream, retention limits for history and wider body redaction
4. Proper user accounts if shared hosting turns out to matter

Want something else? Open an issue and say what you are trying to do.

## FAQ

**Do I have to host this somewhere?**
No. It is designed to run next to your code. Hosting it publicly is a different job that needs a token, HTTPS and care. See [Security](#security).

**Will it stop my other projects from running?**
No. It only uses ports 8080 and 5173. Anything on other ports is unaffected.

**Can I test an app that is already deployed online?**
Yes. Put its address in a CLI test suite as `baseUrl`, or use the URL target when replaying a recording. Only test systems you own or have permission to test. A deployed app cannot reach your `localhost` mocks though, so for that you would need a tunnel.

**Is it a proxy?**
No. It does not sit between your app and a real API. Your app talks to MockBox instead of the real API, or you send requests to your server from MockBox's tools.

**Where is my data?**
In `backend/data/` (H2 file) for a direct run, or the `postgres-data` volume in Docker. Back it up before upgrading.

**I lost my encryption key.**
Stored secrets can't be recovered. Create a new key and enter the secrets again.

## Troubleshooting

| Problem | Try this |
|---|---|
| `mvn` or `java` not recognised | Install JDK 21 and Maven, then open a **new** terminal |
| `mvn clean verify` fails | Please open an issue with the first error message |
| Dashboard says the server is offline | The backend isn't running or is still starting |
| Port 8080 or 5173 already in use | Stop the other copy (or run `docker compose down`) |
| `404 MOCK_NOT_FOUND` | Check method, exact path, and that you used the `/mock` prefix |
| Requests are slow or failing for no reason | Look for the "Chaos on" badge and turn chaos off |
| Saving a secret variable is refused | Set `MOCKBOX_ENCRYPTION_KEY` and restart the backend |
| Replay is blocked | The target is an internal address. Add it to `MOCKBOX_REPLAY_ALLOWED_TARGETS` if you trust it |
| Docker: `password authentication failed` | The volume remembers the first password. Put the original one back in `.env` |
| A new request isn't in the inspector yet | History is written in the background. Wait a second and refresh |

## Contributing

Contributions are very welcome, and there is plenty to do.

1. Open an issue before large changes so we can agree on the direction.
2. Branch from `main` and keep pull requests small and focused.
3. Add tests. Keep API types in `frontend/src/types` in step with the Java DTOs.
4. Change the database with a **new** Flyway migration. Never edit one that has shipped.
5. Run the checks before you open a pull request:

   ```bash
   cd backend  && mvn clean verify
   cd frontend && npm ci && npx tsc -b && npm test && npm run build
   cd cli      && npm ci && npm test && npm run build
   ```

Good first things to pick up: running the backend and reporting what breaks, adding screenshots to this README, trying the CI examples on your own pipeline, and writing a test for a gap you notice.

## License

[MIT](LICENSE). Use it, change it, ship it.

---

<div align="center">

If MockBox saves you an afternoon, a star on the repo helps other developers find it.

</div>
