#!/usr/bin/env bash
# Deploys the real images with a scripted model in a separate Compose project, drives them through
# the published port, runs verify-security.sh, and removes everything it created.
# Needs Node.js 24, internet access, and built images (docker compose build). About one minute.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT=personal-assistant-e2e
export E2E_PORT=${E2E_PORT:-18080}
E2E_DIR=$(mktemp -d "${TMPDIR:-/tmp}/pa-e2e.XXXXXX")
export E2E_DIR
mkdir -p "$E2E_DIR"/data "$E2E_DIR"/exchange/{incoming/uploads,incoming/documents,outgoing/reports,shared}
token=e2e-token-e2e-token-e2e-token-e2e-token
printf 'ACCESS_TOKEN=%s\nLLM_MODEL=mock\nPUID=%s\nPGID=%s\n' "$token" "$(id -u)" "$(id -g)" > "$E2E_DIR/env"

compose() {
  docker compose -p "$COMPOSE_PROJECT" --env-file "$E2E_DIR/env" \
    -f docker-compose.yml -f e2e/docker-compose.e2e.yml "$@"
}
cleanup() {
  local code=$?
  if [[ $code -ne 0 ]]; then compose logs --tail 40 || true; fi
  compose down --volumes --timeout 3 > /dev/null 2>&1 || true
  rm -rf "$E2E_DIR"
  exit "$code"
}
trap cleanup EXIT

compose up -d --wait --no-build
node e2e/check.ts first "http://127.0.0.1:$E2E_PORT" "$token"
scripts/verify-security.sh
compose down --timeout 5
compose up -d --wait --no-build
node e2e/check.ts second "http://127.0.0.1:$E2E_PORT" "$token"
echo "End-to-end run passed."
