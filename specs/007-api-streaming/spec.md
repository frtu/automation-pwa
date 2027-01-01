# Feature Specification: API and Streaming

**Feature Directory**: `specs/007-api-streaming` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: A versioned REST API with Server-Sent Events.

## User Scenarios & Testing

### User Story 1 - Use the assistant over HTTP (Priority: P1)

**Why this priority**: The App depends on it.

**Independent Test**: Exercise every endpoint with HTTP injection and a real SSE connection.

**Acceptance Scenarios**:

1. **Given** a valid login, **When** a message is posted, **Then** 202 is returned and events describe the run.
2. **Given** no credential, **When** any `/api/v1` route except login is called, **Then** 401 is returned.
3. **Given** a session of another owner, **When** it is requested, **Then** 404 is returned.

### Edge Cases and Failure Scenarios

- The client disconnects mid-run: the run continues, and a later connection starts from a snapshot.
- A slow client: its connection is dropped beyond a buffer limit.
- Malformed JSON, unknown fields or large bodies: a consistent error is returned.

## Requirements

### Functional Requirements

- **FR-001**: The API MUST live under `/api/v1`, with `/health` outside it.
- **FR-002**: Requests and responses MUST be validated by Zod schemas in one contract file.
- **FR-003**: Errors MUST use `{ error: { code, message } }` without internal details.
- **FR-004**: Event types MUST include `message.started`, `message.delta`, `message.completed`, `agent.status`, `tool.started`, `tool.completed`, `approval.required` and `error`.
- **FR-005**: Every stream MUST begin with a `session.snapshot` event, making reconnection lossless.
- **FR-006**: Browser login MUST use an HttpOnly, SameSite=Strict cookie; scripts MAY use a bearer token.
- **FR-007**: Cookie-authenticated writes MUST verify the request origin.
- **FR-008**: Rate limits MUST apply, with a stricter one on login.
- **FR-009**: Tool arguments, tool output and container paths MUST NOT be sent to the App.

### Non-Functional Requirements

- **NFR-001**: Heartbeats keep idle streams open through proxies.
- **NFR-002**: Responses are not cacheable.

### Key Entities

- **StreamEvent**: A typed event belonging to one session.

## Success Criteria

- **SC-001**: Each endpoint has success and failure tests.

## Assumptions

- TLS terminates in front of the platform.
