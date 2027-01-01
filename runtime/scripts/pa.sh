#!/usr/bin/env bash
# Shortcuts for the Compose commands documented in runtime/README.md.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  build) docker compose build ;;
  start) docker compose up -d --wait ;;
  stop) docker compose down ;;
  logs) shift; docker compose logs -f "$@" ;;
  status) docker compose ps ;;
  *) echo "Usage: $0 build|start|stop|logs [service]|status" >&2; exit 2 ;;
esac
