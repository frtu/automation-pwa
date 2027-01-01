# Tasks: Personal Assistant Platform

**Input**: [plan.md](./plan.md), specs 001–008. `[x]` means implemented **and** verified as stated.

## Phase 1: Setup

- [x] T001 Initialize Spec-Kit, constitution, specifications and plan in `.specify/`, `specs/`
- [x] T002 Create the pnpm workspace, strict TypeScript, ESLint with module boundaries, Prettier

## Phase 2: Foundation (blocks all stories)

- [x] T003 API contract in `engine/src/api/contract.ts` (data-model.md: Session.title, Approval.status)
- [x] T004 Validated configuration in `engine/src/config/config.ts`
- [x] T005 Session store, atomic JSON files and memory abstraction in `engine/src/{sessions,infrastructure,memory}/`

## Phase 3: Contained execution (005, P1)

- [x] T006 Sandbox worker and client in `engine/src/infrastructure/sandbox-*.ts`, with tests
- [x] T007 Egress proxy and address rules in `engine/src/infrastructure/`, with tests
- [ ] T008 Build `engine/Dockerfile` targets `engine` and `sandbox`
- [ ] T009 Start `runtime/docker-compose.yml` with five healthy services
- [ ] T010 Pass `runtime/scripts/verify-security.sh` against running containers

## Phase 4: Conversation (003, 007, P1)

- [x] T011 Pi adapter behind `AgentRuntime` in `engine/src/agents/`
- [x] T012 Run orchestration, snapshots and events in `engine/src/orchestration/conversations.ts`
- [x] T013 REST API, authentication and SSE in `engine/src/api/`, with tests

## Phase 5: Files and approvals (006, 008, P1)

- [x] T014 File exchange in `engine/src/files/exchange.ts`, with traversal, link and race tests
- [x] T015 Approvals, audit, grants and tool registry in `engine/src/{permissions,tools}/`, with tests

## Phase 6: PWA (002, P1)

- [x] T016 Chat, sessions, files, approvals and sign-in in `app/src/`, with tests
- [x] T017 Manifest, icons and service worker in `app/public/`, checked in desktop Chrome
- [ ] T018 Build `app/Dockerfile`
- [ ] T019 Check installation and use on a physical iPhone over HTTPS

## Phase 7: Verification and documentation

- [x] T020 README files and `docs/`
- [x] T021 CI workflow in `.github/workflows/ci.yml` (written; not yet run on GitHub)
- [ ] T022 Pass `runtime/e2e/e2e.sh`
- [ ] T023 Hold a conversation with a real model provider

**Dependencies**: T008 → T009 → T010, T022; T018 → T009; T009 → T019, T023.
