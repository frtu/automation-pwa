# Feature Specification: Permission and Approval System

**Feature Directory**: `specs/008-permissions-approvals` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: Three permission levels enforced outside the model.

## User Scenarios & Testing

### User Story 1 - Approve a sensitive action (Priority: P1)

**Why this priority**: Autonomy is acceptable only with this control.

**Independent Test**: Have the agent request a new network host; verify it is blocked before approval and reachable after.

**Acceptance Scenarios**:

1. **Given** a request for a public host, **When** the owner approves, **Then** only that host becomes reachable, for a limited time.
2. **Given** a pending request, **When** the owner rejects or it times out, **Then** nothing changes and the agent is told.
3. **Given** a request for a private address, **When** the agent makes it, **Then** it is denied without asking the owner.

### Edge Cases and Failure Scenarios

- Two decisions race: the first wins, the second gets 409.
- The Engine restarts: pending requests become expired.
- The run is stopped: its pending requests are cancelled as expired.

## Requirements

### Functional Requirements

- **FR-001**: Each tool MUST have a permission rule evaluated in Engine code before execution.
- **FR-002**: Commands and file operations inside the sandbox MUST be automatic.
- **FR-003**: `request_network_access` MUST require approval and grant one exact host on port 443 for a limited time.
- **FR-004**: Private, internal and malformed hosts MUST be denied.
- **FR-005**: Approvals MUST persist with action, reason, risk, status and timestamps.
- **FR-006**: Permission decisions MUST be appended to an audit log that the agent cannot reach.
- **FR-007**: The reason written by the agent MUST be labelled as such.

### Non-Functional Requirements

- **NFR-001**: Default approval timeout is 15 minutes; default grant is 60 minutes.

### Key Entities

- **Approval**: A request, its risk and its outcome.
- **NetworkGrant**: A host and its expiry.

## Success Criteria

- **SC-001**: No approval-required action executes without a recorded approval.

## Assumptions

- Email, messaging and publishing tools do not exist yet; they will use the `approval` level.
