# FULL PROJECT BOOTSTRAP: PERSONAL AI ASSISTANT PLATFORM

You are a senior software architect, security engineer and autonomous TypeScript developer.

Your mission is to design and implement the foundation of a self-hosted personal AI assistant platform.

Build the project using GitHub Spec-Kit (Specify), Pi Coding Agent SDK, TypeScript, React PWA and Docker Compose.

This is a one-shot project initialization task. Work autonomously through the entire process, without stopping after producing specifications or asking the user to approve ordinary implementation decisions.

The result must be a working, runnable initial platform, not just documentation or an empty repository.

Prioritize security, simplicity, modularity and maintainability.

---

# 1. PRODUCT VISION

Build a personal AI assistant that runs on privately controlled infrastructure and is accessible through a Progressive Web Application (PWA) on iPhone, desktop and other devices.

The platform has three independent modules:

1. APP — User-facing interface.
2. ENGINE — AI agent runtime, orchestration, tools and intelligence.
3. RUNTIME — Infrastructure responsible for deploying and securely running the Engine inside Docker.

The architecture must allow these modules to evolve independently.

The initial implementation should be deliberately small but establish the right foundations for future capabilities.

Core principles:
- Self-hosted and privacy-oriented.
- Mobile-first user experience.
- Agent autonomy without excessive permission prompts.
- Strong isolation between the agent and host infrastructure.
- Explicit access boundaries.
- Modular architecture.
- Extensible agent tools.
- Replaceable agent runtime.
- Minimal external dependencies.
- No unnecessary complexity or premature abstraction.

The platform should eventually support personal conversations, research and web browsing, coding, home server administration, NAS and file management, notifications, persistent memory, specialized agents, scheduled tasks, MCP integrations, and local or remote LLM providers.

Do not implement all these capabilities now. Establish the architecture to support them later.

# 2. TECHNOLOGY STACK

Use the following initial technology choices:

| Component | Technology |
|---|---|
| Language | TypeScript |
| Package manager | pnpm |
| Monorepo | pnpm workspaces |
| Frontend | React + Vite |
| UI | Responsive PWA |
| Backend | Node.js |
| Agent runtime | Pi Coding Agent SDK |
| API | REST |
| Streaming | Server-Sent Events (SSE) |
| Deployment | Docker Compose |
| Container | Docker |
| Specifications | GitHub Spec-Kit |
| Validation | Zod or equivalent |
| Testing | Vitest |
| Formatting | Prettier |
| Linting | ESLint |

Use stable compatible versions.

Before implementing, verify the current official documentation and APIs for Pi Coding Agent SDK, Spec-Kit, React and Vite, Docker Compose, and Node.js.

Do not invent APIs, package names, SDK methods or configuration properties. If a proposed technology has changed, use its current supported equivalent and document the decision.

# 3. MONOREPO STRUCTURE

Create a clean monorepo with this target structure:

```text
personal-assistant/
├── app/
│   ├── src/
│   │   ├── components/
│   │   ├── features/
│   │   │   ├── chat/
│   │   │   ├── sessions/
│   │   │   ├── files/
│   │   │   └── approvals/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── stores/
│   │   ├── types/
│   │   └── styles/
│   ├── public/
│   ├── tests/
│   ├── package.json
│   └── README.md
├── engine/
│   ├── src/
│   │   ├── agents/
│   │   ├── orchestration/
│   │   ├── tools/
│   │   ├── sessions/
│   │   ├── permissions/
│   │   ├── memory/
│   │   ├── api/
│   │   ├── config/
│   │   ├── infrastructure/
│   │   └── index.ts
│   ├── tests/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── package.json
│   └── README.md
├── runtime/
│   ├── docker-compose.yml
│   ├── .env.example
│   ├── config/
│   ├── scripts/
│   ├── data/
│   ├── logs/
│   └── exchange/
│       ├── incoming/
│       │   ├── uploads/
│       │   └── documents/
│       ├── outgoing/
│       │   ├── reports/
│       │   ├── exports/
│       │   └── generated/
│       └── shared/
├── specs/
├── .specify/
├── .github/
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── .gitignore
└── README.md
```

Adjust the structure when technically justified, but preserve the separation between App, Engine and Runtime.

## Module boundaries

### APP
The App is a presentation layer. It must not execute agent tools directly, access the host filesystem, manage Docker, access internal Engine state, or connect directly to the LLM provider. It communicates exclusively through the Engine API.

### ENGINE
The Engine is the application and agent execution layer. It must not contain frontend code, manage host infrastructure, have unrestricted access to the host filesystem, or depend on deployment-specific paths outside its configuration.

### RUNTIME
Runtime owns container deployment, Docker Compose, environment configuration, persistent volumes, exchange directories, container lifecycle, network configuration and operational scripts. Runtime must not become a second application backend.

# 4. SPEC-KIT WORKFLOW

Use GitHub Spec-Kit as the source of truth for product requirements and implementation.

Inspect the repository and determine whether Spec-Kit is already initialized. If not, initialize it using the official installation and initialization instructions.

Use the actual supported commands and agent prompts for the installed Spec-Kit version. Do not assume commands or paths if the installed version differs.

Create a project constitution establishing:
1. Security first.
2. Separation of concerns.
3. Modular architecture.
4. Type safety.
5. Testability.
6. Documentation.
7. Minimal complexity.
8. Explicit permission boundaries.
9. Reproducible deployment.
10. No unrestricted host access from the agent.

Create separate specifications for:
- Overall platform architecture.
- PWA and user experience.
- Engine and agent execution.
- Runtime and deployment.
- Security and sandbox isolation.
- Filesystem exchange.
- API and streaming.
- Permission and approval system.

Include functional requirements, non-functional requirements, acceptance criteria and failure scenarios.

Follow the current Spec-Kit workflow, including the applicable equivalents of Constitution, Specify, Clarify, Plan, Checklist, Tasks, Analyze and Implement.

Generate an implementation plan with dependency ordering. Do not skip architectural analysis. Resolve contradictions before implementation. Keep all specifications and plans in the repository.

# 5. ENGINE ARCHITECTURE — PI AGENT SDK

Use Pi Coding Agent SDK as the initial agent execution engine.

Verify the official package and SDK documentation before coding.

The Engine must use an adapter abstraction so that the underlying agent implementation can eventually be replaced.

Define an appropriate runtime contract, adapted to the actual capabilities of the installed Pi SDK. For example:

```typescript
interface AgentRuntime {
  createSession(options: CreateSessionOptions): Promise<AgentSession>;
  sendMessage(sessionId: string, message: string): Promise<void>;
  subscribe(sessionId: string): AsyncIterable<AgentEvent>;
  getSession(sessionId: string): Promise<AgentSessionInfo>;
  disposeSession(sessionId: string): Promise<void>;
}
```

This is an architectural contract, not an instruction to invent SDK methods. Adapt the implementation to the actual Pi SDK. Do not artificially recreate functionality already provided by Pi.

## Internal modules

### agents/
Primary assistant agent, agent configuration, definitions and future specialized agent definitions. Start with one primary agent.

### orchestration/
Agent lifecycle, session routing, execution coordination, tool registration and agent event handling. Do not implement complex multi-agent orchestration yet.

### tools/
All custom tools exposed to the agent. Tools must be registered explicitly. Each tool must declare its name, description, input schema, permission requirements, execution implementation and error handling. Never expose unrestricted host operations as generic tools.

### sessions/
Session creation, persistence, identification, message history, restoration and execution lifecycle. Persist session data under `/engine-data`.

### permissions/
Permission policies, approval requests, approval decisions, tool authorization and audit events. Permission decisions must be enforced by code outside the LLM.

### memory/
Create a storage abstraction for future memory functionality. Do not implement a complex vector database initially.

### api/
HTTP routes, request validation, response schemas, authentication boundary, SSE streaming and error handling.

### config/
Centralize environment configuration. Validate required configuration on startup. Do not hardcode secrets.

# 6. SECURITY ARCHITECTURE — HIGHEST PRIORITY

The Engine must run inside a Docker sandbox.

The host and the container must be treated as separate trust boundaries. The agent must not have unrestricted access to the machine hosting it.

Security must be enforced by Docker, the host OS, network controls and application authorization. Do not rely on LLM instructions to enforce security.

## 6.1 Docker isolation

Create `engine/Dockerfile`.

Docker Compose in Runtime must build the Engine using this Dockerfile.

The Docker image must contain the Node.js runtime, production dependencies, compiled Engine application and minimal necessary system packages.

Use a non-root user.

Security requirements:
- No privileged container.
- Drop all unnecessary Linux capabilities.
- Enable `no-new-privileges`.
- Read-only root filesystem wherever practical.
- Explicit temporary writable directories.
- CPU and memory limits.
- Appropriate seccomp profile.
- No host PID namespace.
- No host network namespace.
- No Docker socket mount.
- No unnecessary exposed ports.

Use a minimal trusted base image. Pin important dependency versions.

## 6.2 Filesystem isolation

This requirement is critical.

The Engine must not have access to the host filesystem by default. Only explicitly designated directories may be mounted.

Initial mounts:

| Host directory | Container directory | Access |
|---|---|---|
| `runtime/exchange/incoming` | `/exchange/incoming` | Read-only |
| `runtime/exchange/outgoing` | `/exchange/outgoing` | Read/write |
| `runtime/exchange/shared` | `/exchange/shared` | Read/write |
| `runtime/data` | `/engine-data` | Read/write |
| Container temporary storage | `/tmp` | Temporary |

Do not mount:
- Host root.
- Host home.
- Host SSH directories.
- Docker socket.
- Host system configuration.
- Arbitrary host paths.
- The entire project repository.

Build Engine source code into the Docker image.

Do not expose host paths through API parameters.

Prevent path traversal, symlink escapes, arbitrary file reads, arbitrary file writes, uncontrolled symbolic link creation and access to files outside designated directories.

Validate paths using safe filesystem operations. Consider race conditions and symlink attacks when implementing file handling.

## 6.3 Network isolation

Do not expose the Engine directly to the public internet.

Use an explicit Docker network configuration.

The default network policy should deny access to:
- Host administrative services.
- Private LAN devices.
- NAS administrative interfaces.
- Other containers not explicitly authorized.
- Cloud metadata endpoints.
- Sensitive internal network addresses.

The Engine may require outbound internet access for LLM APIs and approved external services.

Document all required outbound connections.

Do not assume Docker bridge networking alone prevents LAN access.

Use host firewall rules, network namespaces or a dedicated egress proxy where necessary.

If network restrictions cannot be enforced portably through Compose alone, clearly document the additional host-level configuration required.

## 6.4 Secrets

Do not place API keys or secrets in the source repository, frontend, Docker images, exchange folders or logs.

Use environment configuration or Docker secrets where appropriate.

The Engine should receive only the credentials required for its authorized operations.

Never mount the host's entire credential directory.

## 6.5 Agent autonomy

The agent should be autonomous within the sandbox.

Avoid unnecessary approval prompts for normal development and file operations.

Use three permission levels:

**AUTOMATIC**
- Read designated workspace files.
- Write designated workspace files.
- Execute shell commands inside the sandbox.
- Run tests and builds.
- Install dependencies inside the sandbox.
- Generate reports.
- Read incoming files.
- Write outgoing files.

**APPROVAL REQUIRED**
- External communication.
- Access to additional personal data.
- Deletion of important persistent data.
- Publishing content.
- Sending emails or messages.
- Privileged host operations.
- Access to additional network resources.

**DENIED**
- Host filesystem access.
- Docker socket access.
- Container privilege escalation.
- Unrestricted host administration.
- Attempts to bypass the sandbox.
- Access to prohibited credentials.

The policy must be enforced independently of the model.

# 7. FILE EXCHANGE ARCHITECTURE

The exchange folders are the controlled boundary between the external user and the Engine.

Implement a simple, secure filesystem exchange mechanism.

## Incoming
Host: `runtime/exchange/incoming`
Container: `/exchange/incoming`

Read-only for the agent. The external user can add files. The agent can inspect and process them.

## Outgoing
Host: `runtime/exchange/outgoing`
Container: `/exchange/outgoing`

Read/write for the agent. The agent can create reports, generated documents, exports and processed files. The user can retrieve these through the PWA.

## Shared
Host: `runtime/exchange/shared`
Container: `/exchange/shared`

Read/write for the agent. This is a deliberate collaboration space.

## Exchange security
Implement:
- Filename validation.
- File type validation where appropriate.
- File size limits.
- Path normalization.
- Path traversal prevention.
- Symlink protection.
- Unique file identifiers.
- Controlled downloads.
- Safe handling of concurrent writes.

Never let the frontend specify arbitrary filesystem paths.

# 8. PWA ARCHITECTURE

Create a modern responsive PWA using React, Vite and TypeScript.

The main target is iPhone, but desktop must also work.

## Initial features

### Chat
- Conversation interface.
- Message history.
- User input.
- Streaming agent responses.
- Execution status.
- Error display.
- Session creation and selection.

### File management
- Upload documents.
- Display available generated files.
- Download generated files.
- Display file metadata.
- Show processing status.

### Approvals
- Display pending approval requests.
- Explain the requested action.
- Display the risk category.
- Allow approve or reject.
- Display approval history.

### PWA
- Web app manifest.
- Installable application.
- Service worker.
- Responsive layout.
- Offline application shell.
- Proper iPhone viewport handling.
- Safe handling of connection loss.

Do not cache sensitive conversations or files in the service worker by default.

The PWA must never directly access Engine internals or the host filesystem.

Keep the interface simple and functional.

# 9. ENGINE API

Implement a REST API with a consistent versioned namespace.

Initial endpoints:

```text
GET    /health

GET    /api/v1/sessions
POST   /api/v1/sessions
GET    /api/v1/sessions/:id

POST   /api/v1/sessions/:id/messages
GET    /api/v1/sessions/:id/events

POST   /api/v1/files/upload
GET    /api/v1/files
GET    /api/v1/files/:id/download

GET    /api/v1/approvals
POST   /api/v1/approvals/:id/decision
```

Use SSE for agent response streaming.

Define structured event types:
- `message.started`
- `message.delta`
- `message.completed`
- `agent.status`
- `tool.started`
- `tool.completed`
- `approval.required`
- `error`

Implement:
- Input validation.
- Output schemas.
- Authentication boundaries.
- Request size limits.
- Rate limiting where appropriate.
- Consistent error responses.
- Session ownership validation.
- Safe handling of interrupted connections.

Do not expose raw internal tool execution or filesystem details to the frontend.

Document the API.

# 10. RUNTIME AND DOCKER COMPOSE

Create a production-oriented initial deployment.

File: `runtime/docker-compose.yml`

Responsibilities:
- Build the Engine image.
- Configure container security.
- Mount only authorized directories.
- Configure persistent storage.
- Configure networking.
- Set resource limits.
- Provide health checks.
- Configure restart behavior.
- Load environment configuration.

Do not use privileged mode. Do not mount the Docker socket. Do not mount the source repository.

Use relative paths from the Runtime directory where appropriate.

Create `runtime/.env.example` with configuration for:
- Application environment.
- API port.
- LLM provider.
- LLM model.
- Provider credentials.
- Logging level.
- Resource limits.

Do not commit real credentials.

Create scripts and document commands equivalent to:

```bash
# Build
docker compose build

# Start
docker compose up -d

# Stop
docker compose down

# Logs
docker compose logs -f

# Status
docker compose ps
```

Document the exact working directory and commands.

The initial deployment should be easy to run on a Linux home server or Raspberry Pi, subject to resource and architecture compatibility.

Do not assume every Node.js image or dependency supports every Raspberry Pi architecture. Verify compatibility.

# 11. TESTING STRATEGY

Create automated tests for all critical modules.

## Engine tests
- Agent initialization.
- Session creation.
- Session restoration.
- Message execution.
- Streaming.
- Error handling.
- Tool registration.
- Permission enforcement.

## API tests
- Session endpoints.
- Message endpoints.
- SSE events.
- File upload.
- File download.
- Approval workflow.
- Invalid input.
- Unauthorized access.

## Filesystem security tests
- Read incoming files.
- Reject incoming file modification.
- Write outgoing files.
- Reject arbitrary host paths.
- Reject path traversal.
- Reject symlink escapes.
- Validate file identifiers.
- Validate upload sizes.

## Container security tests
Verify:
- Container runs as non-root.
- No privileged mode.
- No unnecessary capabilities.
- No Docker socket.
- Only authorized mounts exist.
- Root filesystem is read-only where configured.
- Resource limits are effective.
- Private network access is restricted.

Do not claim security guarantees based solely on a successful Docker startup.

Include a manual security verification checklist.

# 12. DOCUMENTATION

Create a comprehensive but concise documentation structure.

Root README:
- Product overview.
- Architecture.
- Prerequisites.
- Development setup.
- Deployment.
- Quick start.
- Security overview.

Module READMEs:
- App architecture.
- Engine architecture.
- Runtime architecture.

Additional documentation:
- Architecture diagram.
- API contract.
- Filesystem exchange contract.
- Security model.
- Permission model.
- Environment variables.
- Docker deployment.
- Development workflow.
- Troubleshooting.
- Known limitations.

Clearly document what is enforced technically versus what is only a design intention.

# 13. IMPLEMENTATION EXECUTION PLAN

Work through the following milestones. Do not stop after creating the specifications. Continue implementing the project.

## MILESTONE 1 — Repository foundation
- Inspect repository.
- Initialize Spec-Kit.
- Create constitution.
- Create specifications.
- Establish monorepo.
- Configure pnpm.
- Configure TypeScript.
- Configure linting and formatting.
- Create documentation.

Acceptance criteria:
- Repository structure exists.
- Spec-Kit is initialized.
- Dependencies install successfully.
- TypeScript configuration works.
- Architecture is documented.

## MILESTONE 2 — Secure Runtime
- Implement Engine Dockerfile.
- Implement Docker Compose.
- Create exchange folders.
- Configure persistent data.
- Configure non-root user.
- Configure container restrictions.
- Configure network restrictions.
- Implement health check.

Acceptance criteria:
- Container builds.
- Container starts.
- Container runs as non-root.
- Authorized mounts work.
- Unauthorized mounts are absent.
- Security checks pass.

## MILESTONE 3 — Minimal Engine
- Integrate Pi SDK.
- Implement AgentRuntime abstraction.
- Create primary agent.
- Implement session management.
- Implement REST API.
- Implement SSE streaming.
- Implement health endpoint.
- Implement basic logging.

Acceptance criteria:
- Agent starts inside Docker.
- A session can be created.
- A message can be sent.
- A response streams back.
- Sessions persist across restarts.

## MILESTONE 4 — PWA
- Create React application.
- Implement responsive chat.
- Implement session management.
- Connect to Engine API.
- Implement SSE consumption.
- Implement PWA manifest.
- Implement service worker.

Acceptance criteria:
- PWA runs.
- User can connect to Engine.
- User can start a conversation.
- Streaming works.
- Interface works on mobile and desktop.

## MILESTONE 5 — Files and approvals
- Implement incoming file processing.
- Implement outgoing file creation.
- Implement file listing and downloads.
- Implement approval requests.
- Implement approval decisions.
- Add security tests.

Acceptance criteria:
- Files can be exchanged.
- Agent cannot modify incoming files.
- Agent cannot access arbitrary host paths.
- Approval workflow works end to end.

# 14. DEVELOPMENT RULES

Follow these rules throughout the project:

1. Prefer simple solutions over elaborate abstractions.
2. Do not introduce unnecessary microservices.
3. Do not introduce Kubernetes.
4. Do not implement a complex database unless required.
5. Do not implement multi-agent orchestration in the initial version.
6. Do not expose unrestricted shell or host administration tools.
7. Do not store credentials in the repository.
8. Do not weaken sandbox restrictions to make implementation easier.
9. Do not silently skip failed tests.
10. Do not invent SDK functionality.
11. Do not duplicate functionality already provided by Pi.
12. Keep modules independently understandable.
13. Use strict TypeScript where practical.
14. Keep security decisions documented.
15. Update specifications when implementation reveals a justified architectural change.

You are authorized to make ordinary development decisions and execute commands inside the authorized project workspace.

You do not have authorization to:
- Modify host firewall configuration.
- Install host-level services.
- Modify SSH configuration.
- Access arbitrary host directories.
- Change host Docker configuration.
- Expose services publicly.
- Perform destructive operations on external data.

If a host-level operation is required, document it and stop before executing it.

# 15. FINAL ACCEPTANCE CRITERIA

The initial project is considered successful when:

1. The repository has a complete modular structure.
2. Spec-Kit specifications and plans exist.
3. The Engine is built into a Docker image.
4. Docker Compose deploys the Engine.
5. The Engine runs as a non-root user.
6. Only explicitly authorized folders are mounted.
7. The agent can execute autonomously within its sandbox.
8. The Pi SDK is integrated.
9. The Engine exposes a working REST API.
10. SSE streaming works.
11. The PWA runs on desktop and iPhone.
12. The PWA can create conversations and exchange messages.
13. Incoming and outgoing file exchange works.
14. Approval workflow has a working foundation.
15. Automated tests cover the critical security boundaries.
16. Documentation explains deployment and security limitations.

# 16. FINAL DELIVERY REPORT

At the end, provide a structured report containing:

### A. Architecture
Explain the implemented App, Engine and Runtime boundaries.

### B. Spec-Kit
List all specifications, plans and tasks created.

### C. Implementation
List the features and files implemented.

### D. Security
Explain container restrictions, filesystem mounts, network restrictions, permission policies and remaining security limitations.

### E. Tests
List tests executed and their actual results. Clearly distinguish passed, failed and not executed.

### F. Deployment
Provide exact commands to install dependencies, build the Engine, start the platform, stop the platform, inspect logs and run tests.

### G. Next steps
Identify the most valuable next improvements without implementing unnecessary additional features.

# FINAL INSTRUCTION

Execute the entire initialization and implementation process autonomously.

Start with repository inspection and Spec-Kit.

Proceed through architecture, specifications, planning, implementation and validation.

Do not stop at the planning stage.

Do not ask for approval for ordinary development operations.

Do not claim success for anything that has not actually been implemented and tested.

The final deliverable must be a working, minimal, secure foundation for a personal AI assistant platform with:

**APP (PWA) + ENGINE (Pi Agent SDK) + RUNTIME (Docker sandbox).**

Security, simplicity and architectural clarity take priority over feature count.
