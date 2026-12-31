# AGENTS.md — PromptDesk

Coding-agent rules for this repository.

| Reference | Doc |
| --- | --- |
| Project map | [CLAUDE.md](./CLAUDE.md) · [README.md](./README.md) |
| Guardrails contract (reference impl) | [docs/guardrails.md](./docs/guardrails.md) |
| Gemini+JEV routing | [docs/intelligence-routing.md](./docs/intelligence-routing.md) |

## Scope

- Work inside `apps/` and `docs/` in this repo.
- Public demo operations use .github/workflows/public-demo.yml and deploy/compose.prod.yml. See docs/DEPLOYMENT.md. Keep private platform credentials and administrative routes out of the demo.
- Prefer the smallest sufficient change. Avoid broad refactors and full-matrix test runs unless asked.

## Live

Public demo hosts: `promptdesk.gflab.dev`, `promptdesk-api.gflab.dev`, `promptdesk-support.gflab.dev`. Health: `https://promptdesk-api.gflab.dev/health`. Edge: Caddy. Runtime: Compose on the Hostinger VPS. Do not treat `promptdesk.gflab.dev` as the private admin. Do not deploy this demo through the Dokploy panel.

## Hard rules

| Rule | Detail |
| --- | --- |
| **Dual DBs** | Core (`prisma/`) and chat (`prisma-chat/`) stay separate — never merge schemas, clients, or Postgres roles. |
| **SSO** | Keep `SSO_RETURN_ORIGINS` allow-listing; no open redirects in MFE hash-token handoff. |
| **LLM / prompts** | Prompts in `apps/chat-worker/prompts/registry.yml` only. Never put untrusted guidelines/chat history in system instructions. Fail closed. Do not log message or guideline content. |
| **Provider policy** | Gemini generates chat replies. JEV Choice validates guidelines (`JEV_GUIDELINE_MODE`, `apps/chat-worker/src/jev.service.ts`). See [docs/guardrails.md](./docs/guardrails.md). |
| **Env** | `.env.example` → `.env`; never commit secrets. Prod requires real provider keys. |
| **Guardrails reference** | This repo is the OWASP-aligned LLM guardrails reference for Argus and Quizzeira. Do not weaken contracts without an explicit task. |

## Verification

```bash
# Public demo
cd apps/demo && npm run lint && npm test
cd apps/web && npm run build:demo && npx oxlint demo

# Private platform (only if that tree was touched)
cd apps/api && npm run prisma:generate && npm test && npm run lint
```

## Communication

User-facing text in English.
