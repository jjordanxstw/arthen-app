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

Everything that makes this a _business_ rather than a website lives there:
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

## The homepage

There is one screen and it is the gate — a menu, the way a game opens. It used
to be a row in a ten-type `home_sections` builder; nine of those types had
renderers and admin editors that no route ever reached, so the builder went in
favour of four columns on `site_settings.cover` (migration 0010, which carries
the live gate row across before dropping the table).

To change what it shows: Admin → Site settings. To change the room behind the
panel, see the gate section of `docs/UI-HANDOFF.md` — that one is code.

## Deliberately not built (spec §19)

| Not built                                        | Why — and what exists instead                                                                                                                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Event sourcing / CQRS                            | `inventory_movements` + `admin_actions` give the audit trail that matters; full ES adds replay/projection machinery a 1-product shop will never exercise.                                                                                        |
| Microservices / message queue                    | One Worker, one DB. `ctx.waitUntil` covers "after the response" work; crons cover schedules. A queue becomes worth it at volumes ~100× launch.                                                                                                   |
| Redis                                            | Workers KV covers rate limiting; Postgres covers everything durable.                                                                                                                                                                             |
| GraphQL                                          | The API has exactly two known clients; typed REST via shared Zod + `AppType` is simpler and end-to-end typed already.                                                                                                                            |
| External search service                          | Postgres full-text over ≤50 SKUs is instant. The `q` parameter is the seam if that ever changes.                                                                                                                                                 |
| Roles beyond owner/admin                         | The `role` enum and guard middleware exist; new roles are an enum value + a guard rule when a reason appears.                                                                                                                                    |
| i18n framework                                   | All copy already lives in one `copy.ts` per app — the extraction work i18n needs is done; the framework can wait for the second language.                                                                                                        |
| Staging environment                              | Spec decision: production only. DEPLOY.md's Neon-branch flow covers safe migration testing.                                                                                                                                                      |
| 2FA                                              | Better Auth supports it as a plugin; enable when the team is bigger than two known people.                                                                                                                                                       |
| Card payments                                    | The `PaymentProvider` interface, `payments.provider_ref`, webhook route, and `processed_events` are all in place (see above).                                                                                                                    |
| Automated slip OCR                               | Manual review is minutes/day at launch volume and catches what OCR would not; `payment_proofs.declared_*` already stores what OCR would extract.                                                                                                 |
| Customer accounts                                | Better Auth runs the whole auth stack already; customer accounts are a role value + storefront session UI later. Orders are keyed by email now, and Admin → Customers already assembles a profile, order history and size history from that key. |
| Subscriptions / multi-warehouse / multi-currency | No plausible 3-year need. Money already carries a currency everywhere, so multi-currency starts from typed ground, not a refactor.                                                                                                               |

## Security model

- **Client bundles carry no secrets** — enforced by `pnpm check:secrets` over
  built output (env schemas live in the `@arthen/contracts/env` subpath so
  even variable _names_ stay out of browser code). The PromptPay ID exists
  only server-side; QR payloads are generated per request. Note that the QR
  itself necessarily reveals the registered PromptPay identity to the paying
  customer — that is the protocol; SETUP.md §13a covers using a business
  number or juristic tax-ID so it is never personal data.
- **Payment pages are capability-gated.** Order numbers are sequential (spec
  format), so `GET /v1/checkout/:number/payment` and the proof endpoints
  additionally require the order's random `pay_token` (issued once at
  checkout, embedded in email links) or the checkout email. Enumerating
  numbers yields uniform 404s.
- **Inventory-hold abuse** ("spam checkouts, let the countdown run") is
  bounded four ways: ≤10 units per order, ≤3 open unpaid orders per email
  _or_ phone, 5 checkouts/10 min per IP (KV), and optional Cloudflare
  Turnstile on checkout (SETUP.md §14) for scripted/distributed attacks.
  Holds self-heal: the idempotent 5-minute cron releases everything unpaid
  past its TTL (`RESERVATION_TTL_MINUTES`, 30 by default). Customer-facing reads
  apply the deadline themselves (`effectiveStatus`), so the window closes on
  time even between cron passes. A slip under review holds without a timer,
  and the second rejected slip on an order cancels it (`PROOF_REJECTION_LIMIT`).
- **Admin surface**: Better Auth sessions (no self-signup, login rate-limited,
  secure cross-subdomain cookies in prod), role guard on every route, JSON
  bodies force CORS preflights, and every mutation lands in `admin_actions`.
  `owner` and `admin` differ in exactly one place: the `/staff` routes
  (`requireOwner`). Staff changes act directly on the Better Auth tables —
  a password reset deletes the target's sessions, and the last owner can be
  neither demoted nor removed.
- **Rate limits live where the identity is.** The API limits by
  `cf-connecting-ip`, which for calls the storefront Worker proxies (the
  holding-page password) is one shared egress address — so that limit is a
  loose backstop and the real per-visitor count is in the storefront's KV
  (`allowUnlockAttempt`). The `/v1/health?db=1` probe is capped per IP so an
  outsider cannot use it to hold the Neon compute awake.
- **Headers everywhere**: API sets CSP/HSTS/nosniff/frame denial in
  middleware; the admin via Workers Assets `public/_headers`; the storefront
  sets HSTS and friends in `next.config.ts` and its **CSP per request** in
  `middleware.ts` (`lib/csp.ts`): a fresh nonce on every response, handed to
  Next through the request headers so its hydration scripts carry it, and to
  our JSON-LD tags through `x-nonce`. No `'unsafe-inline'` for scripts and no
  `'strict-dynamic'` — the host list has to survive for Turnstile and the
  Cloudflare beacon, which is injected at the edge without our nonce.
- **The holding-page cookie carries a token**, not just presence: the value
  is `site_settings.maintenance_preview_token`, mirrored into KV with the
  rest of the holding blob and rotated whenever the password changes. The
  middleware compares cookie to KV, so a forged `arthen_preview=1` opens
  nothing and a new password ends every preview at once.
- **Customer reviews are capability-gated** the same way payment pages are:
  the review link carries the order's `pay_token`, the order must be shipped
  or delivered, and one review per order is enforced by a partial unique
  index. They land unpublished; only published, customer-sourced rows feed
  `AggregateRating`.
- **Injection**: Zod at every boundary; Drizzle parameterized queries only;
  CSV exports defuse spreadsheet formula injection (leading `=+-@` gets an
  apostrophe); admin markdown is HTML-stripped before rendering and link
  schemes are whitelisted after (http/https/mailto/tel/relative).
- **Accepted risks (documented, small)**: presigned PUTs don't bind file
  size/type at the R2 layer (uploads are rate-limited and only admins view
  proof keys); order lookup requires number+email rather than a token.

## Keeping the database asleep

Neon suspends a compute after five idle minutes, and the free plan allows about
400 hours of wake time a month. Three things used to prevent it ever sleeping;
all three are now closed:

- **The five-minute expiry cron** opened a transaction whether or not anything
  was held — 288 wakeups a day on its own. It now reads a watermark from KV
  (`apps/api/src/expiry.ts`) and touches Postgres only when a hold has actually
  fallen due. Checkout and proof-rejection arm the watermark downwards, so the
  cron can be early but never late, and the daily summary sweeps unconditionally
  so a lost KV write cannot strand a hold for longer than a day.
- **Every storefront read was `cache: "no-store"`**, so one crawler sweep cost
  hundreds of statements. Reads now carry revalidate windows
  (`apps/storefront/src/lib/api.ts`) backed by a KV incremental cache. Rendering
  stays per-request — `connection()` in `getSite` keeps it that way, so nothing
  prerenders against an API that is not running at build time — and the saving
  comes from the fetch data cache. Live stock, orders and payment windows are
  still uncached.
- **`/v1/health` ran `SELECT 1`**, so any uptime monitor held the compute up.
  The database probe now needs `?db=1`.

Closing the shop (RUNBOOK → "Close the shop") takes it further: the holding
flag is mirrored into KV, and `proxy.ts` plus the short-circuit in `getSite`
mean a closed shop answers every request — crawlers included — without a single
query.

## Operations that are records, not statuses

- **Refunds** are rows (`refunds`: amount, reason, transfer reference, who),
  because a partial refund is common and a status cannot carry an amount. The
  ceiling is enforced in the repo across all refunds on the order; only a
  refund that "closes" the order changes its status (via `transitionOrder`,
  so stock returns exactly as a cancellation would).
- **Notifications** are logged (`notifications`) with the rendered body by
  `createNotifier` itself, so a send that failed can be replayed from the
  order sheet without recomputing the template against data that has since
  changed. Logging is best-effort and never fails the send.
- **Manual orders** reuse the checkout repo end to end (`createOrder`, the
  payment intent, the watermark) so an order sold over LINE differs from a
  storefront one only by `admin_actions`; `markOrderPaidManually` walks the
  same two transitions a slip approval would, then consumes the reservation.
- **Shipping** is a profile on `site_settings.shipping` read inside
  `priceCart`, so the storefront quote, the checkout total and the admin's
  manual order cannot disagree. Empty profile ≡ the original per-product rate.

## Data-shape notes

- **Money** is `{ amountMinor, currency }` in core/contracts and `*_minor int`
    - `currency char(3)` columns in the DB. No floats cross any boundary;
      formatting divides for display only.
- **Timestamps** are `timestamptz` (UTC) and rendered `Asia/Bangkok` by the
  `format.ts` helpers in each app. Order numbers use the Bangkok business day.
- **Order items are snapshots.** Name, SKU, size, colour, price, image key are
  copied at checkout; product edits or deletion never rewrite history.
- **Mixed carts** (pre-order + stocked in one order) are rejected with
  `VALIDATION_ERROR` — `orders.selling_mode` is single-valued by design;
  future support means splitting into two orders at checkout.
