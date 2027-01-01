# Deployment

Requirements: 64-bit Linux (amd64 or arm64), Docker Engine 25+, Compose 2.24+, 2 GB of memory for the
platform. The steps are in the [README](../README.md#quick-start).

**Raspberry Pi:** use a 64-bit OS; the Node.js 24 image does not exist for 32-bit ARM. Memory limits
may require enabling the memory cgroup in the boot configuration; the verification script reports
whether they work.

## HTTPS and iPhone

iOS allows service workers only over HTTPS. Keep the port on loopback and put a proxy in front that
sets `X-Forwarded-Proto` and keeps the `Host` header. With Tailscale on the server, for example:

```bash
tailscale serve --bg 8080
```

Open the address it prints in Safari, then Share → Add to Home Screen. Do not publish the platform on
the open internet.

## Upgrade and backup

```bash
git pull && cd runtime && docker compose build && docker compose up -d --wait
scripts/verify-security.sh
```

Stop the platform and copy `runtime/data`, `runtime/exchange` and `runtime/.env`. The workspace
volume holds only the agent's working files.
