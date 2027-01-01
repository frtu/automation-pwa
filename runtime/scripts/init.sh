#!/usr/bin/env bash
# Prepares folders and .env. Safe to run again: an existing .env is never changed.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p data logs exchange/incoming/{uploads,documents} \
  exchange/outgoing/{reports,exports,generated} exchange/shared
chmod 700 data

if [[ -e .env ]]; then
  echo ".env already exists; left unchanged."
  exit 0
fi
if [[ $(id -u) -eq 0 ]]; then
  echo "Run this as the regular user who will own the files, not as root." >&2
  exit 1
fi

token=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
umask 077
sed -e "s/^ACCESS_TOKEN=.*/ACCESS_TOKEN=${token}/" \
  -e "s/^PUID=.*/PUID=$(id -u)/" -e "s/^PGID=.*/PGID=$(id -g)/" .env.example > .env
echo "Created runtime/.env with a random ACCESS_TOKEN. Now set LLM_API_KEY in it."
