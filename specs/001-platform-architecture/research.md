# Research and Decisions

Verified on 2027-01-01 against package contents and official documentation.

| Topic               | Finding                                                                                                            | Decision                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pi SDK              | `@mariozechner/pi-coding-agent` is deprecated; successor is `@earendil-works/pi-coding-agent` 1.12.0, Node ≥ 22.19 | Use the successor, pinned exactly                                  |
| Pi isolation        | Its documentation states it has no built-in sandbox and recommends a container                                     | Run tools in the sandbox container                                 |
| Pi tools            | `create{Read,Bash,Edit,Write}Tool(cwd)` return standalone tools with `execute()`                                   | The worker runs Pi's own tools; the Engine forwards calls          |
| Pi persistence      | `SessionManager.continueRecent(cwd, dir)` opens or creates a JSONL session                                         | One directory per session                                          |
| Pi discovery        | A custom `ResourceLoader` disables all discovery                                                                   | Use one; files cannot inject extensions or instructions at startup |
| Pi proxy            | The CLI installs a proxy dispatcher, the SDK does not                                                              | Set Node's `NODE_USE_ENV_PROXY=1`                                  |
| Pi and local models | `ModelRuntime.registerProvider` accepts OpenAI-compatible endpoints                                                | `LLM_PROVIDER=custom` with `LLM_BASE_URL`                          |
| Spec-Kit            | v1.5.1; Claude integration installs `/speckit-*` skills                                                            | Initialized with `--integration claude`                            |
| TypeScript          | 7.1 is current; `typescript-eslint` 8 supports `<6.1`                                                              | Pin 6.0.3                                                          |
| Node image          | `node:24-bookworm-slim` has amd64 and arm64, no armv7                                                              | 64-bit systems only                                                |
| Streaming           | `EventSource` cannot set headers                                                                                   | Login exchanges the token for an HttpOnly cookie                   |
| Reconnection        | Replay buffers fail across restarts                                                                                | Each stream starts with a full snapshot                            |
| Service worker      | A plugin adds a large dependency tree for a shell-only cache                                                       | Hand-written worker                                                |

## Clarifications resolved without the owner

- **Users?** One owner. Ownership is still stored and checked.
- **What is "approval required" today?** Access to a new network host: the only real case among
  current tools. Email and publishing tools do not exist.
- **Deleting persistent data?** Session, approval and upload data is unreachable from the sandbox.
  Files in outgoing and shared are deletable by the agent, by design of a read/write mount.
