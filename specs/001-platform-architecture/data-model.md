# Data Model

| Entity         | Fields                                                                                                           | Storage                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Session        | `id` uuid, `ownerId`, `title` ≤ 80, `createdAt`, `updatedAt`                                                     | `/engine-data/sessions/<id>/meta.json`                |
| Conversation   | Pi JSONL session                                                                                                 | `/engine-data/sessions/<id>/*.jsonl`                  |
| Message (view) | `id`, `role` user\|assistant, `text`, `attachments[]`, `createdAt`                                               | Derived from the conversation                         |
| Approval       | `id` uuid, `sessionId`, `tool`, `action`, `reason`, `risk` low\|medium\|high, `status`, `createdAt`, `decidedAt` | `/engine-data/approvals.json`                         |
| NetworkGrant   | `host`, `expiresAt`                                                                                              | `policy` volume, `network-grants.json`                |
| AuditRecord    | `at`, `event`, details                                                                                           | `/engine-data/audit.jsonl`, append-only by convention |
| ExchangeFile   | `id` (hash of area and relative path), `name`, `folder`, `area`, `size`, `mimeType`, `modifiedAt`                | Derived from the exchange folders                     |

**Approval.status**: `pending` → `approved` \| `rejected` \| `expired`. Final states never change.
**Run status**: `idle` → `running` ⇄ `waiting_approval` → `idle`.
