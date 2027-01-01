# Feature Specification: Runtime and Deployment

**Feature Directory**: `specs/004-runtime-deployment` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: Docker Compose deployment for a home server.

## User Scenarios & Testing

### User Story 1 - Deploy on a home server (Priority: P1)

**Why this priority**: Without it nothing runs.

**Independent Test**: Run init, build and up; all services become healthy.

**Acceptance Scenarios**:

1. **Given** the repository and a filled `.env`, **When** `docker compose up -d` is run in `runtime/`, **Then** every service reports healthy.
2. **Given** a missing credential, **When** the Engine starts, **Then** it exits with a message naming the variable.

### Edge Cases and Failure Scenarios

- The configured UID does not own the data folders: documented in troubleshooting.
- A 32-bit Raspberry Pi OS: unsupported by the base image, documented.
- The port is in use: Compose reports it and the port is configurable.

## Requirements

### Functional Requirements

- **FR-001**: Compose MUST build the Engine from `engine/Dockerfile`.
- **FR-002**: Containers MUST define health checks, restart policy, CPU, memory and PID limits.
- **FR-003**: The published port MUST bind to loopback by default.
- **FR-004**: An init script MUST create folders, `.env` with a random access token, and matching UID/GID.
- **FR-005**: Scripts MUST cover start, stop, logs, status and security verification.

### Non-Functional Requirements

- **NFR-001**: Works with Docker Engine 25+ and Compose 2.24+.
- **NFR-002**: No host-level change is made by any script.

## Success Criteria

- **SC-001**: Build, start and verification each need one command.

## Assumptions

- The owner administers the Docker host and its firewall.
