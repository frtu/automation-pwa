# Configuration

All settings are in `runtime/.env`. After a change, run `docker compose up -d`.

| Variable                         | Default              | Meaning                                                            |
| -------------------------------- | -------------------- | ------------------------------------------------------------------ |
| `ACCESS_TOKEN`                   | generated            | Sign-in secret, 32 characters or more. Changing it ends all logins |
| `BIND_ADDRESS`, `WEB_PORT`       | `127.0.0.1`, `8080`  | Published address                                                  |
| `LLM_PROVIDER`                   | `anthropic`          | Pi provider name, or `custom`                                      |
| `LLM_MODEL`                      | `claude-sonnet-5-6`  | Model of that provider                                             |
| `LLM_API_KEY`                    |                      | Required, except for `custom`                                      |
| `LLM_ALLOWED_HOSTS`              | `api.anthropic.com`  | Hosts the Engine may contact                                       |
| `LLM_BASE_URL`                   |                      | OpenAI-compatible endpoint, for `custom`                           |
| `LLM_ALLOWED_PRIVATE_HOSTS`      |                      | `host:port` of a model server on your network                      |
| `LLM_CONTEXT_WINDOW`             | `128000`             | For `custom`                                                       |
| `LLM_EFFORT`                     | `medium`             | `low` (fastest) to `high`, `xhigh`, `max` (most thorough)          |
| `LLM_COMPACT_AT_TOKENS`          | `180000`             | Older messages are summarized above this size                      |
| `LLM_CACHE_RETENTION`            | `long`               | Prompt cache: `long` is 1 hour, `short` 5 minutes                  |
| `APP_ENV`, `LOG_LEVEL`           | `production`, `info` |                                                                    |
| `MAX_UPLOAD_MB`                  | `25`                 |                                                                    |
| `APPROVAL_TIMEOUT_MINUTES`       | `15`                 |                                                                    |
| `NETWORK_GRANT_MINUTES`          | `60`                 |                                                                    |
| `SANDBOX_ALLOWED_HOSTS`          | npm and PyPI hosts   | Always reachable by the agent                                      |
| `ENGINE_MEMORY`, `ENGINE_CPUS`   | `512m`, `1`          |                                                                    |
| `SANDBOX_MEMORY`, `SANDBOX_CPUS` | `1g`, `2`            |                                                                    |
| `PUID`, `PGID`                   | your user            | Owner of data and exchange folders                                 |

Host lists are comma-separated and accept `host`, `host:port` and `*.host`.
