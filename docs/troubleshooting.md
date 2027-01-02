# Troubleshooting

| Symptom                                                           | Cause and remedy                                                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Engine restarts, log says "Invalid configuration"                 | The message names the variable to fix in `.env`                                                                |
| `EACCES` in the Engine log                                        | `PUID` and `PGID` must own `runtime/data` and `runtime/exchange`                                               |
| "The model provider could not be reached", or "returned an error" | See `docker compose logs engine egress-engine`. A `deny` line means the host is missing in `LLM_ALLOWED_HOSTS` |
| "The sandbox is unavailable"                                      | `docker compose ps sandbox`; it may have hit its memory limit                                                  |
| Agent cannot download something                                   | `docker compose logs egress-sandbox` shows the refused host                                                    |
| `forbidden_origin`                                                | The HTTPS proxy must keep the original `Host` header                                                           |
| App cannot be installed on iPhone                                 | It needs HTTPS, and Safari                                                                                     |
| `input/output error` or `no space left` while building            | Free disk space, then restart Docker                                                                           |
