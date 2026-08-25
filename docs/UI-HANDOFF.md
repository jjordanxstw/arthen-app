# UI HANDOFF — for the designer

The site you are refining is real: seeded data, working checkout, live admin.
Run it with `pnpm run setup && pnpm dev` (README). Everything visual resolves
to CSS custom properties, so most of your work is changing token values and
component CSS — not markup.

## Your files

| File | What it is |
| --- | --- |
| `packages/ui/src/tokens.css` | **The design system.** Colours, type scale, spacing, radii, shadows, motion. Both apps consume it. Start here. |
| `packages/ui/src/styles.css` | Shared primitives (buttons, inputs, dialogs, accordion, badges, toasts, skeletons). |
| `apps/storefront/src/app/app.css` | Every storefront page's layout/visual layer. |
| `apps/admin/src/app.css` | The admin's visual layer. |
| Component markup (`.tsx`) | You may adjust structure/classes if a layout needs it — see the guardrails below. |
| `apps/storefront/public/dev-media/**` | Placeholder art. Replace via the **admin media library** (real photography uploads to R2) — these files are only the local fallback. |
| `apps/storefront/src/copy.ts`, `apps/admin/src/copy.ts` | Every string, if tone needs tuning. |

Guardrails when touching markup: keep the semantic elements (`<header>`,
`<main>`, one `<h1>` per page), keep `data-hook`/`data-*` attributes, keep
ARIA wiring, and never hardcode a colour/size — `pnpm lint` fails the build
on any hardcoded visual value outside `tokens.css` (that check is your safety
net, not your enemy).

## Off-limits

`packages/core`, `packages/db`, `packages/contracts`, `apps/api`, and each
app's `src/lib/` (api clients, formatting). Nothing in there is visual.

## Design intent (what the current values encode)

Warm off-white canvas, near-black ink, one restrained accent, sharp 2px
corners, Inter with tight quiet headings (never 700+), tabular numerals on
every price, generous vertical rhythm. Gallery catalogue, not hype drop.
Breakpoints: 640 / 768 / 1024 / 1280. Reduced-motion is respected everywhere;
keep it that way.

## Token reference (fill values only)

| Group | Tokens |
| --- | --- |
| Canvas | `--color-bg` `--color-bg-subtle` `--color-bg-inverse` `--color-surface` `--color-bg-hover` |
| Ink | `--color-ink` `--color-ink-muted` `--color-ink-inverse` |
| Accent + status | `--color-accent` (+`-hover`) `--color-border` `--color-success(-bg)` `--color-danger(-bg)` `--color-warn(-bg)` |
| Type | `--font-sans` `--font-mono` `--text-xs…4xl` `--tracking-tight/wide` `--leading-tight/normal` |
| Space | `--space-1…32` (4px scale) |
| Shape | `--radius-none/sm/md/full` `--border-width` |
| Layout | `--container-max` `--header-height` `--control-height(-sm)` |
| Effects | `--focus-ring` `--shadow-soft/raised` `--backdrop` |
| Motion | `--duration-fast/base` `--ease-out` |

## Storefront pages — route · purpose · states · hooks

Required states everywhere: **loading** (dimension-matched skeletons, never
spinners) · **empty** · **error + retry** · **success** · **sold out** ·
**expired** where applicable.

| Route | Purpose | States to check | `data-*` hooks |
| --- | --- | --- | --- |
| `/` | Home composed of admin-ordered sections (all 9 types seeded) | loading skeleton; each section type; marquee pause-on-hover + reduced-motion | `data-section="hero\|marquee\|product_grid\|editorial\|image_banner\|feature_row\|faq\|reviews\|newsletter"` |
| `/products/varuna-pants` | PDP | size selected; **XXL sold-out strike**; "Only N left" (any size <5 left); pre-order notice + MOQ bar; accordions; gallery swipe (mobile) + zoom; loading | `product-page` `gallery` `buybox` `size-selector` `low-stock` `moq-progress` `preorder-notice` `size-chart` `also-like` `add-to-cart` |
| `/collections` · `/collections/all` · `/collections/drop-01` | Index, virtual all-products, real collection with hero | filters change URL + results; empty (filter to nothing); loading | `collection` `filter-bar` `product-grid` `product-card` |
| `/cart` | Multi-item cart | empty; qty stepper; remove; drawer variant (cart icon) | `cart-page` `cart-summary` `qty-stepper` `cart-empty` |
| `/checkout` | Single-page checkout, 3 fieldsets, sticky summary | blur validation per field; submit error (sold-out names the size); busy | `checkout` `preorder-terms` |
| `/pay/PO-260825-0001` | QR + countdown + slip upload (seeded pending order) | pending (QR+countdown); drag-over; upload progress; **submitted confirmation**; **rejected + reason** (reject a slip in admin); **expired**; already-confirmed | `pay-page` `countdown` `slip-uploader` `proof-submitted` `proof-rejected` `pay-expired` `pay-confirmed` |
| `/order` + `/order/<number>?email=` | Lookup + status timeline (seed has one order per status — see admin list for numbers; email is in the order) | not-found error; every status incl. timeline, production note, tracking, expired/cancelled/refunded badges; pay CTA when unpaid | `order-lookup` `order-status` `status-timeline` `production-note` `tracking` |
| `/pages/about` (+7 policies) | Markdown pages | loading; long-form typography (`.sf-prose`) | `content-page` |
| `/waitlist` | Capture with size interest | success; error; busy | `waitlist` |
| `/search?q=pants` | Full-text search | results; no-results | `search` |
| any bad URL | 404 with a way back | — | `not-found` |
| Global | header (scrolled state), full-screen mobile menu, cart drawer, footer + DBD badge slot | — | `header` `logo` `footer` `dbd-badge` |

## Admin screens (`http://localhost:5173`, owner@arthen.local / arthen-dev-password)

Dashboard (tiles + size meters + MOQ) · Orders (filters, drawer: slip zoom,
approve/reject, transitions, ship, note, history) · Products (drag-reorder,
editor: variant matrix, images, size-chart builder) · Collections · Inventory
(inline edit + adjust + movements) · Homepage builder (drag sections,
per-type forms) · Pages (markdown + live preview) · FAQ · Reviews · Site
settings · Media library · Waitlist (+distribution) · Audit log · Login ·
Ctrl/⌘K palette. Optimised for 1280px; mobile is read-only-acceptable.

## Screenshot checklist for review

Storefront, at 375px and 1280px unless noted:

- [ ] Home — full page (all 9 sections)
- [ ] Home — marquee mid-scroll, and static under reduced-motion
- [ ] Home — loading skeleton (throttle network)
- [ ] PDP — default, size selected, XXL struck, "Only N left", zoom dialog open
- [ ] PDP — mobile gallery swiped to slide 3 (dots)
- [ ] Collection — filters applied (URL visible), and filtered-to-empty
- [ ] Cart page with 2 items + cart drawer open + empty cart
- [ ] Checkout — pristine, per-field blur errors, sticky summary at 1280
- [ ] Pay — QR + countdown; drag-over; upload at ~60%; submitted; rejected; expired
- [ ] Order status — one shot per seeded status (10)
- [ ] Pages/about, waitlist (idle+success), search (results + none), 404
- [ ] Footer incl. DBD badge slot (set a badge in Site settings first)
- [ ] Keyboard pass: tab through header → PDP buy box → checkout (focus rings visible)

Admin, at 1280px: every screen above, plus orders drawer with slip zoom open,
homepage builder mid-drag, product editor (variant matrix + size-chart
builder), media detail with usage list, palette open (Ctrl K), login error
state, and one toast + one confirm dialog.
