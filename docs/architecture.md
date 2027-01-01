# Architecture

```mermaid
flowchart LR
  device[iPhone or browser] -->|HTTPS, terminated by the owner| web
  subgraph host[Docker host]
    web[web: PWA and API proxy] -->|ingress network| engine
    engine[engine: API, sessions, permissions, Pi agent] -->|Unix socket| sandbox[sandbox: commands and file tools]
    engine -->|engine-egress network| ee[egress-engine]
    sandbox -->|sandbox-egress network| es[egress-sandbox]
    engine -->|approved hosts file| es
  end
  ee --> llm[Model provider]
  es --> reg[Package registries and approved hosts]
```

`ingress`, `engine-egress` and `sandbox-egress` are internal networks without a route outside.

**A message:** the App posts it, and the Engine answers 202 and starts a run. Pi calls the provider
through `egress-engine`. Each tool call passes the registry, which applies the permission rule, and
then runs in the sandbox. Progress reaches the App as server-sent events.

**Why a separate sandbox:** in one container, the agent's shell and the Engine would share a user.
The shell could read the provider key from `/proc` and edit approvals on disk.

**State** consists of files: `runtime/data`, `runtime/exchange` and the `workspace` volume.
Design decisions are in [research.md](../specs/001-platform-architecture/research.md).
