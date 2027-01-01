# Feature Specification: PWA and User Experience

**Feature Directory**: `specs/002-pwa-experience` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: A mobile-first installable web application, targeting iPhone first and desktop second.

## User Scenarios & Testing

### User Story 1 - Chat from my phone (Priority: P1)

**Why this priority**: Primary use of the product.

**Independent Test**: Send a message at 390×844 and watch the answer stream.

**Acceptance Scenarios**:

1. **Given** a signed-in owner, **When** they send a message, **Then** the answer appears progressively and the execution status is visible.
2. **Given** a streaming answer, **When** the connection drops and returns, **Then** the conversation resynchronizes with no lost or duplicated text.
3. **Given** a running task, **When** the owner presses Stop, **Then** the task ends and a new message can be sent.

### User Story 2 - Exchange files (Priority: P2)

**Why this priority**: Files are how the assistant receives and delivers work.

**Independent Test**: Upload a document, attach it, download a generated file.

**Acceptance Scenarios**:

1. **Given** the Files view, **When** a document is uploaded, **Then** its progress, then its metadata are shown.
2. **Given** a generated file, **When** Download is pressed, **Then** the file is saved by the browser.

### User Story 3 - Decide on approvals (Priority: P2)

**Why this priority**: Keeps the owner in control.

**Independent Test**: Trigger an approval and approve it in the UI.

**Acceptance Scenarios**:

1. **Given** a pending request, **When** the owner opens Approvals, **Then** action, reason and risk are shown with Approve and Reject.

### Edge Cases and Failure Scenarios

- Offline: the shell loads and says it is offline; no cached conversation is shown.
- The login expires: the sign-in page returns.
- The on-screen keyboard and safe areas must not cover the composer.

## Requirements

### Functional Requirements

- **FR-001**: The App MUST provide sign-in, session creation and selection, history, streaming, status and error display.
- **FR-002**: The App MUST upload, list and download files by opaque identifier only.
- **FR-003**: The App MUST show pending approvals with action, reason and risk, allow a decision, and show history.
- **FR-004**: The App MUST be installable, with a manifest, icons and a service worker.
- **FR-005**: The service worker MUST NOT cache anything under `/api`.
- **FR-006**: Assistant output MUST be rendered without raw HTML or remote images.

### Non-Functional Requirements

- **NFR-001**: Usable from 320 px wide to desktop, in light and dark mode.
- **NFR-002**: Interactive targets are at least 44 px high on touch layouts.
- **NFR-003**: The access token is never kept in web storage.

## Success Criteria

- **SC-001**: A first message can be sent within two taps after sign-in.
- **SC-002**: No conversation content is present in Cache Storage after use.

## Assumptions

- iOS requires HTTPS for service workers; the owner provides it, for example with Tailscale Serve.
