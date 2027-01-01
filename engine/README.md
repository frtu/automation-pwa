# Engine

| Folder                 | Content                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `agents/`              | `AgentRuntime` contract, Pi adapter, primary agent          |
| `orchestration/`       | Loaded conversations, one run each, events                  |
| `tools/`               | Registry (the permission gate) and tools                    |
| `permissions/`         | Approvals, audit log, network grants                        |
| `sessions/`, `memory/` | Storage. Memory is an abstraction not used by the agent yet |
| `files/`               | Exchange folders                                            |
| `api/`                 | Contract, server, authentication, SSE                       |
| `infrastructure/`      | Sandbox worker and client, egress proxy, helpers            |

One code base, three processes: `index.js` (Engine), `infrastructure/sandbox-worker.js` (sandbox) and
`infrastructure/egress-proxy.js` (proxies). Only the adapter, `sandbox-tools.ts` and the worker may
import Pi.

**Adding a tool:** implement `ToolSpec`, including its `permission` rule, and register it in
`engine.ts`. Anything that runs model-chosen code must go through the sandbox.
