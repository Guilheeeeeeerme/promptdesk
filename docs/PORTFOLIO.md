# PromptDesk — AI Support Copilot

**Project type** · Independent portfolio project

**Role** · Full-stack engineer and product owner

**Live product** · https://promptdesk.gflab.dev

**Source** · https://github.com/Guilheeeeeeerme/promptdesk

## One sentence

I built a customer support workspace where agents can compare an AI-generated reply with the business rule that shaped it.

## Toptal project description

Support teams need to answer everyday requests consistently while accounting for exceptions. I built PromptDesk to make policy review part of the drafting workflow. A visitor can open a fictional bookstore, choose a return, shipping or damage case, change the customer's question and review a live Gemini draft alongside the applicable guideline.

I owned the product design, React interfaces, TypeScript APIs, queue processing, model integration, deployment and browser validation. To open the product to anonymous visitors, I separated the public workspace from the multi-tenant administration platform. I reused the existing prompt and safety checks, limited inference costs and made simulated responses explicit when live generation is unavailable.

## Technical contribution

The original SaaS platform separates organizational data from chat records using NestJS, Prisma and two PostgreSQL databases. The public experience shares the policy catalog across visitors while isolating their conversations in expiring Redis sessions. An opaque cookie connects the dashboard and support inbox without putting credentials in browser URLs.

The difficult case was a delayed reply arriving after a visitor reset the workspace. I used version-sensitive Redis writes so a stale worker cannot resurrect an old conversation. BullMQ separates generation from HTTP requests. Server-sent events show progress and polling covers interrupted connections. I instrumented queue delay, model latency, token consumption and response source without logging message content.

I used AI-assisted development for implementation and test coverage, then checked the release against real browser sessions, queue events and provider usage. The public deployment runs on a single VPS with a worker-only Gemini credential and explicit request budgets.

## Release evidence

Production check on 31 December 2026, revision aabffdd. Each row represents one synthetic interaction in Chrome. These are observations from a smoke test, not latency guarantees or customer outcomes.

| Viewport | Scenario | Send to visible draft | Queue delay | Model call | Total tokens |
|---|---|---:|---:|---:|---:|
| 1440 × 960 | Return | 1,011 ms | 10 ms | 820 ms | 240 |
| 820 × 1180 | Delayed shipment | 1,454 ms | 3 ms | 1,164 ms | 235 |
| 390 × 844 | Damaged book | 914 ms | 4 ms | 691 ms | 231 |

All three cases received a Gemini draft via the live workflow. Browser checks covered independent histories, reload, reset and completed events. Local tests exercised expiration, rate limits and simulated service interruptions. Reproduce using the [browser suite](../apps/e2e/README.md) with PD_LIVE and PD_REQUIRE_GEMINI enabled.

## Toptal fields

- **Project name** — PromptDesk | Policy-Guided AI Customer Support
- **URL** — https://promptdesk.gflab.dev
- **Short summary** — Built a multi-tenant support platform and a public, sign-up-free demo that pairs Gemini drafts with visible store policies. Implemented asynchronous processing, session isolation, usage limits, recovery and browser-based production checks.
- **Skills** — AI Engineering, Full-stack Engineering, Backend Engineering, Distributed Systems, Real-time Applications, Observability, Reliability, Product Engineering
- **Technologies** — TypeScript, React, Node.js, NestJS, Fastify, Prisma, PostgreSQL, Redis, BullMQ, Gemini, Docker, Caddy, GitHub Actions, Playwright

## LinkedIn

What should a support agent say when a book arrives damaged? In PromptDesk, you can compare a live AI draft with the store policy, change the facts and try again. I built this independent project to explore how business rules, asynchronous processing and human review fit together. Try it without signing up at https://promptdesk.gflab.dev

## Résumé

Built and deployed an AI support platform with tenant-aware data separation, policy-guided Gemini drafts, Redis-backed queues and real-time updates. Validated session isolation and live inference across three browser viewports.

## Suggested image order

1. [Support inbox](screenshots/inbox-desktop.png) — lead with the policy and its resulting draft.
2. [Guidelines](screenshots/guidelines-desktop.png) — explain how the team defines a response.
3. [Mobile case](screenshots/inbox-mobile.png) — show the damaged-item scenario.
4. [Dashboard](screenshots/dashboard-desktop.png) — show how visitors find a case.
5. [Landing page](screenshots/landing-desktop.png) — close with the invitation to try it.
