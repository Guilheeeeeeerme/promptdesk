# PromptDesk

**Policy-guided AI drafts for customer support teams.** Try an online bookstore's return, shipping and damage policies. Change a customer's question, read the draft and check it against the rule beside it.

[Try Live Demo](https://promptdesk.gflab.dev) · [Support inbox](https://promptdesk-support.gflab.dev) · [Service health](https://promptdesk-api.gflab.dev/health) · [Case study](docs/PORTFOLIO.md)

![Folio Books support inbox with a Gemini draft and the applicable return policy](docs/screenshots/inbox-desktop.png)

## A one-minute walkthrough

1. Select **Try Live Demo**. No account or API key is required.
2. Open **Guidelines** and try **30-day returns**. Send the sample message.
3. Ask what would change if the book had been delivered 45 days ago. Compare both drafts with the policy.
4. Open **History** or **Reset demo**. Sessions expire after 30 minutes.

Use fictional details only. Messages can be sent to Google Gemini. A draft never initiates a refund, contacts a customer or changes an order. AI output can be wrong. Review it before acting.

[Dashboard](docs/screenshots/dashboard-desktop.png) · [Guidelines](docs/screenshots/guidelines-tablet.png) · [Mobile conversation](docs/screenshots/inbox-mobile.png) · [All captures](docs/screenshots)

## Architecture

```mermaid
flowchart LR
    A[React dashboard] -->|HTTPS| C[Caddy]
    B[React support inbox] -->|HTTPS| C
    C --> W[Static Vite bundle]
    C --> D[Fastify API]
    D -->|session and job| R[(Redis)]
    R --> Q[BullMQ worker]
    Q -->|bounded context| G[Gemini Flash-Lite]
    Q -->|validated draft| R
    R -->|pub/sub| D
    D -->|server-sent events| C
```

The [original platform](apps/api) uses NestJS, Prisma, separate PostgreSQL core and chat roles, authenticated tenant administration, a [support client](apps/support) and Socket.IO. The [original worker](apps/chat-worker) supports guideline screening and JEV decisions. These components remain available for private development.

The public edition gives each visitor an isolated workspace in one fictional tenant. The [API and worker](apps/demo) share the original prompt registry and content guardrails. The public stack has no route to tenant administration, real accounts or platform databases. Its immutable catalog replaces a privileged seed login. The [two web surfaces](apps/web/demo) use a single versioned React bundle and a host-only API session, so no token crosses a URL.

- **Message lifecycle.** An idempotent POST reserves a message. A BullMQ job contains identifiers. The worker reads the current session, publishes processing state, drafts a reply and writes it only if the original state still matches. Reset or expiry prevents stale writes. Server-sent events deliver updates, with polling during interruptions.
- **Inference.** The scenario selects a fixed policy. Customer text and recent history stay outside system instructions. Inputs are bounded, outputs are screened and interrupted or unavailable generations use explicitly labeled simulations. No model can run tools or change data outside the draft.
- **Limits.** Each session allows 12 messages of up to 600 characters, one pending draft and six sends per minute. Each IP can submit 20 messages per hour. Production admits five model attempts per minute and 100 per 24-hour counter window, including retries. Two jobs can run concurrently. Each call has a 12-second timeout and a 512-token output ceiling.
- **Security.** Secure HttpOnly SameSite cookies, explicit browser origins, CSP, schema validation, private Redis, a worker-only secret and bounded logs. The UI never receives provider credentials.
- **Operations.** Structured logs report route timings, queue delay, model status, usage and reply source. Health checks include the worker heartbeat. [Deployment and recovery](docs/DEPLOYMENT.md) describe the GitHub Actions checks and operator-triggered production promotion.

## Local development

Use Node.js 22, npm and an isolated Redis 7 instance. From the repository root, in a POSIX shell:

```sh
docker run -d --rm --name promptdesk-dev -p 127.0.0.1:16379:6379 redis:7.4-alpine
cd apps/demo
npm ci
npm run build
export REDIS_URL=redis://127.0.0.1:16379 NODE_ENV=development
node dist/worker.js &
node dist/api.js
```

In another terminal run `cd apps/web && npm ci && npm run dev:demo` and open [the local demo](http://localhost:8080/demo.html). Without the worker secret, local answers are labeled simulations. The API defaults to port 3000. Production sets REDIS_URL, GEMINI_MODEL and LLM_DAILY_BUDGET in Compose. Keep development mode off in production.

## Verification

- In apps/demo, run `npm run lint` and `TEST_REDIS_URL=redis://127.0.0.1:16380 npm test` against a separate disposable Redis listening on port 16380. Without TEST_REDIS_URL the integration case is skipped.
- In apps/web, run `npm run build:demo && npx oxlint demo`.
- Follow the [Playwright guide](apps/e2e/README.md) for desktop, tablet, mobile, isolation, recovery and live inference checks. See [release evidence](docs/PORTFOLIO.md#release-evidence).

## Boundaries

This is an independent portfolio project. The public scenario catalog is read-only. Visitors cannot provision tenants or edit shared policies. History expires and has no export or recovery guarantee. The deployment depends on one host and free-tier model availability. Real-time delivery uses one-way events because customer actions already use HTTP. No external decision service is required for three fixed policies.

[Guardrails](docs/guardrails.md) · [Private platform routing](docs/intelligence-routing.md) · [Prompt catalog](apps/chat-worker/prompts/registry.yml)
