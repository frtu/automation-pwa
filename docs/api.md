# API

Base path `/api/v1`. Schemas are in [contract.ts](../engine/src/api/contract.ts), which is authoritative.

| Method and path                                              | Purpose                   | Success  |
| ------------------------------------------------------------ | ------------------------- | -------- |
| `GET /health` (Engine only, not published)                   | Liveness                  | 200      |
| `POST /auth/login` `{token}`                                 | Sets the session cookie   | 200      |
| `GET /auth/session`, `POST /auth/logout`                     | Check or end the login    | 200      |
| `GET /sessions`, `POST /sessions` `{title?}`                 | List, create              | 200, 201 |
| `GET /sessions/:id`                                          | Session with messages     | 200      |
| `POST /sessions/:id/messages` `{text, fileIds?}`             | Start a run               | 202      |
| `POST /sessions/:id/abort`                                   | Stop the run              | 202      |
| `GET /sessions/:id/events`                                   | Event stream              | 200      |
| `GET /files`, `POST /files/upload` (multipart, one file)     | List, upload              | 200, 201 |
| `GET /files/:id/download`                                    | Download                  | 200      |
| `GET /approvals`                                             | Pending and past requests | 200      |
| `POST /approvals/:id/decision` `{decision: approve\|reject}` | Decide                    | 200      |

**Authentication:** the cookie from login, or `Authorization: Bearer <ACCESS_TOKEN>` for scripts.
Writes with a cookie need a matching `Origin`.

**Errors:** `{"error": {"code", "message"}}` with 400, 401, 403, 404, 409 (busy or already decided),
413, 415, 429 or 500. Limits: 300 requests a minute, 10 for login.

**Events:** the first is always `session.snapshot` with messages, status and partial text. Then follow
`message.started`, `message.delta`, `message.completed`, `agent.status`, `tool.started`,
`tool.completed`, `approval.required` and `error`. Reconnect at any time; there is no replay.
Disconnecting does not stop a run.
