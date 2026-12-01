# ARTHEN — commerce platform

The permanent storefront, admin, and API for a Thai streetwear brand.
Launch scope: one pre-order product, PromptPay bank transfer with slip
verification, English UI. Built to absorb 3–5 years of growth (20–50 SKUs,
collections, card payments, stocked inventory, customer accounts) as
additive changes — see [ARCHITECTURE.md](ARCHITECTURE.md).

## Stack

pnpm workspaces + Turborepo · Cloudflare Workers · Next.js 16 via
`@opennextjs/cloudflare` (storefront) · Vite + React 19 + TanStack (admin) ·
Hono (API) · PostgreSQL 17 + Drizzle via Hyperdrive · Better Auth ·
R2 · KV · LINE + Resend · Sentry · Vitest · Biome.

## Quick start (local)

Prereqs: Node ≥ 22, pnpm 9, Docker Desktop running.

```bash
pnpm install
pnpm run setup      # copies .env, starts Postgres (:5439), migrates, seeds
pnpm dev            # api :8787 · storefront :3000 · admin :5173
```

The seed produces a finished-looking shop: a full product with size chart and
images, 10 orders in every status, FAQ, reviews, policies. Admin login is
`ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` from `.env`
(defaults: `owner@arthen.local` / `arthen-dev-password`).

| App        | Local                 | Production                         |
| ---------- | --------------------- | ---------------------------------- |
| Storefront | http://localhost:3000 | `https://REPLACE_DOMAIN.com`       |
| Admin      | http://localhost:5173 | `https://admin.REPLACE_DOMAIN.com` |
| API        | http://localhost:8787 | `https://api.REPLACE_DOMAIN.com`   |

## Commands

| Command                                               | Does                                                           |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| `pnpm dev`                                            | run all three apps                                             |
| `pnpm build`                                          | build all apps                                                 |
| `pnpm typecheck` / `pnpm lint` / `pnpm test`          | verify everything (db/api tests need `pnpm db:up`)             |
| `pnpm db:up`                                          | start local Postgres (Docker, host port **5439**)              |
| `pnpm db:generate` / `db:migrate` / `db:migrate:prod` | Drizzle migrations                                             |
| `pnpm db:seed`                                        | reset + seed the local database                                |
| `pnpm db:studio`                                      | Drizzle Studio                                                 |
| `pnpm run setup`                                      | one-shot local bootstrap (env + db + migrate + seed)           |
| `pnpm check:secrets`                                  | scan built bundles for leaked secrets                          |
| `pnpm deploy`                                         | deploy api → storefront → admin (CI does this on push to main) |

## Repository map

```
packages/core       pure domain — money, pricing, order state machine, PromptPay
packages/contracts  Zod schemas shared by every boundary
packages/db         Drizzle schema, concurrency-safe SQL, repositories, seed
packages/ui         design tokens (tokens.css) + shared primitives
apps/api            Hono Worker — public + admin API, auth, cron, R2, notify
apps/storefront     Next.js 16 storefront (OpenNext on Workers)
apps/admin          Vite SPA — run the whole shop without a deploy
scripts/            setup, secret/token checks, media upload, create-admin
```

## Documents

- [SETUP.md](docs/SETUP.md) — click-by-click production setup, every `REPLACE_*`
- [PRE-LAUNCH.md](docs/PRE-LAUNCH.md) — security & readiness checklist before the first drop
- [DEPLOY.md](docs/DEPLOY.md) — deploys, safe migrations, rollback
- [ARCHITECTURE.md](ARCHITECTURE.md) — the dependency rule and the seams
- [UI-HANDOFF.md](docs/UI-HANDOFF.md) — for the designer: what to touch, every state
- [RUNBOOK.md](docs/RUNBOOK.md) — 2 a.m. incidents, backups, refunds, lockouts
