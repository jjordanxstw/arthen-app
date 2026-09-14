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
| `apps/admin/src/styles/{base,ui,app}.css` | The admin's visual layer: document defaults, the component kit's styles, and the shell/screen layouts. The admin also has its own geometry block (`[data-app="admin"]`) at the foot of `tokens.css` — radii, control heights, sidebar/topbar sizes. |
| `apps/admin/src/components/ui/` | The admin component kit: every control is a thin styled wrapper over a Radix UI primitive (dialogs, menus, selects, switches, tabs, tooltips, toasts) or TanStack Table. Screens import only from this barrel. |
| `apps/storefront/src/components/gate/effects/index.ts` | **Which backdrop the gate opens on.** Four are registered — `temple` (the default), `atelier`, `studio` and `bar`; `DEFAULT_GATE_EFFECT` is the one line that swaps them. |
| `apps/storefront/src/components/gate/pixel/backdrops/` | **The four rooms.** `temple.ts`/`temple-room.ts`, `atelier.ts`/`atelier-room.ts`, `studio.ts`/`studio-room.ts` and `bar.ts`/`bar-room.ts` — a camera, a light rig and a clock in one file, the geometry in the other. |
| `apps/storefront/src/components/gate/pixel/palette.ts` | **The gate's palette** — the 88 named tones every pixel is shaded onto, in ramps (oak, panelling, glass, felt, arcade inks, night blues, linen, plaster, stone, walnut, moonlight), plus the mono variant's three token tones; `DEFAULT_PALETTE_MODE` picks. |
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
everywhere — every effect (the gate's bar included) degrades to static;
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
| Gate | `--bloom-bg` (pure black — the scene is rendered on nothing else) `--bloom-dot` (the ink the mono variant dithers in) `--bloom-glow` (its highlights). The colour variant's ramps are data in `gate/pixel/palette.ts`, not tokens |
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
  invisible, and that band would crop the backdrop. It materialises over the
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

## The gate and its four backdrops

The homepage opens on a full-viewport **gate**: logo, minimal nav, optional
subscribe, socials, and behind them a **backdrop** rendered in pixels. Owner
controls: Admin → Homepage → "Gate (intro panel)" (active toggle, effect
bloom/none, density, nav items, subscribe). "None" keeps the panel and drops
the scene.

There are **four backdrops**, and the admin does not choose between them —
its control is on/off. Which room the gate opens on is one line of code:

```ts
// components/gate/effects/index.ts
export const DEFAULT_GATE_EFFECT = "temple"   // or "atelier", "studio", "bar"
```

Outside production `/?scene=temple`, `/?scene=atelier`, `/?scene=studio` or
`/?scene=bar` overrides it for one page load, so all four can be reviewed
without a deploy.
Nothing about the choice is persisted and the `bloom` value in
`packages/contracts` is untouched — it still means "the gate has a backdrop",
as it always did.

Only the chosen room is downloaded. Each is its own deferred chunk, arriving
after idle: the bar is 23.9 KB raw / 9.9 KB gzipped, the studio 26.9 KB / 11.2 KB,
the atelier and the temple about the studio's size.

### What the rooms are made of

Nothing is loaded as a picture and nothing is drawn flat. Both rooms are **real
geometry in metres**, rendered in perspective by a **software rasteriser**
written for this (`gate/pixel/gfx/`): triangles, a z-buffer, a near-plane clip,
perspective-correct texture coordinates, and flat shading.

The shading is the trick that makes it pixel art rather than a small 3D render.
A material is not a colour, it is a **ramp** of palette tones, and the light
picks a step along it; between two steps the choice is made by a 4×4 ordered
dither. So a curved surface breaks into the banded, stippled gradients pixel
art actually uses, and the frame that comes out of the rasteriser is already on
the palette. A film grain is added and the whole thing is snapped again, then
stamped onto the gate canvas in exact integer blocks (~480 columns on a
desktop, ~156 on a phone — about three device pixels to a pixel,
`gate/pixel/presets.ts`). **No WebGL**, which leaves the page's one shader slot
to the dithered photographs.

Light falls off with the square of the distance, per light. That is the whole
reason either picture works: what the lamp is over is the brightest thing in
the frame, the floor a few steps down, the far wall nearly the gate's own
black. Emissive materials — a screen, a bulb, an ember, a lit window — are the
only things the falloff cannot reach.

Everything that moves is a pure function of the second within a **28-second
loop**, with every period dividing 28 (`gate/pixel/loop.ts`). Nothing
accumulates and nothing is random, so the seam is invisible, a paused tab
resumes without a jump, and `?t=` renders the same frame every time. The
camera is four to five keys joined by a periodic cubic spline: a few
centimetres of drift over the whole loop, never a tour. What the drift is for
is parallax — near things turn a degree or two against far things and the eye
believes the depth. Composition per layout is a **lens shift**
(`gate/pixel/framing.ts` decides how far), never a tilt, so verticals stay
vertical; a narrow portrait frame additionally takes a step back
(`forLayout`), because at this lens a phone would otherwise see one object.

Each room declares **the ramps it paints with** (`Backdrop.tones`), and the
snap lookup is built from those alone. All draw on one shared swatch table, so
they look like the same hour of the same night, but a bar pixel can never land
on a bedroom blue that happens to sit a shade nearer.

### The temple (the default)

A ruined Greek temple by moonlight, in the manner of the dark-romantic
pictures the owner collects: one subject, one moon, fog and silhouettes. The
cella wall has come down to a few courses, and in the middle of it a marble
**doorway** still stands — panelled jambs, a lintel cut with a meander,
dentils under the cornice, the stump of a pediment with a worn medallion —
opening onto nothing, and a raven on the end of the cornice. **The menu is the dark inside it.** Two fluted Doric
columns flank the door and run off the top of the frame; a third is broken
at the shoulder with its drum lying beside it; two more stand far back in the
fog. On the steps to the right a **fallen angel kneels under a robe**, head
bowed toward the door, one wing raised and spread, the other broken and
trailing down the steps with its feathers shed on the stone. A skull and a
bone by the threshold, fallen blocks, its broken halo on the steps, a
statue's head gone blank in the rubble, its sword driven into the floor, ivy
up the near column, and the moon over the fallen wall with clouds crossing
it. Marble, moon-grey and black — and **one hue: blood**. It came out of the
gate and walked: bare footprints lead from the dark over the threshold and
across the floor to where it kneels, wet and whole at the door and smeared
by the end; a pool under the torn wing, a streak down the robe from the
shoulder, a rivulet over the edge of the floor and drips down the top step.
The oxblood ramp (`x*` in the palette) is the only colour the room paints.

The camera is solved from the panel exactly as the atelier's is (the shared
solve is `pixel/anchor.ts`), but the door faces the viewer square-on and the
eye looks level at it, so the eye stands at the height of the door's middle
— a person on the ground below the steps. The door's width is fixed; its
height follows the menu; the moon is placed **on a ray from the eye** through
a point over the wall, so it sits in the same place in the picture whatever
the gate's shape. A phone sees the doorway edge to edge and nothing beside
it (a smaller margin, `DOOR_PAD_PORTRAIT`, is what lets the jambs show).

The angel is deliberately **hooded and draped**: a kneeling figure under a
robe whose anatomy never has to be right, bowed so the face is hidden. The
wings are the hero — each is a fan of stone feathers off an arm that runs
from the shoulder to the wrist, hanging near the body and reaching up at the
tip, layered coverts over primaries, every feather a quad the material cuts
a rounded vane out of.

**What moves**: the raised wing, whose feathers give to the draught more
toward the tips (`wing()` takes a sway, so the angel is rebuilt every frame),
fog along the floor (camera-facing quads that drift right, thin toward their
edges, and fade in and out at the ends of their run, so the wrap never
shows), feathers coming down out of the dark and turning as they fall, three
clouds crossing the moon — and **the moonlight dims while one is across**
(`moonlightAt`), so the whole ruin breathes with the sky — the raven turning
its head, grass in the joints leaning, stars that fade and return one at a
time, ivy stirring in a draught every 7 s, a few motes rising through the
dark in the door — and once a loop each: three bats beating across the moon
(`t=16.5`), a star falling far to the right (`t=22.9`), and **two red eyes**
that open in the dark of the gate between the mark and the menu, blink, and
close (`t=16.6`; `MOMENTS` in `temple.ts` times all three). The dark itself is
capped under the second step of its ramp, and a test samples it.

### The atelier

A clothier's fitting room at night, by candlelight, in the manner of the old
adventure games whose title screens put the menu *inside* something on the
desk. Here the something is a **cheval mirror**: the menu — mark, rows,
subscribe field, socials — sits in its glass, and the room draws the frame,
the crest and the stand round it. Beside it a tall iron candle stand; a dress
form in bone muslin with a length of cloth over its shoulder; a tall arched
window with rain on it and a curtain drawn half across; the cutting table with
its candle, shears, spools, a pincushion, a tape, chalk and a bolt of muslin; a
rail with a coat and a shirt; a portrait gone to a silhouette; beams overhead
and a worn rug underfoot. The palette is stone, near-black walnut and bone,
and **amber is the only hue** — it appears where a flame touches something,
carried by the ramps (candlelit muslin walks up to a cream, not a white).

**The camera never moves, and it is not the clock's.** The room is built in
metres round a mirror whose foot and width are fixed; on every build the
surface measures the panel's rows and the room answers with the one camera
that lands the glass exactly on them (`Backdrop.anchor` in
`pixel/backdrop.ts`, the solve in `backdrops/atelier.ts`). The eye stands off
the glass along its normal at whatever distance makes the glass the panel's
width plus a margin, aims at its centre, and an off-axis lens shift moves that
point to the panel's centre — so the glass is a rectangle, verticals stay
vertical, and the mirror's *height* follows the menu's shape. A taller menu
gets a taller mirror on the same stand; a phone gets a wider lens
(`FOV_PORTRAIT`) so the room behind the glass opens out. A subscribe field
turning into its thank-you refits the mirror: the surface watches the panel's
rows, not only the section's size. A test projects the four corners of the
glass and checks they land on the padded panel to a tenth of a pixel.

Because the room draws the frame, the panel's own box stands down: the
section carries `data-gate-room="atelier"` from the server (so nothing flips
when the canvas arms) and `app.css` drops the box's rule and scrim for it.
With the effect set to "None", or under saveData, the box keeps its own edge.

**What moves**: the two flames (three incommensurate-looking flickers that
are really 29, 47 and 71 cycles a loop, so they close at the seam), a moth on
a fifteen-key spline round the table candle, out to the window and back by
the candle stand, rain on the window, a curtain and the muslin stirring in a
draught every 7 s, a glint crossing the glass every 14 s, the table candle's
flame reflected small in the glass, and **lightning** — a double flash at
9.4 s and a single at 22.2 s that fills the sky, forks down the pane, lights
the rain and throws a wide flat light through the room for a quarter of a
second. The glass itself is near-black with a soft fall-off toward the frame,
capped so white text stays legible over it; a test samples it.

### The bar

A bar an hour before closing: a table under a low lamp with two empty bottles,
an ashtray with a cigarette still going in it, a glass and a packet; behind
them a chequered floor, panelled walls, an arcade machine playing to nobody and
a pool table with the balls still on it. One lamp, hung over the table.

**What moves**: the smoke off the cigarette (camera-facing quads, see-through
by stipple rather than blending), the ember, which flares twice a loop when the
cigarette is drawn on, the arcade's screen at six frames a second, and the film
grain at four. The camera sits at the near edge of the table.

### The studio

The corner of a bedroom that is also somebody's painting corner, at night. A
bed running away to the left under a wall of album covers; a window with rain
on the glass and a city too far off to read; a record crate with a deck turning
on it; an easel under a hung lamp with a study half worked-up on the canvas; a
desk with a palette, a jar of brushes, tubes and a jar of water; plants, a rug,
a dust sheet, and canvases stood face-in against the wall.

**A brush paints it, with nobody holding it.** It floats, strokes the canvas
three times, drifts down and right to the desk, dips itself in the palette and
comes back — one closed circuit per loop, driven by the same spline the camera
uses (`BRUSH_KEYS` in `studio-room.ts`, fifteen keys of x, y, z and how hard
the tip is pressed). The press drives both its lean and the wet mark left under
it. The painting itself never accumulates: a picture that built up over the
loop would have to reset at the seam, and the reset would be the only thing
anyone saw.

**Two lights.** A warm lamp hangs over the easel, short-range, and swings a
couple of degrees over 14 s — the light itself moves with it, so the whole
corner's shading breathes. The window is the other: cold, wide and weak, enough
to lift the bed and the far wall off the ground colour and no more. Hue comes
from the ramps rather than the lights, because a ramp-shaded renderer cannot
tint a warm surface cool — so the things near the window are painted in blues
and the things under the lamp in browns, which is how a pixel artist would pick
the palette anyway.

**What else moves**: rain running down the glass and beading on it, the record
turning once every 1.75 s, a degree or two of sway in the leaves every 7 s, and
the grain at four frames a second.

**The left of the frame is pushed into shadow** (`Backdrop.edgeShade`, 0.72 for
the studio and 0 for the bar). It is a pass over the colour buffer before the
palette snap: each column is multiplied by a factor rising from about a quarter
at the left edge to one by 42 % across, resolved by the same ordered dither as
everything else so it falls off as a stipple rather than a band. It runs
**only beside a panel** — on a centred phone layout the menu is in the middle
and darkening the left would be wrong. The composition is built around it: the
bed and a bare wall are on the menu's side, the album covers start where the
panel ends, and the working corner is clear of it entirely.

### Two palettes, one switch

`DEFAULT_PALETTE_MODE` in `gate/pixel/palette.ts`:

- **color** (the default) — the ramps: warm oak, dark red panelling, brown
  glass, green felt, six bright inks the arcade screen is allowed, night blues,
  bedlinen and painted plaster.
- **mono** — three tones and nothing else, all from tokens: the ground
  (`--bloom-bg`), the ink (`--bloom-dot`) and pure white for highlights
  (`--bloom-glow`), by luminance under the same ordered dither.

### Behaviour and the dev harness

Inherited from the surface, unchanged by either room: never SSR'd, armed only
after idle, never mounted under saveData (bare black); reduced motion gets one
still and so does hardware that cannot hold 30 fps for two audits in a row; the
loop pauses when hidden or off-screen and resumes where it stopped; the canvas
takes no pointer. If a 2D context cannot be had the gate stays bare black — the
panel never depends on the backdrop.

Outside production the URL is a harness: `/?scene=temple|atelier|studio|bar`
picks the room, `&gate=mono|color` the palette, `&t=<seconds>` holds the loop
at that second, and the canvas carries a `data-gate-frame` counter once a
real frame has landed. Compare `t=27.95` with `t=0.05` to see the seam; in
the temple `t=4` is the still, `t=12` has a cloud across the moon and
`t=16.6` the eyes in the door, in the
atelier `t=9.45` catches the lightning and `t=20` the moth at the candle
stand, in the bar `t=3.9` catches the cigarette flaring, in the studio
`t=18.8` catches the brush in the palette.

### Tuning

| Where | What it changes |
| --- | --- |
| `effects/index.ts` `DEFAULT_GATE_EFFECT` | Which room the gate opens on. |
| `backdrops/<room>.ts` `CAMERA_KEYS` | Where the camera sits and what it looks at, around the loop. `BASE_EYE`/`BASE_TARGET`/`FOV` are the shot; `forLayout` is how a portrait frame steps back and re-aims. The atelier has no keys: its camera is solved from the panel. |
| `backdrops/atelier-room.ts` `MIRROR`, `backdrops/atelier.ts` `GLASS_PAD`, `FOV`/`FOV_PORTRAIT` | The mirror's width, foot and lean; how much glass shows round the menu; the lens per orientation. Everything else about the shot follows from the panel. |
| `backdrops/temple-room.ts` `DOOR`, `ANGEL_AT`, `COLUMN`, `moonAt`; `backdrops/temple.ts` `DOOR_PAD`/`DOOR_PAD_PORTRAIT`, `CLOUDS` | The doorway's width and threshold; where the angel kneels and the columns stand; where the moon hangs in the picture; how much stone shows round the menu; the clouds and how far each dims the moon. |
| `backdrops/<room>.ts` lights, `SPREAD`, `FOG` | Where each lamp hangs, how fast it falls off, how far a material walks its ramp, and how much the dark at the back of the room eats. The single biggest lever on the mood. |
| `backdrops/<room>.ts` `TONES` | The ramps this room's snap lookup is built from. Paint with a tone that is not listed and a test fails. |
| `backdrops/studio.ts` `edgeShade` | How hard the menu side of the frame is pushed into shadow. `0` turns it off, as the bar has it. |
| `loop.ts` `LOOP_SECONDS`, `<room>.ts` `STILL_SECONDS` | Loop length, and which second the reduced-motion still shows. |
| `presets.ts` | Per breakpoint: target columns, the pixel cap, render fps. Fewer columns is chunkier and cheaper. |
| `palette.ts` `SWATCHES` | Every tone, grouped into ramps by name (`w*` oak, `r*` panelling and rug, `a*` glass and lamplight, `c*` paper and porcelain, `f*` felt and leaves, `d*` iron and shadow, `s*` the arcade's inks, `e*` the ember, `b*` night through glass, `l*` bedlinen, `v*` plaster). Two colours must not share a 6-bit lookup cell — there is a test. |
| `palette.ts` `GRAIN_AMOUNT` | How hard the film grain bites. It only shows where two ramp steps are close, which is why it reads as grain and not as noise. |
| `backdrops/*-room.ts` | The rooms themselves: the materials at the top, then the geometry. Everything is built from `gfx/mesh.ts` — boxes, swept tubes, subdivided planes. Large flat surfaces are subdivided on purpose, or a lamp cannot pool on them. |
| `gfx/render.ts` | The rasteriser: how a material's ramp, ambient, spread, stipple, cutout and texture become a pixel, and how several lights add up. |
| `backdrop.ts` | What a room has to provide, and the whole effect lifecycle around it. Another room is this interface and two files; `anchor` is the optional hook for a room that fits itself round the menu. |

## Storefront pages — route · purpose · states · hooks

Required states everywhere: **loading** (dimension-matched skeletons, never
spinners) · **empty** · **error + retry** · **success** · **sold out** ·
**expired** where applicable.

| Route | Purpose | States to check | `data-*` hooks |
| --- | --- | --- | --- |
| `/` | Home composed of admin-ordered sections | loading skeleton; each section type; gate (the bar at rest, the cigarette flaring, the seam, black fallback, landscape phone above the fold); scroll reveal | `data-section="gate\|hero\|product_grid\|editorial\|image_banner\|feature_row\|faq\|reviews\|newsletter"` |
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

Same tokens, tuned for long sessions, and rebuilt (2026-09) on a component
kit in `apps/admin/src/components/ui/`: Radix UI primitives styled with the
tokens, TanStack Table for read-only tables. The admin opts into the light
palette by default and offers dark / match-system from the account menu;
its own geometry (soft radii, 36px controls, sidebar and topbar sizes)
lives in the `[data-app="admin"]` block of `tokens.css`.

Shell: grouped sidebar (Overview · Sales · Catalog · Content · System) that
collapses to icons and becomes a sheet on phones; topbar with breadcrumb,
Ctrl/⌘K search and the account menu; a pending-slips count on Orders.
Screens: Dashboard (stat tiles, MOQ + per-size meters, activity) · Orders
(filters, sortable table, detail sheet with slip zoom and approve/reject
pinned to its footer, transitions, ship form, note, history) · Products
(drag order, publish switch, row menu) · Product editor (main + sticky
aside, unsaved-changes badge, Ctrl+S) · Collections · Inventory (inline
quota/stock, adjust dialog, ledger) · Homepage builder (add-section menu,
per-type dialogs incl. the gate form) · Pages (master-detail, write / split /
preview) · FAQ · Reviews · Site settings (tabs) · Media (drop zone, detail
dialog) · Waitlist · Audit log (diff dialog) · Login · 2FA gate.
Optimised for 1280px; usable at phone width.

Conventions the kit enforces: one `<h1>` per screen via `PageHeader`; every
query renders through `QueryView` (skeleton → error + retry → data); empty
lists get an `EmptyState`; destructive actions confirm through
`ConfirmDialog`; immediate on/off state is a `Switch`; secondary row actions
sit in a `RowActions` menu; every string comes from `copy.ts`.

## Performance notes (measured on this machine, dev-seeded data)

Baseline (before the redesign, production build, local): home 78–79 perf
with CLS 0.52–0.58; PDP 75 with CLS 2.15–2.8 (pre-existing — placeholder
SVG dimensions); checkout 98–100 (SEO 63 is its deliberate noindex). Worker
7861 KiB raw / 1622 KiB gzip (limit 10 MiB). After-numbers live in the
stage-9 report; the gate's bar arrives as its own deferred chunk and never
participates in LCP.

## Screenshot checklist for review

Storefront, at 375px and 1280px unless noted:

- [ ] Home — gate first paint (bare black + panel), the temple (`?scene=temple&t=4`) and a cloud across its moon (`t=12`), the atelier (`?scene=atelier&t=6`), its lightning (`t=9.45`) and the moth at the stand (`t=20`), the studio (`?scene=studio&t=6.6`), the brush in the palette (`t=18.8`), the bar (`?scene=bar&t=6.5`) and its cigarette flaring (`t=3.9`), the seam (`t=27.95` against `t=0.05`), the same in `?gate=mono`, and the phone crop at 390×844 — in the temple and the atelier the menu must sit inside the doorway / the mirror's frame with a margin on every side, on every size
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
