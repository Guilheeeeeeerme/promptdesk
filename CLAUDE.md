# CLAUDE.md — PromptDesk

Public demo of policy-guided support drafts on `gflab.dev`. The original multi-tenant platform (admin SSO, dual Postgres, JEV guidelines) stays in this repo for private development.

Agent behavioral rules: see [AGENTS.md](./AGENTS.md). LLM policy reference (also used by Argus/Quizzeira): [docs/guardrails.md](./docs/guardrails.md).

## Live

| App | URL |
| --- | --- |
| Public demo | https://promptdesk.gflab.dev |
| Support inbox | https://promptdesk-support.gflab.dev |
| API health | https://promptdesk-api.gflab.dev/health |

The live public demo uses `apps/demo` and `apps/web/demo`, Redis, and Gemini Flash-Lite. See [Deployment](docs/DEPLOYMENT.md). GET `https://promptdesk-api.gflab.dev/` returns 403 without an allowed Origin; the health check is `/health`. The original NestJS and Prisma platform below is for private development and is not on the live map.

## Layout

Multi-app repo (no root `package.json` — each app has its own lockfile):

| Path | Role |
| --- | --- |
| `apps/api` | NestJS API, dual Prisma, Socket.IO, BullMQ producers |
| `apps/chat-worker` | BullMQ consumer → Gemini generation + JEV guideline decisions |
| `apps/web` | Vite admin + SSO host |
| `apps/support` | Vite support-chat MFE |
| `apps/shared/auth` | Shared auth helpers |
| `apps/shared/ui` | Shared UI pieces |

## Architecture

The live public demo is a separate Fastify + Redis + worker stack behind Caddy. The diagram below is the private platform.

```
web (SSO) / support MFE
        │  Bearer opaque session
        ▼
     NestJS API ── Redis (sessions, BullMQ, pub/sub)
        ├── Postgres (users, companies, guidelines)
        └── Postgres-chat (conversations, messages, customers)
                 │ enqueue
                 ▼
            chat-worker → LLM → status → Socket.IO → browser
```

## Stack

- Live public demo: Fastify, Redis, BullMQ, React/Vite, Gemini Flash-Lite, Caddy on the Hostinger VPS
- NestJS, Prisma, Socket.IO, BullMQ, React/Vite, Node 22 in CI
- Separate core/chat Postgres databases + Redis; Gemini-only generation, JEV guideline decisions
- Prompts live in `apps/chat-worker/prompts/registry.yml` (not inline in code)

## Local

```bash
cp .env.example .env.local.docker   # dual Compose Postgres (core + chat) + hot reload
cp .env.local.docker .env
docker compose up --build
# or: scripts/up.sh
```

**DB:** private development uses separate PostgreSQL core and chat databases. The public demo uses a versioned scenario catalog and temporary Redis sessions.

## Commands

```bash
# API (apps/api)
npm ci
npm run prisma:generate
npm run prisma:migrate
npm test
npm run lint

# Worker (apps/chat-worker)
npm test

# Frontends (apps/web, apps/support)
# oxlint via each app's package scripts
```

CI: see .github/workflows/public-demo.yml.

Seeds: `seed` / `seed:platform` / `seed:demo` under `apps/api`.

## Conventions

- Dual Prisma schemas: `apps/api/prisma/schema.prisma` and `apps/api/prisma-chat/schema.prisma` — keep DBs/roles separate.
- SSO return origins allow-listed via `SSO_RETURN_ORIGINS` (open-redirect safe).
- Chat generation is Gemini. Guideline checks are JEV when `JEV_GUIDELINE_MODE=active`.
- Guardrails: deterministic screening before LLM; untrusted data only in fenced user-message context; never into system instructions; never log message/guideline bodies.
- Gemini is called directly. Set provider base URLs from `.env.example`. Prod chat needs a real `GEMINI_API_KEY`.
