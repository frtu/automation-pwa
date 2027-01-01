# Quickstart Validation

1. `runtime/scripts/init.sh`, then set `LLM_API_KEY` in `runtime/.env`.
2. `cd runtime && docker compose up -d --build`; expect five healthy services.
3. Open <http://localhost:8080>, sign in with `ACCESS_TOKEN`, send a message, see it stream.
4. Upload a text file, attach it, ask for a summary in outgoing, download it.
5. Ask the agent to fetch `https://example.com`; approve the request; it succeeds.
6. `docker compose restart`; the conversation is still there.
7. `runtime/scripts/verify-security.sh`; every check passes.
