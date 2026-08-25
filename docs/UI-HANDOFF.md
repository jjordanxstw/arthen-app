# UI HANDOFF — for the designer

The site you are refining is real: seeded data, working checkout, live admin.
Run it with `pnpm run setup && pnpm dev` (README). Everything visual resolves
to CSS custom properties, so most of your work is changing token values and
component CSS — not markup.

The system is **dark / technical / stark** — an archive, not a shop window.
True-black canvas, off-white ink, white as the only accent, radius 0
everywhere (except circular badges), a 15px base size, lowercase micro-labels
with very wide tracking, and every number (prices, sizes, dates, counts,
order numbers) in JetBrains Mono with tabular numerals.

## Your files

| File | What it is |
| --- | --- |
| `packages/ui/src/tokens.css` | **The design system.** Colours, type scale, spacing, radii, shadows, motion, image treatment, cloth thread colour. Both apps consume it. Start here. |
| `packages/ui/src/styles.css` | Shared primitives (buttons, inputs, dialogs, accordion, badges, toasts, skeletons). |
| `apps/storefront/src/app/app.css` | Every storefront page's layout/visual layer, incl. the gate, lookbook, and micro-interaction CSS. |
| `apps/admin/src/app.css` | The admin's visual layer. |
| `apps/storefront/src/components/gate/cloth/config.ts` | **The cloth's dial panel** — every physics constant (see the table below). |
| Component markup (`.tsx`) | You may adjust structure/classes if a layout needs it — see the guardrails below. |
| `apps/storefront/public/dev-media/**` | Placeholder art. Replace via the **admin media library** (real photography uploads to R2) — these files are only the local fallback. The placeholders are light-background; real photography shot for a dark canvas will land much better. |
| `apps/storefront/src/copy.ts`, `apps/admin/src/copy.ts` | Every string, if tone needs tuning. |

Guardrails when touching markup: keep the semantic elements (`<header>`,
`<main>`, one `<h1>` per page), keep `data-hook`/`data-*` attributes, keep
ARIA wiring, and never hardcode a colour/size — `pnpm lint` fails the build
on any hardcoded visual value outside `tokens.css` (that check is your safety
net, not your enemy).

## Off-limits

`packages/core`, `packages/db`, `packages/contracts`, `apps/api`, and each
app's `src/lib/` (api clients, formatting). Nothing in there is visual.
(The one sanctioned historical exception: the `gate` section type was added
through contracts/db by the documented recipe in ARCHITECTURE.md.)

## Design intent (what the current values encode)

True black canvas (`oklch(0.08 0 0)`), never dark grey. Emphasis comes from
contrast, never colour — `--color-accent` IS white; danger/success are
reserved for alerting. Borders barely visible by design. Base font size
smaller than conventional (15px) — that alone makes the interface read as
systematic. Headings weight 500, never above 600, tightest tracking, no
leading. Lowercase everywhere labels live; never `text-transform` on long
copy. Breakpoints: 640 / 768 / 1024 / 1280. Reduced-motion is respected
everywhere — every effect (cloth included) degrades to static; keep it that
way.

## Token reference (fill values only)

| Group | Tokens |
| --- | --- |
| Canvas | `--color-bg` `--color-bg-subtle` `--color-bg-elevated` `--color-bg-inverse` `--color-surface` `--color-bg-hover` |
| Ink | `--color-ink` `--color-ink-muted` `--color-ink-faint` `--color-ink-inverse` |
| Borders | `--color-border` `--color-border-strong` (also the cloth thread colour) |
| Accent + status | `--color-accent` (+`-hover`) `--color-success(-bg)` `--color-danger(-bg)` `--color-warn(-bg)` `--color-plate` (always-light plate: QR + payment slips — keep it light) |
| Type | `--font-sans` `--font-mono` `--text-2xs…4xl` `--tracking-tightest/tight/normal/wide/widest` `--leading-none/tight/normal` |
| Space | `--space-1…64` (4px scale) |
| Shape | `--radius-none/sm/md/full` (sm/md are 0 by design) `--border-width` |
| Layout | `--container-max` `--header-height` `--control-height(-sm)` |
| Effects | `--focus-ring` `--shadow-soft/raised` `--backdrop` `--image-contrast` `--image-brightness` |
| Gate cloth | `--cloth-warp` `--cloth-warp-float` `--cloth-weft` (web threads — all one grey-white by default; set them apart for a two-tone denim twill) `--cloth-thread` `--cloth-thread-shadow` (embroidery floss) |
| Motion | `--duration-fast/base/slow` `--ease-out` |

Fonts are self-hosted (`public/fonts/` in each app): Inter Variable +
JetBrains Mono Variable, latin subsets, preloaded. Both apps ship both.

## The gate + cloth

The homepage can open with a full-viewport **gate**: logo, minimal nav,
optional subscribe, socials, and (optionally) an interactive cloth — a sheet
of embroidered denim you can drag and tear, rendered on Canvas 2D with zero
dependencies. Owner controls: Admin → Homepage → "Gate (intro panel)"
(active toggle, effect cloth/none, density, nav items, subscribe).

The sheet is woven rather than drawn as a grid: ecru weft laid down first,
indigo warp floating over it, one warp segment in four sunk into the cloth so
the twill diagonal reads across the sheet. The embroidery on top is **bound to
the weave** — each stitch is pinned to a grid cell, not to the screen, so it
stretches and skews with the fabric and disappears where the cloth is torn
through. Swapping the artwork is a one-line change (`motif.paths` below).
Default motif: the "arthen" wordmark in single-stroke cursive.

Two things run on their own, no interaction needed:

- **Self-stitching** — on arrival a needle sews the motif in stitch by stitch
  (writing order, crossbar last), feed thread trailing off the top of the
  sheet. By default it holds ~9s, unravels last-stitch-first like a pulled
  thread, rests bare, and sews again (`stitchIn.loop: false` sews once and
  keeps it).
- **Breeze** — a drifting force field with occasional gusts keeps the sheet
  swaying, so it never freezes. While the breeze is on, the render loop stays
  alive whenever the gate is on screen (it still stops off-screen and in
  hidden tabs); set `wind.strength`/`wind.gust` to 0 to restore the old
  settle-and-sleep behaviour.

Behaviour already wired in: the shop link is visible without scrolling; the
site header hides until first scroll while a gate is present; the cloth is
rebuilt fresh on every page load; reduced-motion / saveData / weak
mobile hardware get the static SVG thread grid; the physics loop stops when
hidden, off-screen, or settled, and wakes on pointer; a reset control
appears once >40% of threads are torn. If bounce climbs, see RUNBOOK
"Homepage gate hurting conversion".

### Cloth tuning (`gate/cloth/config.ts`)

| Constant | What it changes |
| --- | --- |
| `gravity` (0.35) | Weight of the fabric. Higher = heavy canvas, lower = floating silk. |
| `damping` (0.99) | How long swings last. Lower = syrupy, higher = lively. |
| `iterations` (4 desktop / 2 mobile) | Stiffness. Higher = taut denim, lower = stretchy jersey. |
| `tearThreshold` (2.8) | Durability, as a multiple of thread rest length. Lower tears playfully, higher feels serious. |
| `dragRadius` (40) / `dragForce` (1.0) | How much cloth follows the pointer, and how hard. |
| `grids` (48×32 / 32×22 / 24×16) | Thread density per breakpoint; admin "density" maps low→mobile, high→desktop. |
| `softPinWeight` (0.25) | How firmly the bottom corners hold tension. |
| `dprCap` (1.5) | Rendering sharpness ceiling (battery guard). |
| `motif.paths` | **The embroidery.** A tiny SVG subset (M/L/Q/C/Z, absolute) drawn in a 0–100 box. Paste any single-stroke path from real artwork here to swap the motif — no other change needed. |
| `motif.center` / `motif.scale` | Where it sits on the sheet (0–1) and how wide, as a fraction of sheet width. Aspect is corrected automatically, so the artwork stays square on any viewport. |
| `motif.stitchSpacing` | Gap between stitches along the path, px. Lower packs them denser and solider; higher reads as a running stitch. |
| `motif.stitchLength` | Half-width of each satin bar, px — the weight of the embroidered stroke. |
| `motif.jitter` | Hand-made irregularity. 0 is machine embroidery; 1 is very loose hand stitching. |
| `stitchIn.durationMs` (4200) | How long the needle takes to sew the whole motif. |
| `stitchIn.loop` / `holdMs` / `unravelMs` / `pauseMs` | The sew → hold → unravel → rest cycle. `loop: false` = sew once, stay forever. |
| `wind.strength` (0.012) | Constant sway. 0 turns the breeze off (and lets the cloth settle + sleep again). |
| `wind.gust` (0.05) | Strength of the occasional stronger pushes. |
| `settleEpsilon` / `settleMs` | When the sheet counts as still, and how long before the loop sleeps. |
| `fpsFloor` / `fpsWindowMs` | Mobile watchdog: below this FPS in the first window → static fallback. |
| `resetAtTornRatio` (0.4) | Torn share that surfaces the reset control. |

Current defaults land close to **heavy cotton** — what the brand sells.

## Storefront pages — route · purpose · states · hooks

Required states everywhere: **loading** (dimension-matched skeletons, never
spinners) · **empty** · **error + retry** · **success** · **sold out** ·
**expired** where applicable.

| Route | Purpose | States to check | `data-*` hooks |
| --- | --- | --- | --- |
| `/` | Home composed of admin-ordered sections (10 types) | loading skeleton; each section type; gate (cloth drag/tear with the embroidery deforming + static fallback, fresh every load); marquee pins under the header once scrolled past, constant speed, pause-on-hover + reduced-motion; scroll reveal | `data-section="gate\|hero\|marquee\|product_grid\|editorial\|image_banner\|feature_row\|faq\|reviews\|newsletter"` |
| `/products/varuna-pants` | PDP — 60/40 split ≥1024 (scrolling image stack + sticky buybox), full-bleed gallery on mobile | size selected (white fill); **XXL diagonal strike**; "Only N left" (mono, <5); pre-order notice + MOQ bar; plus-icon accordions; loading | `product-page` `gallery` `buybox` `size-selector` `low-stock` `moq-progress` `preorder-notice` `size-chart` `also-like` `add-to-cart` |
| `/lookbook` (+`?collection=slug`) | Chrome-free vertical image sequence from the first active collection | frames + mono caption chips; empty (no products); loading | `lookbook` `lookbook-empty` |
| `/collections` · `/collections/all` · `/collections/drop-01` | Index, virtual all-products, real collection with hero | filters change URL + results; empty (filter to nothing); loading | `collection` `filter-bar` `product-grid` `product-card` |
| `/cart` | Multi-item cart | empty; qty stepper; remove; drawer variant (cart icon) | `cart-page` `cart-summary` `qty-stepper` `cart-empty` |
| `/checkout` | Single-page checkout, 3 fieldsets, sticky summary | blur validation per field; submit error (sold-out names the size); busy | `checkout` `preorder-terms` |
| `/pay/PO-…` | QR + countdown + slip upload | pending (QR **on the light plate** + countdown); drag-over; upload progress; submitted; rejected + reason; expired; already-confirmed | `pay-page` `countdown` `slip-uploader` `proof-submitted` `proof-rejected` `pay-expired` `pay-confirmed` |
| `/order` + `/order/<number>?email=` | Lookup + status timeline | not-found error; every status incl. timeline, production note, tracking, expired/cancelled/refunded badges; pay CTA when unpaid | `order-lookup` `order-status` `status-timeline` `production-note` `tracking` |
| `/pages/about` (+7 policies) | Markdown pages | loading; long-form typography (`.sf-prose`) | `content-page` |
| `/waitlist` | Capture with size interest | success; error; busy | `waitlist` |
| `/search?q=pants` | Full-text search | results; no-results | `search` |
| any bad URL | 404 with a way back (renders inside the chrome via the catch-all) | — | `not-found` |
| Global | header (hidden at top on gate pages; solid on scroll), announcement marquee (pins under the header once scrolled past), full-screen mobile menu, cart drawer, footer + DBD badge slot | — | `header` `logo` `footer` `dbd-badge` |

## Admin screens (`http://localhost:5173`, owner@arthen.local / arthen-dev-password)

Same tokens, tuned for long sessions: canvas one step off black, panels one
step above, zebra tables with sticky elevated headers, every numeric column
mono, slips on the light plate. Dashboard · Orders (drawer: slip zoom,
approve/reject, transitions, ship) · Products · Collections · Inventory ·
Homepage builder (incl. the gate form) · Pages · FAQ · Reviews · Site
settings · Media · Waitlist · Audit log · Login · Ctrl/⌘K palette.
Optimised for 1280px; mobile is read-only-acceptable.

## Performance notes (measured on this machine, dev-seeded data)

Baseline (before the redesign, production build, local): home 78–79 perf
with CLS 0.52–0.58; PDP 75 with CLS 2.15–2.8 (pre-existing — placeholder
SVG dimensions); checkout 98–100 (SEO 63 is its deliberate noindex). Worker
7861 KiB raw / 1622 KiB gzip (limit 10 MiB). After-numbers live in the
stage-9 report; the cloth arrives as its own deferred chunk and never
participates in LCP.

## Screenshot checklist for review

Storefront, at 375px and 1280px unless noted:

- [ ] Home — gate first paint (panel + static grid with dashed motif), needle mid-sew with feed thread, wordmark complete, breeze swaying the sheet, embroidery mid-drag, torn through the motif + reset control
- [ ] Home — full page below the gate (all section types), reveal mid-scroll
- [ ] Home — marquee pinned under the header after scrolling out of the gate, and static under reduced-motion
- [ ] Home — loading skeleton (throttle network)
- [ ] PDP — default, size selected, XXL struck, "Only N left", desktop scrolling stack with the buy box staying pinned
- [ ] Lookbook — frames + caption chips, back button, empty state
- [ ] Collection — filters applied (URL visible), filtered-to-empty
- [ ] Cart page with 2 items + cart drawer open + empty cart
- [ ] Checkout — pristine, per-field blur errors, sticky summary at 1280
- [ ] Pay — QR on the light plate + countdown; drag-over; upload at ~60%; submitted; rejected; expired
- [ ] Order status — one shot per seeded status (10)
- [ ] Pages/about, waitlist (idle+success), search (results + none), 404 (inside chrome)
- [ ] Footer incl. DBD badge slot
- [ ] Keyboard pass: tab through header → PDP buy box → checkout (focus rings visible — white ring on black gap)

Admin, at 1280px: every screen, plus orders drawer with slip zoom open (light
plate), homepage builder with the gate form open, product editor, media
detail, palette open (Ctrl K), login error state, and one toast + one confirm
dialog.
