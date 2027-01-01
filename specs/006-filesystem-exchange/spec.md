# Feature Specification: Filesystem Exchange

**Feature Directory**: `specs/006-filesystem-exchange` | **Created**: 2027-01-01 | **Status**: Accepted

**Input**: Three folders form the controlled boundary between the owner and the agent.

## User Scenarios & Testing

### User Story 1 - Give the agent a document (Priority: P1)

**Why this priority**: Input path.

**Independent Test**: Upload a file, then have the agent read it.

**Acceptance Scenarios**:

1. **Given** a valid document, **When** it is uploaded, **Then** the agent can read but not alter it.
2. **Given** an oversized or disallowed file, **When** it is uploaded, **Then** it is rejected and nothing remains on disk.

### User Story 2 - Collect results (Priority: P1)

**Why this priority**: Output path.

**Independent Test**: Have the agent write a report, then download it.

**Acceptance Scenarios**:

1. **Given** a file in outgoing, **When** the list is requested, **Then** it appears with an opaque identifier.
2. **Given** a symbolic link placed in outgoing, **When** files are listed or downloaded, **Then** the link is never followed.

### Edge Cases and Failure Scenarios

- A directory is swapped for a symlink during a download: the opened file is re-verified by inode.
- Two uploads share a name: both are kept.
- An upload is interrupted: the partial file is removed.

## Requirements

### Functional Requirements

- **FR-001**: Incoming MUST be mounted read-only for the agent; outgoing and shared read/write.
- **FR-002**: The Engine process MUST have write access only to `incoming/uploads`, and read-only access to outgoing and shared.
- **FR-003**: The API MUST accept and return opaque file identifiers, never paths.
- **FR-004**: File names MUST be validated: no separators, control characters, leading dots or names over 180 bytes.
- **FR-005**: Uploads MUST be limited in size and to permitted types; signatures MUST be checked for common binary types.
- **FR-006**: Reads MUST reject symbolic links, non-regular files and files resolving outside the area.
- **FR-007**: Uploads MUST be written to a temporary name and published atomically without overwriting.

### Non-Functional Requirements

- **NFR-001**: Uploads and downloads are streamed.
- **NFR-002**: Listings are bounded in depth and count.

### Key Entities

- **ExchangeFile**: Identifier, name, folder, area, size, type and modification time.

## Success Criteria

- **SC-001**: All traversal and symlink tests pass.
- **SC-002**: A file round trip preserves its bytes.

## Assumptions

- Malware scanning is out of scope.
