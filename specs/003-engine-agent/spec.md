# Feature Specification: Engine and Agent Execution

**Feature Directory**: `specs/003-engine-agent` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: An agent runtime built on the Pi Coding Agent SDK behind a replaceable adapter.

## User Scenarios & Testing

### User Story 1 - Converse and get work done (Priority: P1)

**Why this priority**: Core capability.

**Independent Test**: Against a scripted model server, prompt, run a tool and receive the final answer.

**Acceptance Scenarios**:

1. **Given** a session, **When** a message is sent, **Then** the agent runs, uses tools without prompting, and completes.
2. **Given** a stopped Engine, **When** it restarts, **Then** the session continues with its earlier context.

### User Story 2 - Fail visibly (Priority: P2)

**Why this priority**: Silent failure destroys trust.

**Independent Test**: Point the Engine at a failing model server.

**Acceptance Scenarios**:

1. **Given** a provider error, **When** a message is sent, **Then** an error event is emitted, the session returns to idle, and details go to the log only.

### Edge Cases and Failure Scenarios

- A message sent during a run is rejected with `session_busy`.
- The Engine stops mid-run: pending approvals expire and the session reopens at its last persisted entry.
- The sandbox worker is unavailable: the tool call fails with a clear message and the run continues.

## Requirements

### Functional Requirements

- **FR-001**: The Engine MUST define an `AgentRuntime` interface; Pi MUST be used only through an adapter.
- **FR-002**: One primary agent MUST be defined, with its instructions in the Engine.
- **FR-003**: Tools MUST be registered explicitly with name, description, input schema, permission and implementation.
- **FR-004**: The Engine MUST disable Pi's discovery of extensions, skills, context files and project settings.
- **FR-005**: Sessions MUST persist under `/engine-data/sessions` and be restorable.
- **FR-006**: Configuration MUST be validated at startup; an invalid configuration MUST stop the Engine.
- **FR-007**: A `MemoryStore` abstraction MUST exist without being exposed to the agent yet.

### Non-Functional Requirements

- **NFR-001**: At most one run per session; loaded idle sessions are bounded.
- **NFR-002**: Logs never contain credentials or message content.

### Key Entities

- **AgentSession**: A live conversation in the runtime.
- **ToolSpec**: A registered tool and its permission rule.

## Success Criteria

- **SC-001**: A scripted tool-using conversation completes in the automated suite.
- **SC-002**: History is identical before and after a restart.

## Assumptions

- Providers supported by Pi, and OpenAI-compatible endpoints, cover hosted and local models.
