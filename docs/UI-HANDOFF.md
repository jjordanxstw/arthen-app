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
| `packages/ui/src/tokens.css` | **The design system.** Colours, type scale, spacing, radii, shadows, motion, image treatment, gate dot colours. Both apps consume it. Start here. |
| `packages/ui/src/styles.css` | Shared primitives (buttons, inputs, dialogs, accordion, badges, toasts, skeletons). |
| `apps/storefront/src/app/app.css` | Every storefront page's layout/visual layer, incl. the gate, lookbook, and micro-interaction CSS. |
| `apps/admin/src/app.css` | The admin's visual layer. |
| `apps/storefront/src/components/gate/bloom/config.ts` | **The gate garden's dial panel** — every constant of the halftone flower field (see the table below). |
| `apps/storefront/src/components/gate/bloom/species.ts` | **The flowers themselves** — three procedural species. Change a petal count or a tone here and the field follows. |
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
everywhere — every effect (the gate garden included) degrades to static;
keep it that way.

## Token reference (fill values only)

| Group | Tokens |
| --- | --- |
| Canvas | `--color-bg` `--color-bg-subtle` `--color-bg-elevated` `--color-bg-inverse` `--color-surface` `--color-bg-hover` |
| Ink | `--color-ink` `--color-ink-muted` `--color-ink-faint` `--color-ink-inverse` |
| Borders | `--color-border` `--color-border-strong` |
| Accent + status | `--color-accent` (+`-hover`) `--color-success(-bg)` `--color-danger(-bg)` `--color-warn(-bg)` `--color-plate` (always-light plate: QR + payment slips — keep it light) |
| Type | `--font-sans` `--font-mono` `--text-2xs…4xl` `--tracking-tightest/tight/normal/wide/widest` `--leading-none/tight/normal` |
| Space | `--space-1…64` (4px scale) |
| Shape | `--radius-none/sm/md/full` (sm/md are 0 by design) `--border-width` |
| Layout | `--container-max` `--header-height` `--control-height(-sm)` |
| Effects | `--focus-ring` `--shadow-soft/raised` `--backdrop` `--image-contrast` `--image-brightness` |
| Gate bloom | `--bloom-bg` (pure black — the garden is drawn on nothing else) `--bloom-dot` (one flat ink; the art is drawn in dot **size**, never in colour) `--bloom-glow` (a dot at the top of its twinkle) |
| Motion | `--duration-fast/base/slow` `--ease-out` |

Fonts are self-hosted (`public/fonts/` in each app): Inter Variable +
JetBrains Mono Variable, latin subsets, preloaded. Both apps ship both.

## The gate + dot garden

The homepage can open with a full-viewport **gate**: logo, minimal nav,
optional subscribe, socials, and (optionally) a **halftone flower field** —
white dots on pure black that draw themselves in, rendered on Canvas 2D with
zero dependencies. Owner controls: Admin → Homepage → "Gate (intro panel)"
(active toggle, effect bloom/none, density, nav items, subscribe).

Nothing is drawn as a picture. Each flower is grown procedurally from a
seeded RNG, rasterised once off-screen, and read back through a **halftone
screen**: the ink under each lattice cell becomes one dot's *radius*. The
dots never move off the lattice, which is what gives the field its printed
look however dense the flowers get. Three species — a round-petalled cosmos
sprig, a wide flare with trailing stamens, and a spiky chrysanthemum crown —
are dealt from a shuffled bag, so a small screen still shows all three and a
large one repeats them evenly.

Three things run on their own, no interaction needed:

- **Self-drawing** — the garden lays itself down dot by dot, one flower
  finished before the next begins. Which flower comes next is *farthest
  first*: whichever plot sits furthest from everything already drawn. A grid
  order reads as rows and even a plain shuffle lands neighbours back to back;
  this fills the page in jumps and never does either.
  Inside a flower the order is structural: stem, then leaves, then the core,
  then petals unfurling outward one at a time. The newest dots burn bright,
  the way the needle used to lead the old stitching.
- **Twinkle** — the sky. Every twinkling dot is dealt its own moment inside
  the cycle and its own flare length, so no two ever fire together and the
  field scintillates instead of pulsing. A dot swells, throws a four-point
  star at its peak, falls back to its printed self, and waits out the rest of
  the cycle. Roughly one dot in twenty is lit at any moment.
- **The cycle** — draw, hold, erase, pause, draw again, forever. Erasing is
  the drawing run backwards: the last dot of the last flower goes first, and
  a flower is emptied before the one planted before it starts. Both working
  edges burn — the ink going down and the ink lifting. Each time round deals
  a **fresh garden**; the rebuild lands during the pause, on an empty screen,
  where it cannot be seen. `cycle.loop: false` fills once and stays.

The gate takes **no pointer input at all** — the canvas is
`pointer-events: none` and nothing reacts to hover. The twinkle is the only
thing moving once the garden is full.

The panel is **held clear** of ink, row by row: the garden reads each row's
box from the DOM and fades its dots out inside it, corners rounded by the
feather. Row by row rather than one box around the lot, because the widest
row is the newsletter field while the tallest is a column of five short
links — one box around both hollows out the whole middle of a phone, while
rows let flowers grow up the sides of the nav. Add a row and the clearing
grows with it; nothing here is tuned to a viewport fraction.

**Responsive:** the breakpoint comes from the gate's own box, folding height
in, so a phone held sideways is treated as the short viewport it is rather
than as a tablet. The clearing is quoted for a roomy screen and scaled down
below it. Mobile browsers fire `resize` as the address bar slides away, so a
rebuild only happens when the box has actually changed — otherwise every
scroll would restart the drawing.

Behaviour already wired in: the shop link is visible without scrolling; the
site header hides until first scroll while a gate is present; the garden is
replanted fresh on every page load; saveData visitors get bare black,
reduced-motion visitors get the finished garden drawn in a single frame with
no twinkle, and weak mobile hardware freezes to that same still after a 2s
FPS audit; the loop stops when hidden or off-screen and the reveal clock
pauses with it, so a tab switch never eats the drawing. If bounce climbs, see
RUNBOOK "Homepage gate hurting conversion".

### Garden tuning (`gate/bloom/config.ts`)

| Constant | What it changes |
| --- | --- |
| `lattice` (5 / 6 / 7 px) | The halftone pitch per breakpoint — distance between dot centres. The single biggest dial: lower is finer and heavier, higher is coarser, more graphic and much cheaper. The breakpoint comes from the gate's own box (height folded in), not the window. Admin "density" maps low→mobile, high→desktop. |
| `dotRadius` (0.5) | Dot radius at full ink, as a fraction of the pitch. 0.5 = dots touch in the darkest areas. |
| `inkGamma` (0.6) | The ink → radius curve. Below 1 fattens mid-tones (contrasty); above 1 thins them (delicate). |
| `inkFloor` (0.06) / `dotFloorPx` (0.4) | When a cell is too faint to print, and the smallest speck that still prints. |
| `superSample` (3) | Ink samples per cell, per axis. Raise for smoother tone, lower to build faster. |
| `plotSize` (300/270/225) | The viewport is cut into plots roughly this wide; one flower grows in each. **This is the flower count dial** — larger plots, fewer and bigger flowers. |
| `bloomScale` / `plotJitter` / `tilt` | Size range within a plot, how far a flower wanders off its plot centre, and the tilt spread. Nothing grows perfectly upright. |
| `bloomCount` (3…28) | Hard caps, so a phone and an ultrawide both behave. |
| `order` (`scatter`) | Which flower draws next: `scatter` (farthest from everything drawn so far — the artful one), `ground` (bottom up), `diagonal`, `spiral`, `random`. |
| `clearing.padPx` (10) / `featherPx` (46) | The bare margin held around each measured panel row, and how far the ink takes to come back — which is also the corner radius of the hollow. Both 0 lets flowers grow over the text. |
| `clearing.fullAtPx` (720) / `minScale` (0.45) | Above this shorter side the margins are quoted in full; below it they shrink toward `minScale`. On a phone the panel already takes most of the screen. |
| `reveal.dotsPerSecond` (2600) | Drawing speed. Lower is slow and meditative, higher hurried. |
| `reveal.bloomGapMs` / `popMs` / `startDelayMs` | The beat between flowers, how long one dot takes to press itself down, and the pause before anything starts. |
| `reveal.headGlow` (60) | How many dots at the drawing edge burn bright. |
| `cycle.loop` (true) / `holdMs` (6000) / `pauseMs` (800) | Whether the garden loops at all, how long the full field holds before it starts to go, and how long the screen stays empty before it is drawn again. |
| `cycle.eraseDotsPerSecond` (3400) / `eraseGapMs` (120) | How fast it comes apart, and the beat between flowers. Undoing should feel quicker than doing; 0 reuses the drawing rate. |
| `cycle.replant` (true) | A fresh garden each time round instead of redrawing the same one. |
| `twinkle.share` (0.6) | Fraction of dots that ever twinkle. 0 turns the sky off. |
| `twinkle.cycleMs` (13000) / `flashMs` (900) / `jitter` (0.55) | How long before a dot's turn comes round, how long one flare lasts, and the per-dot spread on that length — the spread is what stops any two matching. |
| `twinkle.swell` / `flare` / `starAt` | Peak size of the dot, size of the star sprite, and how far into a flare the star appears. |
| `twinkle.slots` (96) | Time buckets used to find the lit dots each frame. Only raise it if the field gets much denser. |
| `fpsFloor` / `fpsWindowMs` | Mobile watchdog: below this FPS in the first window → freeze to a still. |
| `dprCap` (2) | Rendering sharpness ceiling (battery guard). The dots are small, so 2 is worth it here. |

### The flowers (`gate/bloom/species.ts`)

A species is a function of a seeded RNG returning closed polygons in art
units, each carrying the tone it is inked with. Two rules matter if you edit
them: **array order is growth order** (push a stem before its leaves, a core
before its petals), and inside a part dots are laid outward from its
`anchor`. Petal rings take a `rib` — each petal is drawn twice, a dim
full-width rim then a bright inner stripe — which is the only reason a ring
of petals halftones into petals rather than one flat disc.

## Storefront pages — route · purpose · states · hooks

Required states everywhere: **loading** (dimension-matched skeletons, never
spinners) · **empty** · **error + retry** · **success** · **sold out** ·
**expired** where applicable.

| Route | Purpose | States to check | `data-*` hooks |
| --- | --- | --- | --- |
| `/` | Home composed of admin-ordered sections (10 types) | loading skeleton; each section type; gate (flowers drawing themselves in one at a time in scattered order, dots twinkling, the field erasing itself and redrawing, black fallback, landscape phone above the fold); marquee pins under the header once scrolled past, constant speed, pause-on-hover + reduced-motion; scroll reveal | `data-section="gate\|hero\|marquee\|product_grid\|editorial\|image_banner\|feature_row\|faq\|reviews\|newsletter"` |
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
stage-9 report; the gate garden arrives as its own deferred chunk and never
participates in LCP.

## Screenshot checklist for review

Storefront, at 375px and 1280px unless noted:

- [ ] Home — gate first paint (bare black + panel), a flower mid-draw with the head burning, the full field with the sky twinkling, mid-erase, and the empty screen between cycles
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
