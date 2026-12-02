#!/usr/bin/env bash
# End-to-end check against a running MockBox. Creates temporary endpoints and removes them.
# Usage: ./scripts/smoke-test.sh [--restart]   (--restart also verifies persistence via Docker Compose)
# Set MOCKBOX_ADMIN_TOKEN in the environment if the server requires one.
set -uo pipefail

BASE="${BASE_URL:-http://localhost:8080}"
UI="${UI_URL:-http://localhost:5173}"
RUN="/smoke/$(date +%s)-$$"
AUTH=()
[ -n "${MOCKBOX_ADMIN_TOKEN:-}" ] && AUTH=(-H "X-MockBox-Token: $MOCKBOX_ADMIN_TOKEN")
PASS=0; FAIL=0; IDS=(); HOOK_ID=""; RULE_ID=""; SESSION_ID=""; SPEC_ID=""; ENV_ID=""; MASTER_ON=""
TMP="$(mktemp -d)"

cleanup() {
  for id in ${IDS[@]+"${IDS[@]}"}; do
    curl -s -X DELETE ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/endpoints/$id" >/dev/null
  done
  [ -n "$MASTER_ON" ] && curl -s -X PUT ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' "$BASE/api/chaos/master" -d '{"enabled":false}' >/dev/null
  [ -n "$RULE_ID" ] && curl -s -X DELETE ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/chaos/rules/$RULE_ID" >/dev/null
  [ -n "$SESSION_ID" ] && curl -s -X DELETE ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/recordings/$SESSION_ID" >/dev/null
  [ -n "$SPEC_ID" ] && curl -s -X DELETE ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/openapi/documents/$SPEC_ID" >/dev/null
  [ -n "$ENV_ID" ] && curl -s -X DELETE ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/environments/$ENV_ID" >/dev/null
  [ -n "$HOOK_ID" ] && curl -s -X DELETE ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/webhooks/endpoints/$HOOK_ID" >/dev/null
  rm -rf "$TMP"
}
trap cleanup EXIT

check() { # name expected actual
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  ok    $1"
  else FAIL=$((FAIL+1)); echo "  FAIL  $1 (expected $2, got $3)"; fi
}
status() { curl -s -o "$TMP/body" -D "$TMP/headers" -w '%{http_code}' "$@"; }
wait_for_server() {
  for _ in $(seq 1 90); do
    curl -sf "$BASE/api/health" >/dev/null && return 0
    sleep 2
  done
  echo "Server at $BASE did not become healthy."; exit 1
}
create() { # method path status
  local code
  code=$(status -X POST ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' "$BASE/api/endpoints" \
    -d "{\"name\":\"smoke\",\"method\":\"$1\",\"path\":\"$2\",\"statusCode\":$3,\"responseBody\":\"{\\\"via\\\":\\\"$1\\\"}\",\"responseHeaders\":{\"X-Smoke\":\"yes\"}}")
  check "create $1 $2" 201 "$code"
  local id; id=$(grep -o '"id":[0-9]*' "$TMP/body" | head -1 | cut -d: -f2)
  [ -n "$id" ] && IDS+=("$id")
}

wait_for_server
echo "Mock engine"
for m in GET POST PUT PATCH DELETE; do
  create "$m" "$RUN" 202
  check "$m status" 202 "$(status -X "$m" "$BASE/mock$RUN")"
  check "$m body" "{\"via\":\"$m\"}" "$(cat "$TMP/body")"
  check "$m custom header" 1 "$(grep -ci '^x-smoke: yes' "$TMP/headers")"
done
check "unknown path" 404 "$(status "$BASE/mock$RUN/missing")"
check "duplicate rejected" 409 "$(status -X POST ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' "$BASE/api/endpoints" \
  -d "{\"name\":\"dup\",\"method\":\"GET\",\"path\":\"$RUN\",\"statusCode\":200}")"
check "invalid JSON rejected" 400 "$(status -X POST ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' "$BASE/api/endpoints" \
  -d "{\"name\":\"bad\",\"method\":\"GET\",\"path\":\"$RUN/bad\",\"statusCode\":200,\"responseBody\":\"{oops\"}")"
head -c 300000 /dev/zero | tr '\0' x > "$TMP/big"
check "oversized body" 413 "$(status -X POST -H 'Content-Type: text/plain' --data-binary @"$TMP/big" "$BASE/mock$RUN")"
check "disable" 200 "$(status -X PATCH ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/endpoints/${IDS[0]:-0}/toggle")"
check "disabled response" 503 "$(status "$BASE/mock$RUN")"

echo "History and redaction"
status -X POST -H 'Authorization: Bearer smoke-secret' -H 'Cookie: s=smoke-cookie' "$BASE/mock$RUN?token=smoke-query" -d '{"n":1}' >/dev/null
sleep 2
status ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/requests?path=$RUN&method=POST&status=202&size=1" >/dev/null
RID=$(grep -o '"id":[0-9]*' "$TMP/body" | head -1 | cut -d: -f2)
check "request captured" 200 "$(status ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/requests/${RID:-0}")"
check "secrets not stored" 0 "$(grep -cE 'smoke-secret|smoke-cookie|smoke-query' "$TMP/body")"
check "stats" 200 "$(status ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/dashboard/stats")"
check "swagger" 200 "$(status -L "$BASE/swagger-ui.html")"
check "frontend" 200 "$(status "$UI/endpoints")"
check "frontend proxy to mock" 202 "$(status -X PUT "$UI/mock$RUN")"
check "frontend proxy to API" 200 "$(status ${AUTH[@]+"${AUTH[@]}"} -H "Origin: $UI" "$UI/api/endpoints")"

echo "Webhooks"
check "create webhook" 201 "$(status -X POST ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' "$BASE/api/webhooks/endpoints" \
  -d '{"name":"smoke","allowedMethods":["POST"],"retentionMaxEvents":10}')"
HOOK_ID=$(grep -o '"id":[0-9]*' "$TMP/body" | head -1 | cut -d: -f2)
PUBLIC_ID=$(grep -o '"publicId":"[^"]*"' "$TMP/body" | cut -d'"' -f4)
check "webhook received" 200 "$(status -X POST -H 'Authorization: Bearer smoke-hook-secret' -H 'Content-Type: application/json' \
  "$BASE/api/webhooks/inbox/$PUBLIC_ID" -d '{"event":"smoke"}')"
EVENT_ID=$(grep -o '"eventId":[0-9]*' "$TMP/body" | cut -d: -f2)
check "event readable" 200 "$(status ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/webhooks/events/${EVENT_ID:-0}")"
check "webhook secret not stored" 0 "$(grep -c 'smoke-hook-secret' "$TMP/body")"
check "method not allowed" 405 "$(status "$BASE/api/webhooks/inbox/$PUBLIC_ID")"
check "curl export" 200 "$(status ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/webhooks/events/${EVENT_ID:-0}/curl")"
check "unconfirmed replay refused" 400 "$(status -X POST ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' \
  "$BASE/api/webhooks/events/${EVENT_ID:-0}/replay" -d '{"url":"https://example.com/","headers":[],"useOriginalBody":true,"confirmed":false}')"
check "metadata replay blocked" 400 "$(status -X POST ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' \
  "$BASE/api/webhooks/events/${EVENT_ID:-0}/replay" -d '{"url":"http://169.254.169.254/","headers":[],"useOriginalBody":true,"confirmed":true}')"
check "webhook stats" 200 "$(status ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/webhooks/stats")"

echo "Chaos"
api() { # method path [json]
  if [ -n "${3:-}" ]; then status -X "$1" ${AUTH[@]+"${AUTH[@]}"} -H 'Content-Type: application/json' "$BASE$2" -d "$3"
  else status -X "$1" ${AUTH[@]+"${AUTH[@]}"} "$BASE$2"; fi
}
first_id() { grep -o '"id":[0-9]*' "$TMP/body" | head -1 | cut -d: -f2; }
create GET "$RUN/chaos" 200
api GET /api/chaos/status >/dev/null; STATUS_BODY="$(cat "$TMP/body")"
api GET /api/chaos/rules >/dev/null
# Turning on the global switch would also start any rule you have armed, so skip in that case.
if grep -q '"masterEnabled":true' <<<"$STATUS_BODY" || grep -qE '"state":"(ARMED|ACTIVE)"' "$TMP/body"; then
  echo "  skip  chaos checks: chaos is already in use on this server"
else
  check "create rule" 201 "$(api POST /api/chaos/rules "{\"name\":\"smoke\",\"targetType\":\"MOCK\",\"methods\":[\"GET\"],\"pathPattern\":\"$RUN/chaos\",\"probability\":100,\"priority\":1000,\"faultType\":\"ERROR\",\"statusCode\":503,\"latencyMinMs\":0,\"latencyMaxMs\":0,\"rateLimit\":0,\"windowSeconds\":0,\"timeoutMs\":0,\"durationMinutes\":5}")"
  RULE_ID="$(first_id)"
  check "new rule does nothing" 200 "$(status "$BASE/mock$RUN/chaos")"
  check "unconfirmed activation refused" 400 "$(api POST "/api/chaos/rules/${RULE_ID:-0}/activate" '{"confirmed":false}')"
  check "activate rule" 200 "$(api POST "/api/chaos/rules/${RULE_ID:-0}/activate" '{"durationMinutes":2,"confirmed":true}')"
  check "global switch still off" 200 "$(status "$BASE/mock$RUN/chaos")"
  check "turn on" 200 "$(api PUT /api/chaos/master '{"enabled":true,"confirmed":true}')"
  MASTER_ON=1
  check "fault injected" 503 "$(status "$BASE/mock$RUN/chaos")"
  check "fault is labelled" 1 "$(grep -ci '^x-mockbox-chaos:' "$TMP/headers")"
  check "management API unaffected" 200 "$(api GET /api/endpoints)"
  check "emergency stop" 200 "$(api POST /api/chaos/disable-all)"
  MASTER_ON=""
  check "back to normal" 200 "$(status "$BASE/mock$RUN/chaos")"
fi

echo "Recording and replay"
code="$(api POST /api/recordings '{"name":"smoke","maskBodyFields":true,"includeBodies":true}')"
if [ "$code" = 409 ]; then
  echo "  skip  recording checks: a recording is already open"
else
  check "start recording" 201 "$code"
  SESSION_ID="$(first_id)"
  status -H 'Content-Type: application/json' -X POST "$BASE/mock$RUN" -d '{"password":"smoke-recorded-secret"}' >/dev/null
  sleep 2
  check "stop recording" 200 "$(api POST "/api/recordings/${SESSION_ID:-0}/stop")"
  check "export session" 200 "$(api GET "/api/recordings/${SESSION_ID:-0}/export")"
  check "recorded secret masked" 0 "$(grep -c 'smoke-recorded-secret' "$TMP/body")"
  api GET "/api/recordings/${SESSION_ID:-0}/entry-ids" >/dev/null
  ENTRY_ID="$(grep -o '[0-9]\+' "$TMP/body" | head -1)"
  check "unconfirmed traffic replay refused" 400 "$(api POST "/api/recordings/entries/${ENTRY_ID:-0}/replay" '{"target":"LOCAL_MOCKS","confirmed":false}')"
  check "replay to local mocks" 200 "$(api POST "/api/recordings/entries/${ENTRY_ID:-0}/replay" '{"target":"LOCAL_MOCKS","confirmed":true}')"
fi

echo "Environments and OpenAPI"
check "create environment" 201 "$(api POST /api/environments "{\"name\":\"smoke-$$\",\"type\":\"TESTING\",\"baseUrl\":\"https://example.com\",\"variables\":[],\"defaultHeaders\":[],\"auth\":{\"type\":\"NONE\"}}")"
ENV_ID="$(first_id)"
check "system status" 200 "$(api GET /api/system/status)"
check "import OpenAPI" 201 "$(api POST /api/openapi/documents '{"content":"openapi: 3.0.3\ninfo: {title: Smoke, version: \"1\"}\npaths:\n  /smoke:\n    get:\n      responses:\n        \"200\": {description: ok}\n","fileName":"smoke.yaml"}')"
SPEC_ID="$(first_id)"
check "invalid OpenAPI rejected" 400 "$(api POST /api/openapi/documents '{"content":"swagger: \"2.0\""}')"

if [ "${1:-}" = "--restart" ]; then
  echo "Persistence across restart"
  docker compose restart postgres backend >/dev/null
  sleep 3; wait_for_server
  check "endpoint survives restart" 202 "$(status -X PUT "$BASE/mock$RUN")"
  check "history survives restart" 200 "$(status ${AUTH[@]+"${AUTH[@]}"} "$BASE/api/requests/${RID:-0}")"
fi

echo "passed=$PASS failed=$FAIL"
[ "$FAIL" -eq 0 ]
