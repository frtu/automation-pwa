# Development

```bash
pnpm install
pnpm check                          # everything CI checks without containers
pnpm --filter @pa/engine test
pnpm --filter @pa/app dev           # proxies /api to ENGINE_URL, default http://127.0.0.1:8787
```

Engine tests run the real Pi SDK, sandbox worker and HTTP server against a scripted model in
`engine/tests/support/mock-llm.ts`. To develop the App against the Compose stack, set
`ENGINE_URL=http://127.0.0.1:8080`.

**Never run the sandbox worker on your own machine with a real model:** it executes whatever the
model asks.

Changes follow Spec-Kit: update the specification, then plan, tasks and code. In Claude Code the
steps are `/speckit-specify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement` and
`/speckit-converge`. Changes to containers also need `runtime/e2e/e2e.sh` to pass.
