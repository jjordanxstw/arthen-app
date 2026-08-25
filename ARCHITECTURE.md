# Architecture

The permanent commerce platform for ARTHEN. Launch scope is one pre-order
product paid by PromptPay transfer — but every seam where the next three years
of growth lands (more SKUs, card payments, stocked inventory, customer
accounts) already exists as an interface, a table, or a column. Growth is
additive; nothing here needs a rewrite.

## The dependency rule

```
                ┌───────────────────────────┐
                │        packages/core       │   pure TS — money, pricing,
                │  (no framework imports)    │   state machine, PromptPay,
                └─────▲──────────▲──────────┘   provider seam, templates
                      │          │
        ┌─────────────┘          └──────────────┐
┌───────┴────────┐                     ┌────────┴────────┐
│  packages/db   │                     │ packages/contracts │  Zod for every
│ schema · SQL · │                     │  (wire shapes)     │  boundary
│ repositories   │                     └────────▲───────────┘
└───────▲────────┘                              │
        │              ┌────────────────────────┼──────────────┐
        │              │                        │              │
┌───────┴──────┐  ┌────┴──────────┐   ┌─────────┴───┐  ┌───────┴──────┐
│   apps/api   │  │ packages/ui   │◄──┤ storefront  │  │  apps/admin  │
│ Hono Worker  │  │ tokens + prim.│   │  Next.js 16 │  │  Vite SPA    │
└──────────────┘  └───────────────┘   └─────────────┘  └──────────────┘

core       → nothing (TS stdlib only; zod permitted)
db         → core
contracts  → core
ui         → nothing (React + CSS only)
api        → core, db, contracts
storefront → contracts, ui, core (types + formatting only)
admin      → contracts, ui, core (types + formatting only)
```

Enforced by `packages/core/test/boundaries.test.ts`, which walks every file in
`core/src` and fails on any import of hono, react, next, drizzle, postgres, or
`@cloudflare/*` — or any non-relative import at all (zod excepted).

## Why `packages/core` exists

Everything that makes this a *business* rather than a website lives there:
money arithmetic, order pricing, the order state machine, quota/stock rules,
the PromptPay payload, the payment-provider interface, notification templates.
None of it knows about HTTP, React, Postgres, or Cloudflare, which means:

- It runs identically in the Worker, in Node tests, and in the browser
  (`formatMoney` renders prices client-side from the same code that prices
  orders server-side).
- The rules are tested exhaustively (state-machine matrix, CRC vectors, float
  drift) in milliseconds, with no database.
- Swapping any framework above it — even Postgres — cannot change what an
  order costs or which transitions are legal.

Two invariants are absolute and enforced in code review + tests:

1. **Every order status change goes through `assertTransition`.** No code
   writes `orders.status` directly; the repositories call the state machine
   first, and conditional `UPDATE … WHERE status = <from>` closes races.
2. **Every inventory change writes an `inventory_movements` row** in the same
   transaction. The counters (`claimed`, `stock`, `reserved`) are a cache; the
   ledger is the truth.

## Concurrency model

Quota/stock mutation happens **only** in handwritten SQL functions
(`packages/db/migrations/0001_domain_functions.sql`): single-statement
conditional updates like

```sql
UPDATE variants SET claimed = claimed + p_qty
WHERE id = p_variant_id AND (quota IS NULL OR claimed + p_qty <= quota)
```

Postgres row locks serialize concurrent callers, so overselling is impossible
by construction — proven by tests firing 50 concurrent claims at quota 10 and
200 concurrent reserves at stock 10. `release_expired_reservations` flips
`released` in the same statement that selects the rows, which is what makes
the 5-minute cron idempotent: a second run finds nothing to release.

Reservations of orders in `payment_submitted` are never expired — a customer
who paid and is waiting for slip review keeps their hold until an admin
decides. Rejection resets a fresh 24-hour window.

One Workers-specific rule: the Postgres client is created **per request** and
disposed with `ctx.waitUntil` (`apps/api/src/app.ts`). Workers forbid reusing
I/O objects across requests; Hyperdrive makes per-request connections cheap by
pooling upstream.

## How to add a payment provider (e.g. Omise cards)

1. In `packages/core/src/payment/`, add `omise.ts` implementing
   `PaymentProvider` — `createPayment` (returns a `redirectUrl` intent) plus
   `verifyWebhook` and `getPayment`.
2. Register it in `apps/api/src/app.ts` next to PromptPay:
   `registry.register(new OmiseProvider({ secretKey: config.OMISE_SECRET }))`.
3. Done. Checkout already resolves providers from the registry;
   `POST /v1/webhooks/omise` stops returning 501 the moment `verifyWebhook`
   exists, and `processed_events` already dedupes replayed events.
   **No order logic changes.**

## How to add a product

Admin → Products → New product. Fill the form, add variants (size × colour
with quota or stock), attach images from the media library, publish. It is on
the storefront immediately — grid, PDP, search, checkout, everything. No code,
no deploy. (Proven in the Definition-of-Done checklist.)

## How to switch a product pre-order → stocked

Admin → product → Selling mode → "Stocked", then set `stock` per variant in
Inventory. Both counter pairs (`quota/claimed`, `stock/reserved`) exist on
every variant from day one, both SQL paths are implemented and tested, and the
state machine already routes stocked orders `confirmed → packing` (skipping
`in_production`). It is a data change, not a migration.

## How to add a new home section type

1. `packages/contracts/src/content.ts`: add the type to `HOME_SECTION_TYPES`,
   write its content schema, add it to `homeSectionContentSchemas` and the
   `homeSectionUpsertSchema` union; extend `resolvedHomeSectionSchema` in
   `home.ts` if it needs resolved data.
2. `packages/db`: add the enum value to `home_section_type`
   (`ALTER TYPE … ADD VALUE` migration) and, if it needs data, a resolve case
   in `repo/content.ts`.
3. Storefront: one render case in `components/home/sections.tsx`.
4. Admin: one form case in `screens/homepage.tsx`.

The `home.test.ts` API test enumerates every type, so a missing resolve case
fails CI, and unknown/invalid stored content is *skipped*, never a crash.

## Deliberately not built (spec §19)

| Not built | Why — and what exists instead |
| --- | --- |
| Event sourcing / CQRS | `inventory_movements` + `admin_actions` give the audit trail that matters; full ES adds replay/projection machinery a 1-product shop will never exercise. |
| Microservices / message queue | One Worker, one DB. `ctx.waitUntil` covers "after the response" work; crons cover schedules. A queue becomes worth it at volumes ~100× launch. |
| Redis | Workers KV covers rate limiting; Postgres covers everything durable. |
| GraphQL | The API has exactly two known clients; typed REST via shared Zod + `AppType` is simpler and end-to-end typed already. |
| External search service | Postgres full-text over ≤50 SKUs is instant. The `q` parameter is the seam if that ever changes. |
| Roles beyond owner/admin | The `role` enum and guard middleware exist; new roles are an enum value + a guard rule when a reason appears. |
| i18n framework | All copy already lives in one `copy.ts` per app — the extraction work i18n needs is done; the framework can wait for the second language. |
| Staging environment | Spec decision: production only. DEPLOY.md's Neon-branch flow covers safe migration testing. |
| 2FA | Better Auth supports it as a plugin; enable when the team is bigger than two known people. |
| Card payments | The `PaymentProvider` interface, `payments.provider_ref`, webhook route, and `processed_events` are all in place (see above). |
| Automated slip OCR | Manual review is minutes/day at launch volume and catches what OCR would not; `payment_proofs.declared_*` already stores what OCR would extract. |
| Customer accounts | Better Auth runs the whole auth stack already; customer accounts are a role value + storefront session UI later. Orders are keyed by email now. |
| Discount codes | `orders.discount_minor` and `calculateOrderTotal({ discount })` are wired end to end; only the code-entry UI and a codes table are missing. |
| Subscriptions / multi-warehouse / multi-currency | No plausible 3-year need. Money already carries a currency everywhere, so multi-currency starts from typed ground, not a refactor. |

## Data-shape notes

- **Money** is `{ amountMinor, currency }` in core/contracts and `*_minor int`
  + `currency char(3)` columns in the DB. No floats cross any boundary;
  formatting divides for display only.
- **Timestamps** are `timestamptz` (UTC) and rendered `Asia/Bangkok` by the
  `format.ts` helpers in each app. Order numbers use the Bangkok business day.
- **Order items are snapshots.** Name, SKU, size, colour, price, image key are
  copied at checkout; product edits or deletion never rewrite history.
- **Mixed carts** (pre-order + stocked in one order) are rejected with
  `VALIDATION_ERROR` — `orders.selling_mode` is single-valued by design;
  future support means splitting into two orders at checkout.
