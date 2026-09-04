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
| Type | `--font-sans` `--font-mono` `--font-display` (the loud voice — storefront remaps it to W95FA; everywhere else it falls back to sans) `--text-2xs…5xl` (`5xl` is for archive rows and the 404 only) `--tracking-tightest/tight/normal/wide/widest` `--leading-none/tight/normal` |
| Space | `--space-1…64` (4px scale) |
| Shape | `--radius-none/sm/md/full` (sm/md are 0 by design) `--border-width` |
| Layout | `--container-max` `--header-height` `--titlebar-height` (the slab's caption bar, counted into `--slab-rows`) `--control-height(-sm)` |
| Effects | `--focus-ring` `--shadow-soft/raised` `--backdrop` `--image-contrast` `--image-brightness` `--grain-opacity` (the site-wide static film grain) |
| Light theme | one `[data-theme="light"]` block at the bottom of tokens.css — white canvas, near-black ink, `color-scheme: light`. Admin opts in via `<html data-theme="light">`; the storefront never sets the attribute and stays black. Only colour-ish values are redefined; scale/type/spacing are shared |
| Gate bloom | `--bloom-bg` (pure black — the garden is drawn on nothing else) `--bloom-dot` (fallback ink) `--bloom-glow` (a dot at the top of its twinkle) · **the bouquet**, grouped by the role each plays in a bloom: `--bloom-ink-gold/amber/flame` (ember — the hot centre) `--bloom-ink-blush/rose/magenta/violet/periwinkle/cerulean/peach` (petal — a flower's body) `--bloom-ink-cream/ivory/white` (pale — the tips) `--bloom-ink-leaf/fern/moss` (leaf — stems, never recoloured) `--bloom-ink-teal/crimson/orchid` (spark — loud flecks). Roles are wired in `gate/bloom/config.ts` `palette` |
| Motion | `--duration-fast/base/slow` `--ease-out` |

Fonts are self-hosted (`public/fonts/` in each app), latin subsets,
preloaded. The two apps do not share faces:

- **Storefront** — one voice: **W95FA** (`@fontsource/win95fa`, latin,
  single weight 400 — Alina Sava's recreation of the aliased Windows 95 UI
  face, SIL OFL 1.1, licence text shipped at `public/fonts/OFL.txt`). It
  has no variable axes, so never fake-bold it and never lean on
  `font-weight` for hierarchy. Every role variable
  (`--font-display/-sans/-mono/-script`) resolves to it — headings, nav,
  micro-labels, buttons, paragraphs, forms, prices, codes and oversized
  numerals — so hierarchy comes from size, tracking and ink, never from a
  change of typeface. The root sets `font-synthesis-weight: none`; the
  three places that deliberately opt back in are marked in `app.css` (the
  current room, the cover's menu rows, the subscribe field).
- **Admin** — Inter Variable + JetBrains Mono Variable, unchanged, from
  its own `public/fonts/`. The shared tokens still name those two, so
  anything that does not override them lands on Inter.

## The museum (chrome + arrival)

The storefront presents itself as an institution, not a shop, and it is
bound like a book: the chrome is the binding and only the page between it
turns. These pieces carry that, and they are the first thing to protect in
any redesign:

- **The caption bar** (`chrome/Header.tsx`, `.sf-titlebar`) is the top row
  INSIDE the cart slab: a white plate hard against the frame on three sides,
  the site's handle set at its left and two window controls — minimise and
  close — at its right, so the slab reads as one application window. It is the
  storefront's W95FA register said out loud. The controls are real buttons with
  no handler yet; arming them is a handler and an `aria-*`, not a restyle.
- **The masthead** (`chrome/Header.tsx`) is the caption bar over one row of
  controls, at every width: the rooms read from the front of that row, and the
  cart's word, its count and total, and the currency close it. What gives as
  the window narrows, in order — the room row leaves for the menu panel under
  1024 (it is only ever on the rule at a width that fits every room WHOLE; a
  room sliced mid-word reads as a fault, not as an invitation to swipe), the
  cart's total goes under 640 and its count stands alone as `(5)`, and last
  the mark's own slab yields, scaling the brush so a 320-wide phone still
  holds the row. The cart's group itself never shrinks.
  Rooms are the owner's Settings → Navigation entries followed by the rooms
  the building always has, deduped and capped by `headerRooms()` so the row
  can never wrap. The open room is marked with `aria-current="page"` from
  `currentRoom()`. Anything sticky measures off `--chrome-height` (caption
  bar plus masthead plus room rule) — never off `--header-height` alone, which
  is the slab row's own height and nothing more.
- **The bound volume** (`chrome/Leaf.tsx` + the block at the end of
  `app.css`) is the reading frame: at ≥1024px the document stops scrolling
  and the leaf (`.sf-main[data-bound]`) scrolls inside a fixed spread, so
  the masthead, the room rule and the colophon never move. Two details hold
  it together — `scrollbar-gutter: stable`, without which a short room is a
  scrollbar wider than a long one and the frame jumps on every turn, and
  the gradient on `.sf-footer::before`, the fold that tells a visitor the
  page continues under the binding. The block lives at the end of the file
  on purpose: it is a layer of overrides and must cascade last.
- **The turn** is a view transition, not a library. `.sf-main` is named
  `sf-leaf`, which lifts it out of the root snapshot so the binding holds
  perfectly still while the arriving page lays itself down from the spine
  (`sf-leaf-lay`). Reduced motion falls back to the plain cross-fade.
- **The cover** (`/`) opts out of all of it: `isCover()` in `lib/rooms.ts`
  is the single place that rule is written. The gate owns the first
  viewport edge to edge, so on that route the masthead is `position: fixed`
  rather than sticky — a sticky header reserves its row even while
  invisible, and that band would crop the garden. It materialises over the
  flowers once `data-scrolled` lands and vanishes again at the top.
- **The wall label** (`chrome/WallLabel.tsx`) is how a page arrives: title,
  a sentence, then the facts on one mono rule. Galleries and the atelier's
  pages use it, and any new destination should.

The room row, the open-room marker and the cover rule all come from
`lib/rooms.ts` — three pure functions with tests in `test/rooms.test.ts`.
Four components ask it the same questions, so it is written once.

## The archive layer (redesign systems)

The storefront's concept is a **digital herbarium**: catalog pages are
record surfaces (mono record numbers, oversized pixel names, imagery
resolving out of dither), money pages are the archive's paperwork
(terminal/receipt voice, minimal motion). Colour still lives only in the
bloom engine.

**Scrolling stays native.** Smooth-scroll (Lenis) was built and then
removed on the owner's call — interpolated scrolling made the site harder
to use, not more considered. Do not reintroduce it, and do not add a
scroll-choreography library (GSAP went with it): scroll-linked motion here
is limited to the IntersectionObserver reveal.

One library remains — client-only, loaded after idle via dynamic import,
and it may never appear in any route's initial chunk or the Cloudflare
worker bundle:

- **@paper-design/shaders-react** — GPU image dithering. Hard rules: at
  most **one live shader per page** (`acquireShaderSlot()` in
  `fx/DitheredImage.tsx`), always behind the WebGL probe (the library
  *throws* without WebGL) and a `ShaderBoundary`, and only over a real
  `next/image` so LCP/CLS never depend on it.

**Hover is a plate, not a fade.** Anything that behaves like a menu row —
the header nav, every dropdown option — lights up the same way: a solid
`--color-highlight-bg` block with `--color-highlight-ink` type, on or off,
no wipe and no transition. The tokens are defined against the ink pair, so
it is white-on-black here and inverts for free under the admin's light
theme. Keyboard focus gets the identical treatment. The rule exists
because the states it replaced were invisible: a hover that only nudges
opacity, or that swaps a background for the one already underneath it
(`--color-bg-hover` *is* the dropdown popup's background), reads to a
visitor as a dead zone. The wordmark is the exception — it takes no plate
at all, and it no longer animates: the text scramble has been retired
everywhere (wordmark, hero heading, product and archive names, search
placeholder, 404 title) — text now just reads as text. `useScramble`
stays in `fx/` unused, for whoever wants it back.

Every effect passes the shared guard chain in `fx/motion-guards.ts` —
reduced motion, saveData, idle-armed — exactly as the gate does. The
reusable pieces: `useScramble` (retired, see above),
`RevealObserver` (arms `[data-section]`, `[data-reveal]`, and staggered
`[data-reveal-stagger]` anywhere), `StippleVignette` (one flower from the
gate engine, `grow` or `wilt` — the 404's wilting record), `DitheredImage`
(reveal/hover treatments), `GrainOverlay` (static grain, off the money
pages), `GrowthGlyph` (the order timeline's pixel plant, `currentColor`
only), and the `Listbox` primitive in `@arthen/ui` (hand-rolled APG
select-only combobox — the storefront's dropdowns; admin keeps native
selects).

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

The garden is the one place in the system that departs from "emphasis
through contrast, never colour" (see Design intent, above). Tone is still
carried by dot **size** — that is the halftone and it has not changed —
but colour rides over it as a second, independent channel, dealt **per
dot**: one bloom is a mosaic of many inks the way a pixel-art flower is,
not a flat plate. Where a dot sits in its flower picks *odds* rather than a
band — hot `ember` golds at the centre, the flower's own `petal` body
through the middle, `pale` at the burning-out tips, plus rare loud `spark`
flecks anywhere — and it is the overlap between those odds that reads as
pixels instead of as a gradient. Each flower is dealt one dominant petal
ink plus a couple of accents (`mix.bodyBias` keeps the dominant dominant,
or the three average into grey and the flower stops having a colour at
all), independently of species, so a repeated species is never a repeated
palette. Stems and leaves are held out of the deal entirely and only ever
dither between greens.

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

The gate takes **exactly one pointer input**: a click on bare ground plants a
flower, which blooms dot by dot, holds, and wilts away (`bloom/planter.ts` —
at most three alive, spam-clicks debounced, clicks on the panel or links pass
through untouched; under reduced motion the flower appears complete instead
of animating). The canvas itself stays `pointer-events: none` — clicks bubble
up from the section and are hit-tested in the island — and nothing reacts to
hover. The twinkle is otherwise the only thing moving once the garden is full.

The garden lives **only in the gate** — an experiment that grew sprigs of it
through the other dark sections was tried and rolled back; the rest of the
page stays bare black on purpose. The footer's social links, in the same
spirit of colour, are the platforms' own marks (`chrome/social-icons.tsx`).

The panel is **held clear** of ink, row by row: the garden reads each row's
box from the DOM and fades its dots out inside it, corners rounded by the
feather. Row by row rather than one box around the lot, because the widest
row is the newsletter field while the tallest is a column of five short
links — one box around both hollows out the whole middle of a phone, while
rows let flowers grow up the sides of the nav. Add a row and the clearing
grows with it; nothing here is tuned to a viewport fraction.

**A garden is always nine or ten flowers**, on a 27-inch monitor and on a
phone alike. The count is fixed and the *size* is what gives way: the plots
are chosen farthest-first out of a pool two-and-a-half times their number, and
the closest pair that comes out of that sets one size ceiling for all of them.
One ceiling rather than clipping each flower to its neighbours in turn — that
is what used to leave a runt standing beside a full-grown flower, and a runt
of an airy species reads as a smudge, not as a small flower. Flowers are also
planted *off* the panel (`keepClear`), not merely faded out under it, so ten
flowers means ten you can see rather than eight and two scatters of debris.

**Responsive:** the breakpoint comes from the gate's own box, folding height
in, so a phone held sideways is treated as the short viewport it is rather
than as a tablet, and an iPad held sideways is still a tablet. Ten flowers
sharing the screen is most of what holds their size — a third of the shorter
side on a roomy screen — with `bloomCap` as the second ceiling underneath it:
usually slack, it is what stops a phone (little room to spread ten flowers
apart in) from growing them past what `keepClear` can then stand them off the
panel by. The pitch follows from the count: a flower reads as a drawing at
somewhere near fifty dots across, so the pitch is a flower's width divided by
fifty, and it goes *finer* the smaller the screen even though a small
screen's flowers are smaller too. The dot budget stays where it was — more
flowers, each of them cheaper. The clearing is quoted for a roomy screen and
scaled down below it. Mobile browsers fire `resize` as the address bar slides
away, so a rebuild only happens when the box has actually changed —
otherwise every scroll would restart the drawing.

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
| `lattice` (3 / 2.5 / 2.2 px) | The halftone pitch per breakpoint — distance between dot centres. Lower is finer and heavier, higher is coarser, more graphic and much cheaper. Read it against `bloomCount`: it is a flower's width divided by the ~50 dots one needs to read as a drawing. The breakpoint comes from the gate's own box (height folded in), not the window. Admin "density" maps low→mobile, high→desktop. |
| `dotRadius` (0.5) | Dot radius at full ink, as a fraction of the pitch. 0.5 = dots touch in the darkest areas. |
| `inkGamma` (0.6) | The ink → radius curve. Below 1 fattens mid-tones (contrasty); above 1 thins them (delicate). |
| `inkFloor` (0.06) / `dotFloorPx` (0.4) | When a cell is too faint to print, and the smallest speck that still prints. |
| `superSample` (3) | Ink samples per cell, per axis. Raise for smoother tone, lower to build faster. |
| `plotSize` (250/180/115) | How wide the *candidate* plots are cut. Not the count dial any more — the flowers are chosen out of this pool, so it only sets the texture of the placement: coarse and regimented, or fine and free. |
| `plotPool` (2.6) | Candidate plots per flower. 1 is the bare grid; above it, the freedom to walk away from the panel and from each other. |
| `keepClear` (0.42 → 0) | How far a flower's centre must stand off a panel row before it is planted, as a fraction of `bloomCap`, tried in turn until enough plots survive. The last entry is the surrender: a screen whose panel leaves nowhere to stand takes the crowding over an empty garden. |
| `bloomCap` (0.42/0.38/0.34) | Hard ceiling on a flower, as a fraction of the viewport's shorter side. The second ceiling under the spacing pass below — usually slack, it is what actually binds on a phone, where there is too little room to spread ten flowers wide apart. |
| `bloomScale` (0.45…1) / `plotJitter` (0.2) / `tilt` (0.3) | How much smaller the shyest flower may be than the largest that fits — wide on purpose, so a garden reads as big and small flowers together rather than one size repeated — how far a flower wanders off its plot centre, and the tilt spread. Nothing grows perfectly upright. |
| `bloomCount` (9…10) | **How many flowers a cycle plants** — a fixed count, re-rolled each cycle, not a cap. Raise it and every flower shrinks to make room. |
| `packing.reach` (√½) / `spread` (0.52) | Spacing, and the main size dial now that the count is fixed. The closest pair in the garden sets one size ceiling for all of them. `reach` is the radius the check is made on and must be the box's half-*diagonal*: a flower's longest side is fitted to its size, so its corners stand 1.41x further out than a circle of size/2 accounts for — measuring on that circle is what let flowers clip corners. `spread` is the breathing room on top, as a multiple of that radius; below 1 it does not cause overlap, because the guaranteed-clear distance it is a fraction of is shared between both flowers in a pair, not owned by either. Lower it for a fuller garden, raise it for more air — either way the flowers stay clear of each other. |
| `palette` (5 roles) | The bouquet a dot's ink is dealt from, grouped by role — see `--bloom-ink-*` in tokens.css and the token-reference table above. Add or remove a name in any role to retint; nothing else needs to change. |
| `mix.bodyInks` (3) / `bodyBias` (0.62) | How many petal inks a flower is dealt, and how strongly the first of them dominates. Lower the bias for chaotic confetti flowers, raise it toward 1 for near-monochrome ones. Equal odds across three inks average into grey — that is what the bias exists to prevent. |
| `mix.emberTo` (0.4) / `paleFrom` (0.56) / `body` (1.05) | Where the hot centre fades out, where the pale tips fade in, and the standing weight of the body against both. They deliberately overlap: clean zones read as a gradient, overlapping odds read as pixels. |
| `mix.spark` (0.05) / `leafDither` (0.3) | Odds any dot comes out a loud `spark` instead, and odds a stem dot takes a different green. `spark: 0` turns the confetti off. |
| `order` (`scatter`) | Which flower draws next: `scatter` (farthest from everything drawn so far — the artful one), `ground` (bottom up), `diagonal`, `spiral`, `random`. |
| `clearing.padPx` (10) / `featherPx` (46) | The bare margin held around each measured panel row, and how far the ink takes to come back — which is also the corner radius of the hollow. Both 0 lets flowers grow over the text. |
| `clearing.fullAtPx` (720) / `minScale` (0.45) | Above this shorter side the margins are quoted in full; below it they shrink toward `minScale`. On a phone the panel already takes most of the screen. |
| `reveal.dotsPerSecond` (5200) | Drawing speed. Lower is slow and meditative, higher hurried. Tuned against the *current* flower size — bigger flowers and a finer mobile lattice both mean more dots per garden than an older rate was set for. |
| `reveal.bloomGapMs` (90) / `popMs` (260) / `startDelayMs` (150) | The beat between flowers, how long one dot takes to press itself down, and the pause before anything starts. |
| `reveal.headGlow` (60) | How many dots at the drawing edge burn bright. |
| `cycle.loop` (true) / `holdMs` (6000) / `pauseMs` (800) | Whether the garden loops at all, how long the full field holds before it starts to go, and how long the screen stays empty before it is drawn again. |
| `cycle.eraseDotsPerSecond` (6800) / `eraseGapMs` (60) | How fast it comes apart, and the beat between flowers. Undoing should feel quicker than doing; 0 reuses the drawing rate. |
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
| `/` | Home composed of admin-ordered sections | loading skeleton; each section type; gate (flowers drawing themselves in one at a time in scattered order, dots twinkling, the field erasing itself and redrawing, a click on bare ground planting one, black fallback, landscape phone above the fold); scroll reveal | `data-section="gate\|hero\|product_grid\|editorial\|image_banner\|feature_row\|faq\|reviews\|newsletter"` |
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
| Global | header (hidden at top on gate pages; solid on scroll), full-screen mobile menu, cart drawer, footer + DBD badge slot | — | `header` `logo` `footer` `dbd-badge` |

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
