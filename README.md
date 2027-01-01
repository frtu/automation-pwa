# Personal Assistant

A self-hosted AI assistant, used from a phone or desktop as an installable web app. The agent works
autonomously inside a locked-down container and asks before it reaches a new network host.

> **Status:** the Engine and App pass their automated tests. The container setup and its isolation
> have not been verified yet; see [known limitations](docs/known-limitations.md).

| Module                       | Responsibility                                    |
| ---------------------------- | ------------------------------------------------- |
| [app](app/README.md)         | React PWA. Talks only to the Engine API           |
| [engine](engine/README.md)   | Agent (Pi SDK), sessions, permissions, files, API |
| [runtime](runtime/README.md) | Docker Compose, isolation, configuration, scripts |

## Quick start

Needs a 64-bit machine, Docker Engine 25+, Compose 2.24+, about 10 GB of free disk for building, and
a model provider key.

```bash
runtime/scripts/init.sh          # creates runtime/.env with a random access token
$EDITOR runtime/.env             # set LLM_API_KEY
cd runtime
docker compose build
docker compose up -d --wait
scripts/verify-security.sh
```

Open <http://localhost:8080> and sign in with `ACCESS_TOKEN` from `runtime/.env`. For an iPhone, add
HTTPS first: see [deployment](docs/deployment.md#https-and-iphone).

## Security in short

Commands chosen by the model run in a `sandbox` container without credentials, Engine state or a
route to the Engine. Outbound traffic passes allowlisting proxies that refuse private addresses.
Approvals are enforced in Engine code. Read the [security model](docs/security.md) before exposing it.

## Development

Needs Node.js 24 and pnpm 12.

```bash
pnpm install
pnpm check      # format, lint, types, tests
```

## Documentation

[Architecture](docs/architecture.md) · [API](docs/api.md) · [Security](docs/security.md) ·
[Permissions](docs/permissions.md) · [File exchange](docs/file-exchange.md) ·
[Configuration](docs/configuration.md) · [Deployment](docs/deployment.md) ·
[Development](docs/development.md) · [Troubleshooting](docs/troubleshooting.md) ·
[Known limitations](docs/known-limitations.md) · [Specifications](specs/)
