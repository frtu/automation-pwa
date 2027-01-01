# Permission Model

Every tool has a rule that the Engine evaluates for each call, before execution. The result is audited.

| Level     | Applies to                                                                    |
| --------- | ----------------------------------------------------------------------------- |
| Automatic | `read`, `write`, `edit`, `bash` in the sandbox, including installs and builds |
| Approval  | `request_network_access` for a public host name                               |
| Denied    | Unknown tools; private, internal or malformed hosts                           |

An approval opens one exact host on port 443, for 60 minutes by default, for **all** sessions, since
they share one sandbox. Open connections may outlast the grant. Requests expire after 15 minutes,
when the run is stopped, or when the Engine restarts. The first decision is final.

Host access, the Docker socket and credentials are not denied by a rule: they do not exist in the
sandbox. Email, messaging and publishing tools do not exist yet and must use the approval level.
