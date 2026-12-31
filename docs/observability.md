# Observability — public demo logs

The live PromptDesk demo on `gflab.dev` writes structured logs to container stdout. Compose keeps a local json-file window (`max-size: 5m`, `max-file: 3`). There is no hosted log-aggregation hub on the live map.

## What to inspect

- Nest-style JSON is not the public demo path. The demo API and worker log route timings, queue delay, model status, usage, and reply source.
- Guardrails unchanged: never log chat message or guideline bodies — ids/status only (`docs/guardrails.md`).
- Health requires a recent worker heartbeat in Redis. See [DEPLOYMENT.md](./DEPLOYMENT.md).

## Private platform

The original NestJS API and chat-worker can still emit JSON logs for private development. That path is off the live map.
