# Filesystem Exchange

| Host folder in `runtime/exchange` | Agent          | Engine process                         |
| --------------------------------- | -------------- | -------------------------------------- |
| `incoming/`                       | Read           | Read; write only in `incoming/uploads` |
| `outgoing/`                       | Read and write | Read                                   |
| `shared/`                         | Read and write | Read                                   |

- Clients use opaque identifiers. Paths are neither accepted nor returned.
- Uploads: 25 MB by default; text, Markdown, CSV, JSON, XML, YAML, PDF, common images, Office and ZIP.
  Signatures of common binary types are checked. Names are validated and files never overwritten.
- Listings skip links, hidden files and special files, up to 5 levels and 1000 files per area.
- Downloads verify that the opened file is the one inside the exchange folder, and are always sent as
  attachments.
- Files are not scanned for malware. Treat what the agent produces like any download.
