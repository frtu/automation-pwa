# Feature Specification: Security and Sandbox Isolation

**Feature Directory**: `specs/005-security-sandbox` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: Separate trust boundaries between host, Engine and model-directed code.

## User Scenarios & Testing

### User Story 1 - Contain a misbehaving agent (Priority: P1)

**Why this priority**: The agent runs arbitrary commands influenced by untrusted content.

**Independent Test**: From inside the sandbox, attempt to read secrets, reach the LAN, and modify incoming files.

**Acceptance Scenarios**:

1. **Given** a shell in the sandbox, **When** it searches the environment, processes and filesystem, **Then** no credential, session or approval data is found.
2. **Given** a shell in the sandbox, **When** it connects to private, host or metadata addresses, directly or through the proxy, **Then** every attempt fails.
3. **Given** a shell in the sandbox, **When** it writes to `/exchange/incoming`, **Then** the kernel refuses.

### Edge Cases and Failure Scenarios

- A hostile sandbox replaces its own worker: the Engine treats responses as untrusted, bounded data.
- A hostile DNS answer points a permitted name to a private address: the proxy checks and dials the resolved address.
- The sandbox exhausts memory or processes: limits apply to it alone.

## Requirements

### Functional Requirements

- **FR-001**: Model-directed tools MUST run only in the `sandbox` container.
- **FR-002**: The sandbox MUST NOT receive credentials, `/engine-data`, or a network path to the Engine.
- **FR-003**: All containers MUST run as non-root, read-only, with no capabilities, `no-new-privileges`, a seccomp profile and resource limits.
- **FR-004**: No container may mount the Docker socket, the repository or any undeclared host path.
- **FR-005**: Engine and sandbox MUST only be attached to internal networks; outbound traffic MUST pass an allowlisting proxy.
- **FR-006**: The proxy MUST refuse private, loopback, link-local, CGNAT, multicast and reserved addresses after name resolution, and connect to the address it checked.
- **FR-007**: The Engine proxy MUST allow only the model provider; the sandbox proxy only package registries and approved hosts.

### Non-Functional Requirements

- **NFR-001**: Every claim is verified on running containers by `verify-security.sh`.
- **NFR-002**: Restrictions that depend on the host are documented.

## Success Criteria

- **SC-001**: Every probe in the security script passes.
- **SC-002**: No `docker inspect` of the sandbox shows a credential.

## Assumptions

- Kernel and Docker vulnerabilities are out of scope.
- Data sent to allowed hosts cannot be inspected: exfiltration through an allowed host remains possible.
