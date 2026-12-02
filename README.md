# MockBox

A local-first API mocking, request inspection, webhook debugging, chaos testing and traffic replay studio. Define an endpoint, point your app at it, and see exactly what your app sent.

## The problem

Building against a third-party API is slow when it is unfinished, rate-limited, paid, flaky, or hard to push into an error state. MockBox gives you an endpoint on your own machine that returns the status, headers and JSON you choose, and records every call made to it.

## Features

- Mock `GET`, `POST`, `PUT`, `PATCH` and `DELETE` on any static path under `/mock`
- Custom status codes (200–599), response headers and JSON bodies
- Enable, disable, edit and delete endpoints without restarting
- Request inspector with headers, query parameters, bodies, response snapshots, filters and pagination
- Redaction of sensitive headers and query parameters before storage
- Built-in tester that sends real HTTP requests, plus "Copy as cURL"
- Dashboard computed from stored data
- Dark and light themes, endpoint search (`Ctrl/⌘ K`)
- Swagger UI for the management API
- **Webhook Inspector:** unique inbox URLs, optional secret, expiry and retention, live event list, search and filters, JSON viewer, raw download, replay with confirmation and separate history, and cURL export
- **Chaos testing:** delays, HTTP errors, rate limits, timeouts and connection resets, with matching rules, priority, probability, auto-expiry, logs and an emergency stop
- **Traffic recorder:** record `/mock/**` calls into sessions, mask sensitive fields, export, replay on request and compare responses
- **OpenAPI 3.0/3.1 import:** browse operations and create mock endpoints from them
- **Environments:** base URLs, variables, headers and authentication, with encrypted secrets
- **Command line tool** with test suites, JUnit and JSON reports, and CI examples

## Technology stack

| Layer | Tools |
|---|---|
| Backend | Java 21, Spring Boot 3.5, WebFlux (Reactor Netty), Spring Data JPA, Flyway, Bean Validation, springdoc |
| Database | PostgreSQL 16 (Docker), H2 file database (local), H2 in memory (tests) |
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui-style components on Radix, Lucide, React Router, React Hook Form, Zod, CodeMirror |
| Tests and CI | JUnit 5, Mockito, Spring Boot Test, Vitest, Testing Library, GitHub Actions |

## Architecture

```mermaid
flowchart LR
  App[Your application] -->|ANY /mock/**| Router
  Browser --> UI["Frontend :5173<br/>(nginx or Vite proxy)"]
  UI -->|/api/** and /mock/**| Backend
  subgraph Backend["Spring WebFlux :8080"]
    Router[RouterFunction] --> Handler[MockRequestHandler]
    Handler -. async .-> Capture[RequestCaptureService]
    Filter[ManagementAccessFilter] --> API[REST controllers] --> Services
  end
  Handler --> DB[(PostgreSQL / H2)]
  Capture --> DB
  Services --> DB
```

- **One generic route.** A single `RouterFunction` handles every method under `/mock/**` and looks up the endpoint by method and path.
- **No route conflicts.** Management APIs live under `/api`. A mock configured as `/api/endpoints` is served at `/mock/api/endpoints`.
- **Non-blocking server, blocking database.** JPA work runs on Reactor's bounded elastic scheduler.
- **Capture is asynchronous.** A small bounded pool writes history. A new record can appear a moment after the response. If the queue (1000) fills, captures are dropped and logged.

## Screenshots

None are included yet.

## Docker quickstart

Requires Docker with Compose v2.

```bash
docker compose up --build        # add -d to run in the background
docker compose ps                # all three services should become "healthy"
docker compose logs -f backend
docker compose down              # stop; data is kept
```

| Service | URL |
|---|---|
| Dashboard | http://localhost:5173 |
| Backend and mocks | http://localhost:8080 |
| Swagger UI | http://localhost:8080/swagger-ui.html |

Ports are bound to `127.0.0.1` only. Data persists in the `postgres-data` volume. `docker compose down` keeps it; `docker compose down -v` deletes it.

`.env` is optional. Copy `.env.example` to `.env` only if you do not already have one. Set `POSTGRES_PASSWORD` **before the first start**, because PostgreSQL keeps the original password in its volume.

**Persistence.** The database lives in the `postgres-data` volume. Back it up before upgrading:

```bash
docker compose exec -T postgres pg_dump -U mockbox mockbox > mockbox-backup.sql
```

**Docker troubleshooting**

| Symptom | What to do |
|---|---|
| Backend stays `starting` or `unhealthy` | Run `docker compose logs backend` and look for the first error |
| `password authentication failed` | The volume keeps the first password. Restore it in `.env` |
| `port is already allocated` | Stop whatever uses 5173 or 8080, including a local `mvn spring-boot:run` |
| Saving a secret variable is refused | Set `MOCKBOX_ENCRYPTION_KEY`, then run `docker compose up -d` |
| Backend stops with an encryption key message | The key must be 32 bytes in Base64 |
| Replay to an app on your computer is blocked | Use `host.docker.internal:PORT` and add it to `MOCKBOX_REPLAY_ALLOWED_TARGETS` |

## Local installation (without Docker)

Requires JDK 21, Maven 3.9+ and Node 22+.

```bash
# Terminal 1: backend with an H2 file database in backend/data/
cd backend
mvn spring-boot:run

# Terminal 2: frontend
cd frontend
npm ci
npm run dev
```

### Windows PowerShell

Check the tools first with `java -version`, `mvn -version` and `node -v`.

```powershell
# Terminal 1: backend, http://localhost:8080
cd mockbox\backend
mvn clean verify
mvn spring-boot:run
```

```powershell
# Terminal 2: frontend, http://localhost:5173
cd mockbox\frontend
npm ci
npm run dev
```

```powershell
# Optional: command line tool
cd mockbox\cli
npm ci
npm run build
node dist/main.js --help
```

To store secret environment variables, create a key **once** and keep it somewhere safe. Stored secrets cannot be read without the same key.

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)

# In every backend terminal, before starting, with the value you saved:
$env:MOCKBOX_ENCRYPTION_KEY = "<your saved key>"
mvn spring-boot:run
```

`.env` is read by Docker Compose, not by `mvn spring-boot:run`.

**Upgrading from an earlier phase.** Extract into a new folder. Stop the old backend, back up its `backend\data` folder, and copy that folder into the new `backend` folder. Flyway then applies the new migrations (V2 to V6) at startup.

To use your own PostgreSQL, set `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD`. Frontend options: `BACKEND_PROXY_TARGET`, `VITE_PUBLIC_MOCK_BASE_URL` and `VITE_GITHUB_URL` (set the last one to your repository).

## Example mock endpoint

```bash
curl -X POST http://localhost:8080/api/endpoints \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Get User",
    "method": "GET",
    "path": "/api/users/1",
    "statusCode": 200,
    "responseBody": "{\"id\":1,\"name\":\"John Doe\",\"email\":\"john@example.com\",\"role\":\"developer\"}",
    "responseHeaders": {"X-Mock": "true"}
  }'

curl -i http://localhost:8080/mock/api/users/1
```

A `POST` endpoint with a JSON payload:

```bash
curl -X POST http://localhost:8080/api/endpoints \
  -H 'Content-Type: application/json' \
  -d '{"name":"Create payment","method":"POST","path":"/api/payments","statusCode":201,
       "responseBody":"{\"success\":true,\"payment_id\":\"pay_12345\",\"status\":\"completed\"}"}'

curl -i -X POST http://localhost:8080/mock/api/payments \
  -H 'Content-Type: application/json' \
  -d '{"amount": 4999, "currency": "INR"}'
```

## Webhook Inspector

1. Open **Webhook Endpoints**, choose **New webhook** and copy its URL.
2. Send a request to it:
   ```bash
   curl -i -X POST 'http://localhost:8080/api/webhooks/inbox/<id>' \
     -H 'Content-Type: application/json' -d '{"event":"payment.success"}'
   ```
3. Open **Webhook Events**. The list checks for new events every 3 seconds.

Internet services cannot reach `localhost`. To receive from a real provider you need a tunnel or a deployed server. Read [Security](#security) first, and set `MOCKBOX_PUBLIC_BASE_URL` so copied URLs are correct.

| Situation | Response |
|---|---|
| Stored successfully (saved before the reply is sent) | `200` `{"received":true,"eventId":1}` |
| Unknown URL (not recorded) | `404` |
| Over the rate limit (not recorded) | `429` |
| Disabled, expired, bad secret, method not allowed, body too large | `403`, `410`, `401`, `405`, `413` (recorded without the body) |
| The event could not be stored | `503`, so the sender can retry |

A secret can be sent as an `X-Webhook-Secret` header, a Bearer token, or a `?token=` query parameter. Only a salted hash is stored.

**Replay** happens only when you press Replay, review the destination and confirm. MockBox never replays on its own. Redirects are not followed. Rejected events cannot be replayed. Redacted headers are left out, so you must re-enter any the destination needs.

Replay blocks local and private addresses unless the exact `host:port` is listed:

```powershell
$env:MOCKBOX_REPLAY_ALLOWED_TARGETS = "localhost:3000"   # comma-separated
mvn spring-boot:run
```

Link-local and cloud metadata addresses and MockBox's own port stay blocked even if listed. Inside Docker, `localhost` means the backend container. To reach an app on your computer, use `host.docker.internal:3000` as both the destination and the allowed entry.

**cURL export** uses bash syntax. On Windows, run it in Git Bash or WSL. Stored sensitive values appear as `[REDACTED]`.

| Variable | Default | Meaning |
|---|---|---|
| `MOCKBOX_PUBLIC_BASE_URL` | `http://localhost:8080` | Base of the webhook URLs shown in the app |
| `MOCKBOX_WEBHOOK_MAX_BODY_BYTES` | `524288` | Largest webhook body (maximum 1048576) |
| `MOCKBOX_WEBHOOK_RATE_LIMIT` | `300` | Requests per minute for each webhook |
| `MOCKBOX_REPLAY_ALLOWED_TARGETS` | empty | Internal `host:port` destinations replay may reach |

## Chaos testing

Chaos is off on a new installation. A request is affected only when the **global switch is on** and a **rule is activated**. New rules are saved turned off, and every activation expires.

1. **Chaos Rules → New rule.** Choose the target (mock endpoints or one webhook), methods, path (`*` is one segment, a final `/**` is any depth), optional header, probability, priority and fault.
2. **Global Controls:** turn chaos on.
3. Activate the rule and choose how long it stays active.
4. Read **Execution Logs**. **Disable all chaos** stops everything at once.

| Fault | Effect |
|---|---|
| Delay | The normal response, later |
| HTTP error | 400, 401, 403, 404, 408, 500, 502, 503 or 504, with an optional body and headers |
| Rate limit | `429` after the allowed number of requests in a window, optionally per client with `Retry-After` |
| Timeout | Waits, then returns 408 or 504, or closes the connection |
| Connection reset | Closes the connection without a response |

Higher priority is tried first, then the older rule. A request receives at most one fault. Injected responses carry `X-MockBox-Chaos` and `X-MockBox-Request-Id`. Chaos applies only to `/mock/**` and webhook inbox deliveries, never to the management API. Rejected webhook deliveries are not affected.

## Traffic recorder

Choose **Start recording**, send requests to your mocks, then stop. One session can be open at a time, with up to 1,000 requests. Recording covers **only `/mock/**` traffic**. MockBox is not a proxy and cannot record calls your app sends elsewhere.

Sensitive headers are masked. You can also mask sensitive JSON and form fields by name, or leave bodies out. Recorded paths are stored without the `/mock` prefix.

Nothing replays by itself. You choose a target (local mocks, an environment or a URL), review it and confirm. Masked headers and query values are not sent; re-enter any the target needs. Environment variables are filled in only in values you type for the replay, not in recorded content. The destination rules from Webhook Inspector also apply. A session replay is sent one request at a time by the browser or the CLI, and stops if you close it.

## OpenAPI import

Upload a JSON or YAML file up to 1 MB, paste it, or give a public URL. OpenAPI 3.0 and 3.1 are supported; Swagger 2.0 is not. You can browse operations, schemas and examples, export the original and create mock endpoints for chosen operations. Existing endpoints are skipped, not overwritten. Paths with parameters become fixed example paths, because mock paths are static. Validation is structural, not full schema validation, and external `$ref` files are not followed. Up to 50 APIs can be stored.

## Environments

An environment holds a base URL, variables used as `{{name}}`, default headers and authentication (none, bearer, basic or API key). Secret variables are encrypted with AES-256-GCM, are never sent back to the browser, and are left out of exports unless you ask for them and confirm. **An export that includes secrets contains them in plain text.** Sensitive headers and authentication must refer to a secret variable; literal secrets are refused.

Environment variables are used by traffic replay and the CLI, not by webhook replay.

## Command line and CI

See [`cli/README.md`](cli/README.md) for commands, the suite format and exit codes. `cli/examples/` has a sample suite and GitHub Actions, GitLab CI and Jenkins files. The CI examples have not been run on those services.

## Deployment

MockBox is a single-instance tool with one shared access token and no user accounts. Do not offer it as a public multi-user service.

1. Use a host with Docker and keep the Compose ports on `127.0.0.1`.
2. Put an HTTPS reverse proxy in front that forwards to `127.0.0.1:5173` for the dashboard and `127.0.0.1:8080` for mocks and webhooks.
3. In `docker-compose.yml`, set `MOCKBOX_ALLOW_UNAUTHENTICATED` to `"false"`, change `MOCKBOX_ALLOWED_ORIGINS` to your dashboard address, and change the frontend build argument `VITE_PUBLIC_MOCK_BASE_URL` to your public backend address.
4. In `.env`, set a long random `MOCKBOX_ADMIN_TOKEN`, a strong `POSTGRES_PASSWORD`, `MOCKBOX_PUBLIC_BASE_URL`, and `MOCKBOX_ENCRYPTION_KEY` if you use secrets.
5. Add rate limiting and access logging at the proxy. Do not let the proxy log tokens, cookies or webhook query strings.
6. `docker compose up -d --build`, then run the smoke test.
7. Back up the database and, separately, the encryption key.

Chaos connection resets usually become `502` responses behind a proxy.

## Behaviour reference

| Situation | Response |
|---|---|
| No endpoint for that method and path | `404` `MOCK_NOT_FOUND` |
| Endpoint disabled | `503` `ENDPOINT_DISABLED` |
| Request body over the limit (default 256 KB) | `413` `PAYLOAD_TOO_LARGE` |
| Database lookup fails | `503` `DATABASE_ERROR` |

All of these requests are captured when the database is available.

**Paths** are matched exactly and are case-sensitive. A trailing slash is ignored. Query strings do not affect matching. Path variables, wildcards, percent-encoding and a leading `/mock` are not allowed.

**Response bodies** must be a single valid JSON value, or empty. `204`, `205` and `304` cannot have a body. `Content-Type` defaults to `application/json`.

**Reserved response headers:** transport headers (`Content-Length`, `Connection`, `Transfer-Encoding`, …), `Set-Cookie`, `Clear-Site-Data`, `Strict-Transport-Security` and `Access-Control-*` cannot be configured. MockBox always adds `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`, so mock content cannot run scripts on the MockBox origin.

**CORS:** `/mock/**` accepts any origin without credentials, and answers preflight requests itself.

**Statistics:** "successful" means a status below 400. A deliberately mocked `500` counts as failed.

## API documentation

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/endpoints` | List endpoints |
| GET | `/api/endpoints/{id}` | Get one |
| POST | `/api/endpoints` | Create (`409` on duplicate method and path) |
| PUT | `/api/endpoints/{id}` | Replace |
| DELETE | `/api/endpoints/{id}` | Delete (history is kept) |
| PATCH | `/api/endpoints/{id}/toggle` | Enable or disable |
| GET | `/api/dashboard/stats` | Counts and average response time |
| GET | `/api/requests` | Search history: `method`, `status`, `path`, `endpointId`, `from`, `to`, `page`, `size` (max 100) |
| GET | `/api/requests/{id}` | Request detail |
| DELETE | `/api/requests` | Clear history |
| GET | `/api/health` | Status and version |
| ANY | `/mock/**` | Mock traffic (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) |
| GET | `/api/webhooks/stats` | Dashboard counts: `since` (start of today) |
| GET, POST | `/api/webhooks/endpoints` | List or create webhooks |
| GET, PUT, DELETE | `/api/webhooks/endpoints/{id}` | Read, replace or delete (also deletes its events and replays) |
| PATCH | `/api/webhooks/endpoints/{id}/toggle` | Enable or disable |
| GET | `/api/webhooks/events` | Search: `endpointId`, `method`, `status`, `result`, `q` (URL and headers), `from`, `to`, `sort`, `page`, `size` |
| DELETE | `/api/webhooks/events` | Clear all events, or one webhook's with `endpointId` |
| GET, DELETE | `/api/webhooks/events/{id}` | Read or delete one event |
| GET | `/api/webhooks/events/{id}/body` | Download the stored body bytes |
| GET | `/api/webhooks/events/{id}/curl` | Masked cURL command, optional `url` |
| POST | `/api/webhooks/events/{id}/replay` | Replay; requires `"confirmed": true` |
| GET | `/api/webhooks/replays` | Replay history: `eventId`, `page`, `size` |
| GET | `/api/webhooks/replays/{id}` | Replay request and response |
| GET, POST, PUT, PATCH, DELETE | `/api/webhooks/inbox/{publicId}` | Public webhook receiver |

### Chaos

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/chaos/status` | Global switch, active rule count and server limits |
| PUT | `/api/chaos/master` | Turn the global switch on (needs `confirmed`) or off |
| POST | `/api/chaos/disable-all` | Emergency stop |
| GET, POST | `/api/chaos/rules` | List or create rules |
| GET, PUT, DELETE | `/api/chaos/rules/{id}` | Read, replace or delete |
| POST | `/api/chaos/rules/{id}/duplicate` | Copy a rule |
| POST | `/api/chaos/rules/{id}/activate` | Activate for a duration; needs `confirmed` |
| POST | `/api/chaos/rules/{id}/deactivate` | Turn off |
| GET | `/api/chaos/stats` | Dashboard figures |
| GET | `/api/chaos/endpoints` | Rules for each mock endpoint |
| GET, DELETE | `/api/chaos/executions` | Search or clear execution logs |
| GET | `/api/chaos/executions/{id}` | One log entry |

### Environments

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/api/environments` | List or create |
| GET, PUT, DELETE | `/api/environments/{id}` | Read, replace or delete |
| POST | `/api/environments/{id}/duplicate` | Copy |
| PUT | `/api/environments/active` | Set the active one with `?id=`; omit `id` to clear |
| POST | `/api/environments/{id}/export` | Export; secrets only with `includeSecrets` and `confirmed` |
| POST | `/api/environments/import` | Import an exported file |

### Recording and replay

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/api/recordings` | List sessions or start one |
| GET, DELETE | `/api/recordings/{id}` | Read or delete |
| POST | `/api/recordings/{id}/pause`, `/resume`, `/stop` | Control recording |
| GET | `/api/recordings/{id}/export` | Export a session |
| GET | `/api/recordings/{id}/entries` | Search recorded requests |
| GET | `/api/recordings/{id}/entry-ids` | Ids in order, for a session replay |
| GET | `/api/recordings/entries/{entryId}` | Recorded request and response |
| POST | `/api/recordings/entries/{entryId}/replay` | Replay one request; needs `confirmed` |
| GET | `/api/recordings/replays` | Replay history |
| GET | `/api/recordings/replays/{replayId}` | Comparison with the original |

### OpenAPI and system

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/api/openapi/documents` | List or import |
| GET, DELETE | `/api/openapi/documents/{id}` | Browse or delete |
| GET | `/api/openapi/documents/{id}/export` | Download the original |
| POST | `/api/openapi/documents/{id}/mocks` | Create mocks for chosen operations |
| GET | `/api/system/status` | Security-related configuration, without secrets |

Errors share one shape:

```json
{"timestamp":"…","status":409,"code":"DUPLICATE_ENDPOINT","message":"…","path":"/api/endpoints",
 "details":[{"field":"path","message":"…"}]}
```

## Security

MockBox is built for your own machine.

- The backend binds to `127.0.0.1` by default.
- Without a token, the management API accepts only allowed `Host` names, which blocks DNS-rebinding attacks. A `Host` header can be forged by a direct client, so this is **not** authentication.
- The server refuses to start on a non-loopback address unless `MOCKBOX_ADMIN_TOKEN` is set or `MOCKBOX_ALLOW_UNAUTHENTICATED=true`. Compose sets the latter because its ports are published to loopback only.
- **Before exposing MockBox:** set a long random `MOCKBOX_ADMIN_TOKEN`, set `MOCKBOX_ALLOW_UNAUTHENTICATED` to `false`, update `MOCKBOX_ALLOWED_ORIGINS`, use HTTPS in front of it, and rebuild with the right `VITE_PUBLIC_MOCK_BASE_URL`. Enter the token on the Settings page. `/mock/**`, `/api/webhooks/inbox/{id}`, `/api/health` and the API docs stay public. Anyone who can reach a mock or a webhook URL can add records. Everything else under `/api/webhooks` needs the token. The token is one shared secret, not user accounts.
- Authorization, cookie, and token-, secret-, password-, key- and session-like **header and query parameter names** are redacted before storage.
- **Request history bodies are stored as sent.** So are secrets embedded in URL paths or in unusually named headers. Do not send real credentials.
- The server sends outbound requests only for webhook replays and traffic replays you confirm, and for an OpenAPI URL you ask it to import. The destination is checked, the connection goes to the checked IP address, and redirects are not followed. Anyone with management access can send replays to public addresses, so protect that access.
- A webhook URL is a bearer credential. Use a secret where the sender supports one.
- Webhook signature headers are redacted, so MockBox cannot verify HMAC signatures, and a replay will not carry them.
- Webhook bodies and replay request and response bodies are stored as sent or received. They may contain secrets. They are Base64-encoded, **not encrypted**.
- Recording masks sensitive headers, and optionally JSON and form body fields, by name. This cannot find every secret.
- Environment secrets are encrypted at rest. Anyone with management access can export them, so protect that access. Keep the encryption key out of the repository and backups of the database.
- The CLI stores its access token unencrypted in your user profile. Requests the CLI sends from a recorded session do not pass through the server's destination rules.
- History is not pruned automatically. Clear it when it grows.

## Testing

```bash
cd backend && mvn verify            # unit and integration tests on H2
cd frontend && npm test && npm run build

# against a running stack; --restart also checks persistence (Docker Compose only)
./scripts/smoke-test.sh --restart
```

```bash
cd cli && npm ci && npm test && npm run build
```

To run backend integration tests on PostgreSQL, set `TEST_DATASOURCE_URL`, `TEST_DATASOURCE_USERNAME` and `TEST_DATASOURCE_PASSWORD`. **The tests delete all data in that database.** CI runs both variants and the smoke test.

### Verification status

| Check | Result |
|---|---|
| Frontend tests, type-check and production build | Passed (47 tests) |
| CLI tests and build (tests use a stand-in server) | Passed (16 tests) |
| Pure-Java logic: chaos engine, encryption, variables, masking, diff, OpenAPI parsing (temporary harness) | 75 checks passed |
| Webhook destination rules, HTTP client, header rules, limiter, cURL escaping (temporary harness, run during Phase 2) | 55 checks passed |
| Migrations V1 to V6 on PostgreSQL 16 over existing data | Passed (applied with `psql`, not Flyway; H2 not tested) |
| Entity classes against migrated columns (script) | 13 entities, no mismatches |
| Main Java sources type-checked with `javac` against **hand-written stand-ins** for Spring, Jakarta, Reactor, Netty and Swagger (real Jackson, SLF4J, SnakeYAML) | Passed after fixing one compile error. **This is not a real compile against those libraries** |
| Bean constructor dependencies, derived repository method names, duplicate controller routes (script) | No problems found |
| Shared frontend data types against backend record fields (script) | 42 types, field names match |
| New and webhook screens in Chromium at 1440, 1100, 768 and 375 px | No page overflow or console errors, using a temporary stand-in API |
| Compose file, shell script syntax, YAML files | Parsed |
| Backend test sources | Only partly checked; JUnit 5 was unavailable |
| **Real Maven compile, JUnit tests, application start** | **Not yet run** (Maven Central was unreachable where this was written) |
| **JPA queries and Spring wiring at runtime, frontend against the real backend** | **Not yet run** |
| **Docker build and startup, smoke test, CI workflow and CI examples** | **Not yet run** |

Do not treat the backend as working until `mvn clean verify` passes. Remove this section once CI is green.

## Project structure

```
mockbox/
  backend/src/main/java/com/mockbox/
    config controller service repository entity dto mapper exception engine validation
    outbound chaos env traffic openapi
  backend/src/main/resources/db/migration/
  frontend/src/
    components pages layouts services hooks types utils test
  cli/                      command line tool and CI examples
  scripts/smoke-test.sh
  .github/workflows/ci.yml
  docker-compose.yml  .env.example
```

## Known limitations

- Static paths only; no path variables, wildcards or conditional responses
- Only the five listed methods; no `HEAD` or custom `OPTIONS` mocks
- JSON or empty response bodies only
- The in-browser tester cannot send a body with `GET`, cannot set custom request headers, and cannot display `3xx` responses (use cURL). It shows round-trip time; history shows server processing time
- Request bodies are decoded as UTF-8, so binary payloads are not preserved
- Single workspace and one shared token: no projects, collections or user accounts, and no `projects list` CLI command
- Recording covers only `/mock/**`; MockBox is not a proxy
- Body masking works only for JSON and form bodies, by field name
- Session replay is driven by the browser or CLI and stops if it is closed
- Connection reset works on direct HTTP/1.1 connections; proxies usually answer `502`. Closed connections appear only in the chaos log
- The emergency stop does not cancel delays already in progress
- Chaos counters and the short rule cache are held in memory, per instance
- Webhook events affected by chaos are still marked as received
- Webhook search does not look inside bodies
- The webhook rate limit is held in memory, per backend instance
- The raw request view is rebuilt from stored data; header order and casing may differ
- The source IP is the proxy's address when behind a proxy or Docker
- Rejected deliveries keep at most 50 records per webhook, without bodies
- An oversized upload may see a connection reset instead of the `413` reply
- The live event list polls; it is not a push stream
- Spring Boot 3.5 has reached the end of its open-source support. Plan a move to a supported release line

## Roadmap

1. Path variables and match rules on query, header or body
2. JSON import and export of mock endpoints
3. Live request stream, history retention limits, wider body redaction

## Contributing

1. Open an issue before large changes.
2. Branch from `main` and keep pull requests focused.
3. Add tests. Keep API types in `frontend/src/types/api.ts` in step with the Java DTOs.
4. Change the schema with a new Flyway migration; never edit a released one.
5. Run the tests above before opening a pull request.

## License

[MIT](LICENSE)
