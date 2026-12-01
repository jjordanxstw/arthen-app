You are a senior full-stack engineer building the **permanent commerce platform** for a Thai streetwear brand launching internationally-styled but selling primarily to Thai customers.

**Launch scope:** one product (pants, 5 sizes), pre-order, PromptPay bank transfer, English-language site.

**But the architecture and UI must absorb the realistic 3–5 year evolution** — 20–50 SKUs, collections, card payments, stocked inventory, customer accounts — **as additive changes, never a rewrite.**

**Deliver:** 100% of backend, infrastructure, deployment, documentation, **and a complete, clean, working UI**. A designer will refine the visual layer afterwards — your job is to give them a real, coherent, well-structured site to refine, not placeholder boxes.

## 0. Non-negotiable rules

- Read this entire spec, write a plan, then execute. Commit in logical chunks.
- TypeScript strict. No `any`, no `@ts-ignore`, no non-null `!`.
- **Money is always `{ amountMinor: number, currency: string }`** — integer minor units. Never float, never a bare number crossing a layer boundary.
- Timestamps `timestamptz` UTC, rendered `Asia/Bangkok`.
- Zod-validate every input at every boundary. Drizzle parameterized queries only.
- Nothing secret in client bundles.
- **Production only.** No staging.
- **All UI copy in English.** No Thai strings in the storefront. Admin UI in English too.
- All user-facing copy lives in one place per app (`copy.ts`), never inline in components — so it can be swapped or translated later without touching markup.

## 1. Stack

| Layer           | Choice                                                     |
| --------------- | ---------------------------------------------------------- |
| Monorepo        | pnpm workspaces + Turborepo                                |
| Runtime         | Cloudflare Workers                                         |
| Storefront      | Next.js 16 App Router via `@opennextjs/cloudflare`         |
| Admin           | Vite + React 19 + TanStack Router/Query/Table              |
| API             | Hono + `@hono/zod-validator`                               |
| **Domain**      | **`packages/core` — pure TS, zero framework imports**      |
| Shared UI       | `packages/ui` — tokens + primitives used by both frontends |
| DB              | PostgreSQL 17 (Docker local · Neon Singapore prod)         |
| ORM             | Drizzle ORM + drizzle-kit                                  |
| Driver          | `postgres` via Hyperdrive                                  |
| Auth            | Better Auth — email+password, no self-signup               |
| Storage         | Cloudflare R2                                              |
| Cache/RateLimit | Workers KV                                                 |
| Notify          | LINE Messaging API + Resend                                |
| Errors          | Sentry                                                     |
| Tests           | Vitest                                                     |
| Lint            | Biome                                                      |
| CI/CD           | GitHub Actions                                             |

**Pin `next` and `@opennextjs/cloudflare` to exact versions. No `^` on these two.**

## 2. Directory structure

```
.
├── packages/
│   ├── core/                     # 🔑 pure domain — no HTTP, no React, no Drizzle
│   │   └── src/
│   │       ├── money.ts
│   │       ├── quota.ts          # pre-order rules
│   │       ├── inventory.ts      # stocked rules (ready, unused at launch)
│   │       ├── pricing.ts
│   │       ├── order/{state,number}.ts
│   │       ├── payment/{provider,promptpay,registry}.ts
│   │       ├── notify/{channel,templates}.ts
│   │       └── errors.ts
│   ├── db/                       # schema, migrations, repositories, seed
│   ├── contracts/                # Zod schemas shared everywhere
│   └── ui/                       # design tokens + headless primitives
│       └── src/
│           ├── tokens.css        # ← designer works here
│           ├── primitives/       # Button, Input, Select, Dialog, Badge…
│           └── icons/
│
├── apps/
│   ├── api/                      # thin HTTP over core
│   ├── storefront/               # Next.js 16
│   └── admin/                    # Vite SPA
│
├── .github/workflows/deploy.yml
├── docker-compose.yml
├── turbo.json · biome.json · .env.example
├── README · SETUP · DEPLOY · UI-HANDOFF · RUNBOOK · ARCHITECTURE .md
└── scripts/check-secrets.mjs
```

### 🔑 Dependency rule — enforce with a test

```
core       → nothing (TS stdlib + zod only)
db         → core
contracts  → core
ui         → nothing (CSS + React only)
api        → core, db, contracts
storefront → contracts, ui
admin      → contracts, ui
```

Write `boundaries.test.ts` that reads every file in `packages/core/src` and **fails** if it finds an import from hono, react, next, drizzle, postgres, or `@cloudflare/*`.

---

## 3. Schema

### 3.1 catalog

**`products`** — `id` uuid pk · `slug` unique · `name` · `subtitle` · `description` text · `story` text · `material` text · `care_instructions` text · `selling_mode` enum(`preorder|stocked`) · `status` enum(`draft|active|archived`) · `currency` char(3) default `THB` · `price_minor` int · `compare_at_minor` int null · `shipping_minor` int default 5000 · `size_chart` jsonb · `preorder_opens_at` · `preorder_closes_at` · `estimated_ship_date` date null · `min_quantity` int null · `sort_order` int · `is_featured` bool · `seo_title` · `seo_description` · `published_at` · `created_at` · `updated_at`

**`variants`** — `id` · `product_id` fk cascade · `sku` unique · `size` text · `color` text null · `price_minor` int null _(null = inherit)_ · `quota` int null · `claimed` int default 0 · `stock` int default 0 · `reserved` int default 0 · `weight_grams` int default 400 · `is_active` bool · `sort_order` int

- checks: `claimed >= 0` · `stock >= 0` · `reserved >= 0` · `reserved <= stock` · `claimed <= quota`
- unique `(product_id, size, color)`
- 👉 **Both inventory modes present from day one.**

**`product_images`** — `id` · `product_id` fk cascade · `r2_key` · `alt` · `width` · `height` · `blurhash` null · `variant_color` text null _(shows only for that colourway)_ · `sort_order`

**`collections`** — `id` · `slug` unique · `name` · `description` · `hero_r2_key` null · `is_active` · `sort_order` · `seo_title` · `seo_description`

**`collection_products`** — pk `(collection_id, product_id)` · `sort_order`

### 3.2 orders

**`orders`** — `id` · `order_number` unique (`PO-YYMMDD-XXXX`) · `email` · `phone` · `line_id` null · `status` enum(§4) · `selling_mode` · `currency` · `subtotal_minor` · `shipping_minor` · `discount_minor` default 0 · `total_minor` · `shipping_address` jsonb · `customer_height_cm` null · `customer_weight_kg` null · `note` null · `admin_note` null · `expires_at` null · `created_at` · `confirmed_at` null · `shipped_at` null · `cancelled_at` null

- indexes: `status` · `created_at desc` · `email` · `order_number`

**`order_items`** — `id` · `order_id` fk cascade · `variant_id` fk restrict · `sku_snapshot` · `product_name_snapshot` · `size_snapshot` · `color_snapshot` null · `image_r2_key_snapshot` null · `unit_price_minor` · `qty`

- **Snapshots mandatory.** Order history must survive any product edit or deletion.

**`reservations`** — `id` · `order_id` fk cascade · `variant_id` fk · `qty` · `mode` enum(`quota|stock`) · `expires_at` · `released` bool

- partial index on `expires_at` where `released = false`

### 3.3 payments

**`payments`** — `id` · `order_id` fk · `provider` text · `provider_ref` null · `method` · `amount_minor` · `currency` · `status` enum(`pending|submitted|succeeded|failed|expired|refunded`) · `raw` jsonb null · `created_at` · `updated_at`

- unique `(provider, provider_ref)` where provider_ref not null

**`payment_proofs`** — `id` · `payment_id` fk · `r2_key` · `declared_amount_minor` null · `paid_at_declared` null · `status` enum(`pending|approved|rejected`) · `reject_reason` null · `uploaded_at` · `reviewed_at` null · `reviewed_by` null

**`processed_events`** — `event_id` text pk · `provider` · `payload` jsonb · `processed_at`

- 👉 Empty until a webhook provider exists. Route is wired now.

### 3.4 fulfillment

**`shipments`** — `id` · `order_id` fk · `carrier` text · `tracking_number` · `tracking_url` null · `packed_photo_r2_key` null · `status` enum(`pending|in_transit|delivered|failed`) · `shipped_at` null · `delivered_at` null

**`inventory_movements`** — `id` · `variant_id` fk · `delta` int · `mode` enum(`quota|stock`) · `reason` enum(`claim|release|sale|restock|adjust|return|damage|cancel`) · `ref_type` null · `ref_id` null · `actor_id` null · `note` null · `created_at`

- **Every inventory change writes a row. No exceptions.**

### 3.5 🆕 content — admin must control the storefront

**`site_settings`** — single row, `id` int pk check `(id = 1)`

- `announcement_items` jsonb _(array of strings for the marquee bar)_
- `announcement_active` bool
- `brand_name` · `tagline` · `contact_email` · `contact_phone` · `contact_address`
- `social_links` jsonb _(instagram, tiktok, line, facebook)_
- `default_seo_title` · `default_seo_description` · `og_image_r2_key`
- `shipping_note` · `updated_at`

**`home_sections`** — `id` · `type` enum(`hero|marquee|product_grid|editorial|image_banner|feature_row|faq|reviews|newsletter`) · `position` int · `is_active` bool · `content` jsonb · `updated_at`

- 👉 Homepage is fully composable from admin. Each type has a documented jsonb shape — define TypeScript types for each in `packages/contracts`.

**`faq_items`** — `id` · `question` · `answer` text · `position` · `is_active`

**`pages`** — `id` · `slug` unique · `title` · `body` text (markdown) · `is_published` · `seo_title` · `seo_description` · `updated_at`

- 👉 Policies and About live here so admin can edit them without a deploy.

**`reviews`** — `id` · `author_name` · `rating` int 1-5 · `title` · `body` text · `product_id` fk null · `is_featured` bool · `is_published` bool · `reviewed_at` · `created_at`

- 👉 Manually entered by admin at launch. Social proof section needs data.

### 3.6 misc

**`waitlist`** — `id` · `email` unique · `line_id` null · `product_id` fk null · `interested_size` · `height_cm` null · `weight_kg` null · `source` null · `notified_at` null · `created_at`

**`admin_actions`** — `id` · `actor_id` · `actor_email` · `action` · `entity_type` · `entity_id` · `before` jsonb · `after` jsonb · `ip` · `created_at`

**`media`** — `id` · `r2_key` unique · `filename` · `mime` · `size_bytes` · `width` null · `height` null · `alt` null · `uploaded_by` · `created_at`

- 👉 Media library so admin can reuse images across products and content.

Plus Better Auth tables. Extend `user` with `role` enum(`owner|admin`).

---

## 4. Order state machine — `core/order/state.ts`

```
draft → pending_payment → payment_submitted → confirmed → in_production
      → packing → shipped → delivered

pending_payment   → expired | cancelled
payment_submitted → pending_payment   (proof rejected)
confirmed         → refunded | cancelled
in_production     → refunded
```

Export `canTransition(from, to)` and `assertTransition(from, to)`. **Every status change goes through this. No direct status writes anywhere.**

`in_production` applies only when `selling_mode = 'preorder'`. Stocked orders go `confirmed → packing`.

---

## 5. `packages/core` public API

```tsx
// money.ts
export type Money = { amountMinor: number; currency: string }
export const money = (amountMinor: number, currency = 'THB'): Money
export const addMoney = (a: Money, b: Money): Money        // throws on currency mismatch
export const multiplyMoney = (m: Money, qty: number): Money
export const formatMoney = (m: Money, locale?: string): string   // "฿2,690"

// pricing.ts
export function calculateOrderTotal(input: {
  items: { unitPrice: Money; qty: number }[]
  shipping: Money
  discount?: Money
}): { subtotal: Money; shipping: Money; discount: Money; total: Money }

// quota.ts / inventory.ts
export function availableQuota(v: { quota: number; claimed: number }): number
export function availableStock(v: { stock: number; reserved: number }): number
export function canFulfil(mode: 'preorder'|'stocked', v: unknown, qty: number): boolean

// payment/provider.ts
export interface PaymentIntent {
  provider: string; ref: string | null; method: string; amount: Money
  qrPayload?: string; redirectUrl?: string; expiresAt: Date | null
}
export interface PaymentProvider {
  readonly name: string
  createPayment(i: { orderNumber: string; amount: Money }): Promise<PaymentIntent>
  verifyWebhook?(raw: string, headers: Record<string,string>): Promise<{ eventId: string; ref: string; status: string } | null>
  getPayment?(ref: string): Promise<{ status: string; amount: Money }>
}
```

`promptpay.ts` implements `createPayment` only. Omise will implement all three later **without touching order logic**.

---

## 6. API surface

Envelope: `{ error: { code, message, details? } }`
Codes: `VALIDATION_ERROR` `NOT_FOUND` `OUT_OF_STOCK` `RATE_LIMITED` `UNAUTHORIZED` `FORBIDDEN` `ORDER_EXPIRED` `SELLING_CLOSED` `INVALID_TRANSITION` `INTERNAL`

### Public

```
GET  /v1/health
GET  /v1/site                            # settings + nav + announcement
GET  /v1/home                            # composed home_sections, resolved
GET  /v1/catalog/products?collection=&page=
GET  /v1/catalog/products/:slug
GET  /v1/catalog/collections
GET  /v1/catalog/collections/:slug
GET  /v1/catalog/variants/:id/availability
GET  /v1/pages/:slug
GET  /v1/faq
GET  /v1/reviews?featured=
POST /v1/checkout/quote
POST /v1/checkout
POST /v1/checkout/:number/proof/presign
POST /v1/checkout/:number/proof
GET  /v1/orders/lookup?number=&email=
POST /v1/waitlist
POST /v1/webhooks/:provider              # 501 until a provider registers
```

### Admin — session + role guarded

```
POST  /v1/admin/auth/*
GET   /v1/admin/stats
CRUD  /v1/admin/products                 # + reorder, duplicate, publish/unpublish
CRUD  /v1/admin/variants                 # + bulk quota/stock edit
CRUD  /v1/admin/collections
CRUD  /v1/admin/home-sections            # + reorder
CRUD  /v1/admin/pages
CRUD  /v1/admin/faq
CRUD  /v1/admin/reviews
GET   /v1/admin/site  · PATCH /v1/admin/site
GET   /v1/admin/orders?status=&q=&from=&to=&page=
GET   /v1/admin/orders/:id
GET   /v1/admin/orders/:id/proof-url     # short-lived signed GET
POST  /v1/admin/orders/:id/transition
POST  /v1/admin/orders/:id/approve-proof
POST  /v1/admin/orders/:id/reject-proof
POST  /v1/admin/orders/:id/ship
POST  /v1/admin/inventory/adjust
GET   /v1/admin/inventory/movements
CRUD  /v1/admin/media                    # library + presign upload
GET   /v1/admin/waitlist  · GET /v1/admin/waitlist/export.csv
GET   /v1/admin/audit
GET   /v1/admin/export/orders.csv
```

Export `export type AppType = typeof app`.

---

## 7. Checkout flow

1. Zod validate: items[], email, phone, LINE id (optional), shipping address (Thai format: recipient, phone, line1, line2, subdistrict, district, province, postal_code), optional height/weight.
2. Rate limit by IP via KV — 5 req / 10 min.
3. `SELLING_CLOSED` if product inactive or outside pre-order window.
4. **Recompute all pricing server-side via `core/pricing`.**
5. Transaction: `next_order_number()` → reserve per item (`claim_quota` or `reserve_stock` by mode) → on any failure ROLLBACK + `409 OUT_OF_STOCK` naming the SKU → insert `orders`, `order_items` (snapshots incl. image key), `reservations` → write `inventory_movements` → COMMIT.
6. Resolve provider from registry → `createPayment()`.
7. Insert `payments` (pending).
8. Return `{ orderNumber, payment }`.
9. `ctx.waitUntil()` → notify admin via LINE.

---

## 8. Cron (`scheduled()`)

- `/5 * * * *` — release expired reservations, mark orders `expired`, write movements. **Idempotent — running twice never double-releases.**
- `0 19 * * *` (02:00 ICT) — daily summary to admin LINE: claimed per size, % to MOQ, proofs pending review, orders expiring within 6h
- `0 20 * * *` (03:00 ICT) — export all tables to JSON, gzip, PUT to R2 `backups/YYYY-MM-DD.json.gz`; alert on failure

---

## 9. Handwritten SQL

`claim_quota` · `release_quota` · `reserve_stock` · `confirm_reservation` · `release_expired_reservations` · `next_order_number`

All atomic and concurrency-safe. `release_expired_reservations` must be safe to run repeatedly.

---

## 10. PromptPay QR — `core/payment/promptpay.ts`

EMVCo payload built in-house:

- Tag 00 `01` · Tag 01 `12` (dynamic) · Tag 29 AID `A000000677010111` + PromptPay ID (`0066XXXXXXXXX` or 13-digit national ID) · Tag 53 `764` · Tag 54 amount `"2690.00"` · Tag 58 `TH` · Tag 63 CRC-16/CCITT-FALSE over payload including literal `6304`

**Unit test against a known-good payload.** Render client-side with `qrcode`. Always display amount and account name as text below the QR — some banking apps ignore the amount field.

---

# 🎨 11. UI SPECIFICATION

**Reference vibe:** clean, generous whitespace, warm off-white canvas, product photography on light neutral backgrounds, small precise sans-serif navigation, quiet confidence. Editorial rather than loud. Think a well-made gallery catalogue that happens to sell clothes.

**Do not copy any existing site’s layout or assets.** Build an original clean interpretation that matches this feeling.

### 11.1 Design tokens — `packages/ui/src/tokens.css`

Every visual value is a CSS custom property. **No hardcoded colour, spacing, radius, or font-size anywhere else in the codebase.**

```css
:root {
  /* canvas */
  --color-bg: oklch(0.97 0.008 85); /* warm off-white */
  --color-bg-subtle: oklch(0.94 0.01 85); /* product card bg */
  --color-bg-inverse: oklch(0.18 0.005 85);
  --color-surface: oklch(1 0 0);

  /* ink */
  --color-ink: oklch(0.2 0.005 85);
  --color-ink-muted: oklch(0.5 0.005 85);
  --color-ink-inverse: oklch(0.97 0.008 85);

  /* accent — deliberately restrained, one colour only */
  --color-accent: oklch(0.45 0.12 40);
  --color-border: oklch(0.88 0.008 85);
  --color-success: oklch(0.55 0.12 150);
  --color-danger: oklch(0.55 0.18 25);

  /* type */
  --font-sans: "Inter Variable", -apple-system, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
  --text-xs: 0.75rem;
  --text-sm: 0.875rem;
  --text-base: 1rem;
  --text-lg: 1.125rem;
  --text-xl: 1.5rem;
  --text-2xl: 2rem;
  --text-3xl: 3rem;
  --text-4xl: 4.5rem;
  --tracking-tight: -0.02em;
  --tracking-wide: 0.08em;
  --leading-tight: 1.1;
  --leading-normal: 1.6;

  /* space — 4px scale */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-6: 1.5rem;
  --space-8: 2rem;
  --space-12: 3rem;
  --space-16: 4rem;
  --space-24: 6rem;
  --space-32: 8rem;

  /* other */
  --radius-none: 0;
  --radius-sm: 2px;
  --radius-md: 4px;
  --radius-full: 999px;
  --border-width: 1px;
  --container-max: 1440px;
  --duration-fast: 150ms;
  --duration-base: 250ms;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
}
```

**Streetwear leans to sharp corners.** Default `--radius-sm` (2px), never large radii.

### 11.2 Typography

- **Inter Variable**, self-hosted from R2, Latin subset only, `woff2`, `font-display: swap`, preload the weights used above the fold
- Headings: tight tracking, tight leading, weight 500–600 — **never 700+**, keep it quiet
- Nav and small labels: `-text-sm`, weight 500
- Body: `-text-base`, `-leading-normal`, `-color-ink-muted` for secondary text
- Prices: tabular numerals (`font-variant-numeric: tabular-nums`)

### 11.3 Storefront pages

#### `/` — Home

Composed from `home_sections` ordered by `position`. Implement a renderer for every section type:

| Type           | Renders                                                                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `marquee`      | Full-width scrolling announcement bar, pauses on hover, respects `prefers-reduced-motion`                                                                                    |
| `hero`         | Full-bleed image, min-height 80vh, optional heading + CTA button, subtle scrim so text stays legible                                                                         |
| `product_grid` | Responsive grid — 2 cols mobile / 3 tablet / 4 desktop. Each card: image on `--color-bg-subtle`, hover swaps to second image, “Sold out” badge top-right, name + price below |
| `editorial`    | Centred text block, max-width 60ch, generous vertical padding                                                                                                                |
| `image_banner` | Full-bleed image, optional caption                                                                                                                                           |
| `feature_row`  | 3–4 icon + label items in a row (shipping, quality, returns)                                                                                                                 |
| `faq`          | Accordion from `faq_items`, one open at a time, keyboard accessible                                                                                                          |
| `reviews`      | Rating summary + 3–6 review cards, horizontal scroll on mobile                                                                                                               |
| `newsletter`   | Email capture → posts to `/v1/waitlist`                                                                                                                                      |

#### `/products/[slug]` — Product detail

- Left: image gallery — main image + thumbnail strip; mobile becomes swipeable with dot indicators; zoom on click
- Right (sticky on desktop): name · price · short description · **size selector** (disabled + struck-through when unavailable, live remaining count when under 5) · quantity · Add to Cart · pre-order notice with estimated ship date · accordion sections for Description / Materials & Care / Size Guide / Shipping & Returns
- Below: size chart table (from `size_chart` jsonb) + measuring instructions
- Bottom: “You may also like” grid

#### `/collections/[slug]` — Collection

Hero image + description + product grid. **Filter bar built from day one** (availability, size, sort) — reads and writes `searchParams`, works with one product and with fifty.

#### `/cart`

Line items with thumbnail, size, qty stepper, remove. Order summary with subtotal/shipping/total. Empty state with a link back to shop. **Multi-item from day one.**

#### `/checkout`

Single page, three fieldsets: Contact · Shipping address (Thai format) · Optional fit info (height/weight, explain it helps size recommendations). Sticky order summary. Inline validation on blur. Clear pre-order terms with the minimum-quantity refund condition stated plainly.

#### `/pay/[orderNumber]`

Order number, amount, **QR code**, account name, countdown to expiry, step-by-step payment instructions, slip upload with drag-drop + preview + progress. After upload: confirmation state explaining review timing.

#### `/order/[orderNumber]`

Lookup by number + email. Visual status timeline. Items, address, tracking link when shipped. Production progress note during `in_production`.

#### `/pages/[slug]`

Renders markdown from `pages` table. Used for About and all policies.

#### `/waitlist` · `/404` · `/search`

Waitlist capture with size interest. 404 with a way back. Search over products (Postgres full-text).

### 11.4 Global chrome

- **Header:** logo left, nav centre (Shop / Collections / About / Order Tracking), search + cart right. Sticky with subtle background on scroll. Mobile: hamburger → full-screen overlay menu.
- **Cart drawer:** slides from right, focus-trapped, closes on Escape and backdrop click.
- **Footer:** brand blurb, three link columns, social icons, newsletter, contact info, `© {year}` — **and a DBD Registered badge slot** (image + link, from site settings).

### 11.5 Required states

Every data-driven surface implements **all** of: `loading` (skeleton matching final dimensions, never a spinner) · `empty` · `error` (with retry) · `success` · `sold out` · `expired`.

### 11.6 Quality bar

- Mobile-first. Breakpoints 640 / 768 / 1024 / 1280.
- All images: explicit `width`/`height`, `aspect-ratio` box, `loading="lazy"` below the fold, responsive `srcset` via Cloudflare Image Transformations, `format=auto`.
- **Never use Next.js built-in image optimization** — configure a custom loader pointing at Cloudflare.
- Semantic HTML: `<header> <nav> <main> <section> <footer>`, one `<h1>` per page.
- Keyboard navigable throughout. Visible focus rings. ARIA on accordions, dialogs, and the cart drawer.
- Respect `prefers-reduced-motion`.
- Targets: **LCP < 1.5s · CLS < 0.05 · INP < 200ms** on throttled mobile.
- Use Next.js View Transitions for page navigation. No animation library.

---

# 🛠️ 12. ADMIN SPECIFICATION

The owner must be able to run the entire storefront from here **without a deploy**.

### 12.1 Screens

| Screen               | Capability                                                                                                                                                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**        | Today’s orders · claimed per size with progress to MOQ · proofs awaiting review · revenue this drop · recent activity                                                                                                                     |
| **Orders**           | TanStack Table: filter by status, date range, free-text search. Row → detail drawer. Bulk export CSV.                                                                                                                                     |
| **Order detail**     | Full order, items with images, address, **slip viewer with zoom**, approve/reject with reason, status transition buttons (only legal transitions enabled), add tracking, internal note, full history timeline                             |
| **Products**         | List with drag-reorder · create/edit/duplicate/archive · all fields · SEO fields · variant matrix editor (size × color grid with quota/stock inline) · image manager with drag-reorder and alt text · size chart builder · publish toggle |
| **Collections**      | CRUD · assign products with drag-reorder · hero image · SEO                                                                                                                                                                               |
| **Inventory**        | All variants in one table · inline quota/stock edit · adjust with reason · movement history                                                                                                                                               |
| **🆕 Homepage**      | **Drag-reorder home sections · add/remove/toggle · edit each section’s content with a form matched to its type · live preview link**                                                                                                      |
| **🆕 Pages**         | Markdown editor with preview for About + all policies · publish toggle                                                                                                                                                                    |
| **🆕 FAQ**           | CRUD + reorder                                                                                                                                                                                                                            |
| **🆕 Reviews**       | CRUD · feature toggle · publish toggle                                                                                                                                                                                                    |
| **🆕 Site settings** | Announcement items · brand info · contact · social links · default SEO · OG image                                                                                                                                                         |
| **🆕 Media library** | Grid of uploaded images · upload (presigned direct to R2) · search · alt text edit · copy key · shows where each image is used                                                                                                            |
| **Waitlist**         | Table · size distribution chart · export CSV                                                                                                                                                                                              |
| **Audit log**        | Who did what, when, before/after diff                                                                                                                                                                                                     |

### 12.2 Admin UX rules

- Every destructive action confirms first
- Every save shows a toast; every error is actionable
- Optimistic updates via TanStack Query with rollback on failure
- Tables: sticky header, keyboard navigation, remembers filters in URL
- `⌘K` command palette → jump to any order, product, or screen
- Works well at 1280px. Mobile: read-only is acceptable; editing need not be optimised
- **Same design tokens as storefront** — import from `packages/ui`

---

## 13. Production config

`apps/api/wrangler.toml` — custom domain `api.REPLACE_DOMAIN.com` · Hyperdrive · KV · R2 · three cron triggers · `nodejs_compat` · observability on · `workers_dev = false`

`apps/storefront` — OpenNext build, custom domain, `nodejs_compatapps/admin` — static assets, custom domain `admin.REPLACE_DOMAIN.com`

Every `REPLACE_*` documented in `SETUP.md` with the exact dashboard path.

Ports local: api `8787` · storefront `3000` · admin `5173`

Root scripts: `dev` `build` `typecheck` `lint` `test` `db:up` `db:generate` `db:migrate` `db:migrate:prod` `db:seed` `db:studio` `setup` `check:secrets` `deploy`

`check:secrets` greps built bundles for `sk_` `skey_` `SECRET` `PRIVATE` and the literal PromptPay ID. Exits non-zero on any hit.

`.github/workflows/deploy.yml` — on push to main: install → lint → typecheck → test → migrate prod → deploy api → storefront → admin → health check → fail loudly.

---

## 14. Environment variables

`.env.example` committed, **every line commented with where the value comes from.**

```bash
# ── Database ─────────────────────────────────
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/brand_dev"
# prod: Neon Console → Project → Connection string → Pooled
DATABASE_URL_PROD=""

# ── Auth ─────────────────────────────────────
BETTER_AUTH_SECRET=""        # openssl rand -base64 32
BETTER_AUTH_URL="http://localhost:8787"
ADMIN_EMAIL=""               # yours, used by seed
ADMIN_INITIAL_PASSWORD=""    # change after first login

# ── PromptPay ────────────────────────────────
PROMPTPAY_ID=""              # mobile, format 0066XXXXXXXXX
PROMPTPAY_ACCOUNT_NAME=""    # shown under the QR

# ── Cloudflare ───────────────────────────────
# Dashboard → R2 → Manage API Tokens → Create
R2_ACCOUNT_ID="" ; R2_ACCESS_KEY_ID="" ; R2_SECRET_ACCESS_KEY=""
R2_BUCKET="brand-assets"
CDN_BASE_URL=""              # https://cdn.yourdomain.com

# ── LINE ─────────────────────────────────────
# developers.line.biz → your channel → Messaging API tab
LINE_CHANNEL_ACCESS_TOKEN="" ; LINE_CHANNEL_SECRET=""
LINE_ADMIN_USER_ID=""        # see SETUP.md §7 for how to find this

# ── Resend ───────────────────────────────────
RESEND_API_KEY="" ; RESEND_FROM="orders@yourdomain.com"

# ── Sentry ───────────────────────────────────
SENTRY_DSN=""

# ── App ──────────────────────────────────────
NEXT_PUBLIC_API_URL="http://localhost:8787"
STOREFRONT_URL="http://localhost:3000"
ADMIN_URL="http://localhost:5173"
RESERVATION_TTL_HOURS="24"
```

Parse with Zod at startup. **Fail loudly naming the missing variable.**

---

## 15. Seed — must produce a site that looks finished

- 1 owner from env
- **Site settings** with real announcement strings, contact info, social links
- **Home sections**, active and ordered: marquee → hero → product_grid → feature_row → editorial → image_banner → faq → reviews → newsletter
- **1 collection** `drop-01`
- **1 product** — `preorder`, active, 269000 minor THB, min_quantity 40, full size chart, real English copy for description / story / materials / care
- **5 variants** — S/10, M/22, L/24, XL/17, XXL/7 quota; stock 0
- **6 product images** — placeholder images with correct aspect ratios and alt text
- **10 orders** spanning every status so admin tables render every state
- **30 waitlist** rows with varied sizes
- **8 FAQ items** in English
- **6 reviews**, 4 featured
- **7 pages** — about + pre-order, shipping, returns, refund, cancellation, privacy, terms — with real English placeholder copy, **not lorem ipsum**

> ⚠️ **After `pnpm db:seed`, the storefront must look like a real shop, not a wireframe.** This is what the designer will refine.
>

---

## 16. Required documents

**`ARCHITECTURE.md`** — dependency rule diagram · why `packages/core` exists · how to add a payment provider · how to add a product · how to switch a product preorder→stocked · how to add a new home section type · what is deliberately not built and why

**`SETUP.md`** — click-by-click, zero prior knowledge: local dev · Cloudflare Workers Paid · R2 bucket + token · KV namespace · Neon Singapore + pooled string · Hyperdrive · LINE OA + Messaging API **including exactly how to find your own userId** · Resend + the 3 DNS records · Sentry · domain + DNS · wrangler secrets · first deploy. End with a checklist table: env var → source → checkbox.

**`DEPLOY.md`** — pre-deploy checklist · deploy order · safe production migration (create a Neon branch, test there first) · verification · rollback · `wrangler tail` · rotating a secret

**`UI-HANDOFF.md`** — for the designer. Which files are theirs (`packages/ui/src/tokens.css`, component markup, per-app `app.css`) and which are off-limits (`packages/core`, `packages/db`, `apps/api`, any `lib/api.ts`). Every page: route, purpose, all states, available `data-*` hooks. Full token reference so they only fill values. **Screenshot checklist of every screen and state to review.**

**`RUNBOOK.md`** — for 2am: site down · paid but shows unpaid · QR not scannable · inventory discrepancy · restore from backup (exact commands) · close pre-order early · issue a refund · both admins locked out

---

## 17. Tests

**Most live in `packages/core` and need no database.**

- `money.test.ts` — no float drift; currency mismatch throws
- `pricing.test.ts` — percent rounding in minor units
- `state.test.ts` — every valid transition allowed, every invalid rejected
- `promptpay.test.ts` — CRC-16 against known-good payload; amount formatting
- `boundaries.test.ts` — **core imports nothing from any framework**
- `quota.test.ts` (db) — **50 concurrent claims on quota 10 → exactly 10 succeed**
- `stock.test.ts` (db) — 200 concurrent reserves on stock 10 → exactly 10
- `expire.test.ts` (db) — releases exact amount; running twice never double-releases
- `checkout.test.ts` (api) — out of stock returns 409 and reserves nothing
- `auth.test.ts` (api) — admin routes reject unauthenticated and wrong role
- `home.test.ts` (api) — every section type renders without a section-specific crash

---

## 18. Definition of Done

**Functional**

- [ ] `pnpm setup` clean from empty clone
- [ ] `pnpm dev` starts all three
- [ ] `curl localhost:8787/v1/health` → `{"ok":true,"db":"connected"}`
- [ ] Full path: home → product → size → cart → checkout → QR renders and scans → upload slip → admin approves → status page confirmed → admin ships → tracking visible
- [ ] Sold-out size disabled in UI **and** rejected server-side
- [ ] Unpaid order expires and returns quota
- [ ] Rejected proof can be re-uploaded
- [ ] Invalid transition returns `INVALID_TRANSITION`
- [ ] **Admin can add a second product and it appears on the storefront with no code change**
- [ ] **Admin can reorder home sections and the homepage changes**
- [ ] **Admin can edit a policy page and it updates live**
- [ ] Switching the seeded product to `stocked` works with no migration
- [ ] CSV exports open correctly in Excel

**UI**

- [ ] Every page implements every required state
- [ ] Fully responsive 375px → 1920px
- [ ] Keyboard navigable end to end, visible focus rings
- [ ] Lighthouse mobile ≥ 90 on Performance, Accessibility, Best Practices, SEO
- [ ] **Deleting every `app.css` leaves both apps functional, just unstyled**
- [ ] Zero hardcoded colour/spacing/font outside `tokens.css`

**Architecture**

- [ ] `packages/core` has zero framework imports (test-enforced)
- [ ] Every status change goes through `assertTransition`
- [ ] Every inventory change writes an `inventory_movements` row
- [ ] Adding a second `PaymentProvider` requires no order-logic change

**Production**

- [ ] All `REPLACE_*` documented in `SETUP.md`
- [ ] `.gitignore` covers `.env` `.dev.vars` `.wrangler` `*.gz` `.open-next`
- [ ] Security headers on every response (CSP, HSTS, nosniff, referrer-policy)
- [ ] Rate limiting on checkout and admin login
- [ ] Sentry in all three apps
- [ ] `pnpm typecheck` `lint` `test` `check:secrets` `build` all pass
- [ ] **Storefront Worker bundle under 10 MiB** — report the actual size

---

## 19. Explicitly NOT built

Do not build, and record why in `ARCHITECTURE.md`: event sourcing · CQRS · microservices · message queue · Redis · GraphQL · external search service · roles beyond owner/admin · i18n framework · staging environment · 2FA · card payments · automated slip OCR · customer accounts · discount codes · subscriptions · multi-warehouse · multi-currency.

**Several of these already have their table or interface in place so they become additive later. That is deliberate. Do not build the features.**

---

## 20. Output

Print:

1. File tree
2. Exact commands to run locally
3. **Numbered list of every account the owner must create, in order**
4. Any deviation from this spec and why
5. Confirmation the dependency rule holds, plus actual Worker bundle sizes
6. Screenshot checklist: every screen and state for the designer to review
