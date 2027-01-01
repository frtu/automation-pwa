# Implementation Plan: Personal Assistant Platform

**Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md) | **Covers**: specs 001–008

One integrated plan covers all eight specifications, because they describe one deployable increment
and share their dependency order. Later features get their own plan in their own directory.

## Summary

A React PWA served by nginx, which also proxies the API to a Node.js Engine. The Engine hosts the Pi
Agent SDK and holds all state and credentials. Tools chosen by the model execute in a separate
sandbox container, reached over a Unix socket. All outbound traffic passes allowlisting proxies.

## Technical Context

**Language/Version**: TypeScript 6.0, Node.js 24
**Primary Dependencies**: Pi Coding Agent SDK 1.12.0, Fastify 5, Zod 4, React 19, Vite 8
**Storage**: Files under `/engine-data` and the exchange folders
**Testing**: Vitest; shell verification against running containers
**Target Platform**: Linux amd64/arm64 with Docker Engine 25+; Safari on iOS 16.4+ and current desktop browsers
**Project Type**: Web application plus deployment package
**Performance Goals**: First streamed token is delayed by less than 100 ms over the provider
**Constraints**: 2 GB memory in total; non-root, read-only containers
**Scale/Scope**: One owner, a few concurrent sessions

## Constitution Check

| Principle                                     | Result                                                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| I, VIII, X Security, permissions, host access | Pass: sandbox split, proxies, code-enforced policy                            |
| II, III Separation, modularity                | Pass: contract types are the only App/Engine link; Pi confined to three files |
| IV, V Types, tests                            | Pass: Zod at each boundary; adversarial tests                                 |
| VII Minimal complexity                        | Pass with justified entries below                                             |
| IX Reproducible                               | Pass: lockfile, digests                                                       |

## Runtime Topology

See [docs/architecture.md](../../docs/architecture.md) for the diagram. Five containers, two images
(`engine/Dockerfile` has an `engine` and a `sandbox` target; `app/Dockerfile` builds `web`):
`web`, `engine`, `sandbox`, `egress-engine`, `egress-sandbox`.

## Project Structure

```text
app/src/{components,features/{chat,sessions,files,approvals},hooks,pages,services,stores,styles,types}
engine/src/{agents,api,config,files,infrastructure,memory,orchestration,permissions,sessions,tools}
runtime/{docker-compose.yml,.env.example,config,scripts,data,exchange}
docs/  specs/  .specify/
```

## Dependency Order

1. Workspace, lint, types → 2. API contract → 3. Files, permissions, sessions → 4. Sandbox worker and
   proxies → 5. Pi adapter and orchestration → 6. HTTP API → 7. Images and Compose → 8. PWA →
2. Security verification → 10. Documentation and convergence.

## Complexity Tracking

| Deviation                    | Why Needed                                                              | Simpler Alternative Rejected Because                                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Separate `sandbox` container | The agent's shell must not read the provider key, sessions or approvals | In one container, shell and Engine share a UID: `/proc/1/environ` and `/engine-data` are readable, so approvals could be forged. Separate UIDs need root or setuid, which are forbidden |
| Two egress proxies           | LAN must be unreachable and allowlists differ                           | A bridge network does not block the LAN. One proxy cannot reliably tell its clients apart                                                                                               |
| `web` container              | Something must serve the PWA and publish a port                         | The Engine must not contain frontend code, and is only on internal networks                                                                                                             |
| `engine/src/files`           | Exchange logic has no home in the suggested tree                        | Placing it in `api/` would mix transport and file security                                                                                                                              |

## Changes from the Project Brief

- **Mounts.** The brief mounts four folders into one container. They are split by need: the sandbox
  never sees `/engine-data`; the Engine reads outgoing and shared read-only.
- **Uploads.** The brief makes incoming read-only and also requires uploads through the Engine.
  Incoming is read-only for the agent; the Engine process may write `incoming/uploads` only.
- **Extra endpoints.** Login/logout and abort are added to the listed API.
- **Package name.** Pi moved from `@mariozechner/` to `@earendil-works/pi-coding-agent`.
