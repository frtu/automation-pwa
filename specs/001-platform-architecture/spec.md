# Feature Specification: Overall Platform Architecture

**Feature Directory**: `specs/001-platform-architecture` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: A self-hosted personal assistant made of three independently evolving modules: App, Engine and Runtime.

## User Scenarios & Testing

### User Story 1 - Run my own assistant (Priority: P1)

**Why this priority**: It is the product.

**Independent Test**: Follow the README from a clean checkout and hold a conversation.

**Acceptance Scenarios**:

1. **Given** a clean checkout with Docker and a model credential, **When** the owner runs the documented commands, **Then** the platform starts and answers a message.
2. **Given** a running platform, **When** it is stopped and started, **Then** conversations, approvals and files are still present.

### User Story 2 - Replace a module (Priority: P2)

**Why this priority**: Long-term maintainability depends on it.

**Independent Test**: Check imports: the App imports only contract types; Pi imports stay in the designated files.

**Acceptance Scenarios**:

1. **Given** the codebase, **When** the agent SDK is replaced, **Then** only the adapter, sandbox tool and worker files change.

### Edge Cases and Failure Scenarios

- The model provider is unreachable: the conversation reports an error and the session stays usable.
- One container crashes: it restarts alone; the others report it as unavailable.

## Requirements

### Functional Requirements

- **FR-001**: The platform MUST consist of `app/`, `engine/` and `runtime/`, in one pnpm workspace.
- **FR-002**: The App MUST communicate only through the Engine API.
- **FR-003**: Model-directed execution MUST be isolated from Engine state and credentials.
- **FR-004**: State MUST live under `/engine-data` and the exchange folders, without a database.
- **FR-005**: The platform MUST support exactly one owner in this version, while recording ownership on every session.

### Non-Functional Requirements

- **NFR-001**: Runs on 64-bit Linux (amd64, arm64) with 2 GB of memory available to it.
- **NFR-002**: Every external dependency is pinned.

### Key Entities

- **Owner**: The single authenticated person using the platform.
- **Session**: One conversation with its own history and owner.

## Success Criteria

- **SC-001**: A new owner reaches a first answer within 15 minutes, excluding image download time.
- **SC-002**: All 16 final acceptance criteria of the project brief are met or explicitly reported as unmet.

## Assumptions

- One trusted owner; multi-user support is out of scope.
- Scheduled tasks, MCP, notifications, specialized agents and long-term memory are future work.
