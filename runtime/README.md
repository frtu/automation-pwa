# Runtime

Run Compose commands from this directory. `scripts/pa.sh build|start|stop|logs|status` wraps them.

```bash
docker compose build
docker compose up -d --wait
docker compose ps
docker compose logs -f engine
docker compose down              # keeps data, files and the workspace volume
scripts/verify-security.sh       # checks running containers
e2e/e2e.sh                       # separate test project with a scripted model; needs Node.js 24
```

`docker compose down --volumes` also deletes the agent's workspace.

| Path                  | Content                                                                                      |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `data/`               | Sessions, approvals, audit log. Back this up; it is private                                  |
| `exchange/`           | Files exchanged with the agent                                                               |
| `config/seccomp.json` | Docker's default profile (moby v27.3.1), set explicitly because a daemon may run without one |
| `logs/`               | Reserved. Container logs use Docker's rotating driver                                        |
