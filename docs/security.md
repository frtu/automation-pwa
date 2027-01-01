# Security Model

**Assumption:** the agent may be steered by hostile content at any time. Everything in the `sandbox`
container, including its worker process, is treated as compromised.

> Container controls below are configured but have **not yet been verified on running containers**.
> Run `runtime/scripts/verify-security.sh` before relying on them.

## Enforced technically

| Control                                                                         | Enforced by                        |
| ------------------------------------------------------------------------------- | ---------------------------------- |
| Model-chosen commands run only in `sandbox`                                     | Engine has no other execution path |
| No credentials, sessions, approvals or audit log in `sandbox`                   | Separate container and mounts      |
| Incoming files are read-only for the agent                                      | Read-only mount                    |
| Non-root, read-only root, no capabilities, `no-new-privileges`, seccomp         | Docker and the kernel              |
| Memory, CPU and process limits                                                  | cgroups                            |
| No direct outbound route for Engine or sandbox                                  | Docker internal networks           |
| Allowed hosts only; private and metadata addresses refused after DNS resolution | Egress proxies                     |
| Permission levels and approvals                                                 | Engine code, outside the model     |
| Opaque file identifiers, no link following                                      | Engine code                        |
| Sign-in, HttpOnly SameSite cookie, origin check, rate limits                    | Engine code                        |

## Intended, not enforced

- The agent's instructions, such as not deleting shared files.
- The reason shown with an approval: the model wrote it.
- The audit log is append-only by convention; the Engine process could alter it.

## Remaining risks

- **Data can leave through any allowed host**, including package registries and approved hosts. The
  proxy sees host names, not content.
- The provider receives conversations and every file the agent reads.
- Packages installed in the sandbox are untrusted code, and persist in the workspace volume.
- Containers share the host kernel; a kernel exploit would break the isolation.
- Anyone in the host's `docker` group can read `.env` values through `docker inspect`.
- Disk use of the workspace and exchange folders is not limited.

## Host measures for the owner

These need administrator rights, so nothing here applies them automatically:

- Keep the port on loopback and terminate HTTPS in front of it.
- As defence in depth, block forwarding from the `outbound` network to private ranges in the
  `DOCKER-USER` firewall chain. Keep an exception for a local model server if you use one.
- Encrypt the disk and back up `runtime/data` securely.

## Outbound connections

| From    | To                             | Setting                     |
| ------- | ------------------------------ | --------------------------- |
| Engine  | Model provider, 443            | `LLM_ALLOWED_HOSTS`         |
| Engine  | Optional local model server    | `LLM_ALLOWED_PRIVATE_HOSTS` |
| Sandbox | npm and PyPI, 443              | `SANDBOX_ALLOWED_HOSTS`     |
| Sandbox | Approved hosts, 443, temporary | Approval                    |

## Manual checklist

- [ ] `verify-security.sh` passes after every upgrade or Compose change
- [ ] `docker compose config` shows no unexpected mounts or ports
- [ ] The port is not reachable from another device except through HTTPS
- [ ] From `docker compose exec sandbox bash`, your NAS and router are unreachable
- [ ] `runtime/.env` has mode 600 and is not in Git
- [ ] `runtime/data/audit.jsonl` contains only approvals you recognize
