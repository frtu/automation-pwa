# Personal Assistant Platform Constitution

## Core Principles

### I. Security First
Security is enforced by Docker, the kernel, the network and Engine code, never by prompts. Every
control MUST be classified in `docs/security.md` as *enforced* or *intended*. When a control and a
convenience conflict, the control wins. Code that handles untrusted input MUST fail closed.

### II. Separation of Concerns
App presents, Engine decides and orchestrates, Runtime deploys. The App talks only to the Engine API.
The Engine contains no frontend code and no host administration. Runtime contains no business logic.

### III. Modular Architecture
Modules are replaceable behind narrow interfaces. Pi types MUST NOT leave
`engine/src/agents/pi-runtime.ts` and `engine/src/tools/sandbox-tools.ts` (plus the worker that hosts
Pi's tools).

### IV. Type Safety
TypeScript runs in `strict` mode. Data crossing a trust boundary (HTTP, environment, disk, sandbox
socket) MUST be validated at runtime, not cast.

### V. Testability
Every security boundary has an automated test that attempts to break it. Failing tests are reported,
never skipped silently. Container claims are proven against running containers.

### VI. Documentation
Specifications are the source of truth. When implementation justifies a change, the specification
changes in the same piece of work.

### VII. Minimal Complexity
Use the simplest design that satisfies the security requirements. No database, queue, orchestrator
or abstraction without a present need. Functionality that Pi provides is reused, not rebuilt.

### VIII. Explicit Permission Boundaries
Every tool declares a permission level: `automatic`, `approval` or `denied`. Enforcement happens in
Engine code before execution and is audited. Unknown tools are denied.

### IX. Reproducible Deployment
Dependencies are pinned by lockfile, base images by digest. One documented command sequence takes a
clean checkout to a running platform.

### X. No Unrestricted Host Access
No Docker socket, privileged mode, host namespaces or arbitrary host mounts, in any container. Model
directed code runs only in the sandbox container, which holds no credentials and no Engine state.

## Technology Constraints

TypeScript, pnpm workspaces, React + Vite, Node.js 24, Pi Coding Agent SDK, REST + SSE, Docker
Compose, Zod, Vitest, ESLint, Prettier. SDK methods and configuration keys MUST be verified against
installed versions before use.

## Development Workflow

Specify → Clarify → Plan → Checklist → Tasks → Analyze → Implement → Converge. Before a change is
complete, format, lint, typecheck and tests pass; changes to `runtime/` or `engine/Dockerfile` also
require `runtime/scripts/verify-security.sh` to pass against running containers.

## Governance

This constitution supersedes other practices. Amendments are made by editing this file with a version
bump and a rationale: MAJOR for removing or redefining a principle, MINOR for adding one, PATCH for
wording. Deviations MUST be recorded in the plan's Complexity Tracking table.

**Version**: 1.0.0 | **Ratified**: 2027-01-01 | **Last Amended**: 2027-01-01
