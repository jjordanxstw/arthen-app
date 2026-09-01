/**
 * Every tunable of the dot garden in one place — the designer's dial panel.
 *
 * Feel guide:
 *   lattice ↓ finer halftone, more dots, heavier · ↑ coarser, graphic, cheap
 *   dotRadius ↑ dots touch and the flowers read solid · ↓ airy, sparse
 *   inkGamma ↓ fattens mid-tones (contrasty) · ↑ thins them (delicate)
 *   reveal.dotsPerSecond ↓ slow, meditative drawing · ↑ hurried
 * dotRadius 0.5 + inkGamma 0.6 is the halftone-print look: petal bases nearly
 * solid, tips dissolving into single specks, black between the petals.
 * Coarsen the lattice before touching anything else if it costs.
 */
export const bloomConfig = {
  /**
   * Halftone pitch in px per breakpoint — the distance between dot centres.
   *
   * Read this against `bloomCount`: ten flowers to a garden makes each of them
   * roughly an eighth of the screen across, and a flower only reads as a
   * drawing at somewhere near fifty dots wide. That is what sets the pitch —
   * dividing a flower's width by fifty — and it is why the pitch is finer the
   * smaller the screen even though a small screen's flowers are smaller too.
   * The dot budget stays where it was: more flowers, each of them cheaper.
   *
   * Coarsened deliberately from 3/2.5/2.2: the chunkier pixel is the brand
   * ask, and the ~44% dot saving pays for the sprig fields elsewhere on the
   * page. Mobile is held slightly finer to stay near the fifty-dot line.
   */
  lattice: { desktop: 4, tablet: 3.3, mobile: 2.8 },
  /** Dot radius at full ink, as a fraction of the pitch. 0.5 = dots touch. */
  dotRadius: 0.5,
  /** A cell with less ink than this stays bare. */
  inkFloor: 0.06,
  /** ink → radius curve. Below 1 fattens mid-tones, above 1 thins them. */
  inkGamma: 0.6,
  /** Never smaller than this, so a faint cell is still a visible speck (px). */
  dotFloorPx: 0.4,
  /** Ink samples taken per lattice cell, per axis. 3 = 9 samples a cell. */
  superSample: 3,
  /** Device-pixel-ratio cap for the canvas backing store. */
  dprCap: 2,

  /**
   * How many flowers a cycle plants. Fixed, not a cap: every device gets this
   * many and the *size* is what gives way to the screen (see `bloomCap` and
   * `packing` below). A phone shows the same garden as a desktop, drawn small.
   *
   * Cut from 9-10 to a handful when the needle took over the planting: the
   * garden is now watched being made rather than found already made, and a
   * viewer will not wait for a tenth flower. Fewer plots also stand further
   * apart, which raises the clearance ceiling and makes each one bigger —
   * more pixels per flower, which is the whole point of the look.
   */
  bloomCount: { min: 4, max: 5 },
  /**
   * Layout: candidate plots are cut roughly this wide (px)…
   *
   * The grid is only the lattice the flowers are *chosen* from — `plotPool`
   * cuts more cells than there are flowers and the spread pass picks the best
   * spaced of them, so this dials the texture of the placement (coarse and
   * regimented ↔ fine and free), never the count.
   */
  plotSize: { desktop: 250, tablet: 180, mobile: 115 },
  /**
   * Candidate plots per flower. 1 is the bare grid; above it, freedom — and
   * the room to walk away from the panel, which is what most of it pays for.
   * Kept generous: a narrow pool leaves too few candidates clear of the panel
   * on a phone, where the panel is most of the screen, and a flower planted
   * there for lack of choice is worse than one drawn a little smaller.
   */
  plotPool: 2.6,
  /**
   * …and each flower is this fraction of the largest one that would still fit.
   * The top of the range is the fit itself, so the biggest flower in a garden
   * always uses the room it has; the wide bottom is what makes the rest of
   * the garden read as big and small together rather than all one size.
   */
  bloomScale: [0.45, 1],
  /**
   * A flower never spans more than this fraction of the viewport's *shorter*
   * side, however much room the spacing pass says it has.
   *
   * Sharing the screen between ten flowers usually holds the size on its own,
   * so this rarely binds — it is the guard for the viewport where it does not,
   * the long letterbox where ten well-spread flowers each have room to be
   * enormous. It also sets the scale for `keepClear` below: how far to stand
   * off the panel is a question about how big a flower can get.
   */
  bloomCap: { desktop: 0.48, tablet: 0.44, mobile: 0.38 },
  /** How far a flower may wander off its plot centre, as a fraction of it. */
  plotJitter: 0.2,
  /** Tilt spread, radians either way — nothing grows perfectly upright. */
  tilt: 0.3,

  /**
   * Spacing. Once the plots are chosen, the closest pair in the garden sets
   * one size ceiling for all of them, so the count is never paid for by
   * dropping a flower or by shrinking one into a stub beside a full-sized
   * neighbour — every flower is large, and they are all large together.
   *
   * `reach` is the radius that spacing is measured on, as a fraction of the
   * flower's size, and it has to be the half-*diagonal* of the flower's box
   * rather than half its width: `place` fits the flower's longest side to
   * `size`, so its corners stand 1.41x further out than a circle of size/2
   * accounts for. Measuring on that circle is exactly what let flowers clip
   * each other's corners after every pair had passed the check.
   *
   * `spread` is the breathing space on top, as a multiple of that radius —
   * the main size dial now that the count is fixed. Below 1 the flowers are
   * allowed to stand closer than the guaranteed-clear distance, which sounds
   * like it should overlap them; it does not, because the size that distance
   * buys is shared out between *both* flowers, not owned by either, the same
   * way splitting a room between two people is not the same as giving each
   * of them the whole thing.
   *
   * Overlap is the one thing the halftone cannot survive: the screen claims
   * each lattice cell once, so the second flower across a cell comes out with
   * bites missing rather than layered over the first.
   */
  packing: { reach: Math.SQRT1_2, spread: 0.52 },

  /**
   * How far a flower's centre must stand off the panel before it is planted,
   * as a fraction of `bloomCap` — tried in turn, and the first that still
   * leaves enough plots wins.
   *
   * The panel's ink is held clear of the garden (see `clearing`), so a flower
   * planted under it comes out as a scatter of surviving dots that reads as
   * debris rather than as a flower. Now that the count is fixed, this is what
   * keeps it a count of flowers you can actually see. The last entry is the
   * surrender: a phone whose panel leaves nowhere to stand takes the crowding
   * over an empty garden.
   */
  keepClear: [0.42, 0.28, 0.16, 0],

  /**
   * The order the garden fills in.
   *   scatter  each flower as far as possible from the ones already drawn
   *   ground   bottom of the screen first, growing upward
   *   diagonal a sweep from the top-left, like a hand crossing the page
   *   spiral   outward from the centre, circling the panel
   *   random   a plain shuffle, seeded so it is the same every load
   * scatter is the artful one: a grid order reads as rows, and even a plain
   * shuffle lands neighbours back to back. Farthest-first never does.
   */
  order: "scatter" as "scatter" | "ground" | "diagonal" | "spiral" | "random",

  /**
   * The bouquet, by role. Tone still comes from dot *size* — colour is a
   * second channel over the top, dealt per *dot*, so one bloom is a mosaic
   * of many inks rather than one flat plate.
   *
   * A dot's role is decided by where it sits in its flower, and the mixer
   * (`mix` below) turns that position into odds rather than a hard band —
   * which is the whole reason it reads as pixel-art and not as a gradient.
   * `leaf` is kept out of the deal entirely: a stem that is not green stops
   * reading as a plant. Every name is a custom property in tokens.css.
   */
  palette: {
    /** The hot centre a bloom opens out of. */
    ember: ["--bloom-ink-gold", "--bloom-ink-amber", "--bloom-ink-flame"],
    /** A flower's body — it is dealt `bodyInks` of these, per flower. */
    petal: [
      "--bloom-ink-blush",
      "--bloom-ink-rose",
      "--bloom-ink-magenta",
      "--bloom-ink-violet",
      "--bloom-ink-periwinkle",
      "--bloom-ink-cerulean",
      "--bloom-ink-peach",
    ],
    /** Where the petals burn out. */
    pale: ["--bloom-ink-cream", "--bloom-ink-ivory", "--bloom-ink-white"],
    /** Stems and leaves. Never dealt, never recoloured. */
    leaf: ["--bloom-ink-leaf", "--bloom-ink-fern", "--bloom-ink-moss"],
    /** The loud minority — scattered anywhere, at `mix.spark` odds. */
    spark: ["--bloom-ink-teal", "--bloom-ink-crimson", "--bloom-ink-orchid"],
  },

  /**
   * The mixer. `u` is a dot's distance from its flower's centre over the
   * flower's radius: 0 dead centre, 1 at the rim.
   *
   * Every dot rolls against weights rather than falling into a band, so the
   * three zones bleed into one another as speckle — a stray gold pixel out
   * on a petal, a stray pale one near the core. That intermixing is what
   * the pixel-flower look actually is; clean bands read as a gradient.
   *
   *   bodyInks ↑ busier, more chaotic flowers · ↓ calmer, more graphic
   *   spark ↑ louder confetti · 0 turns the confetti off
   *   emberTo / paleFrom — where the centre stops and the tips start
   */
  mix: {
    /** How many `petal` inks one flower is dealt. */
    bodyInks: 3,
    /**
     * Odds a body dot takes the *first* ink it was dealt rather than one of
     * the others. High on purpose: three inks at equal odds average out into
     * grey confetti, and a flower stops having a colour at all. This keeps
     * one ink dominant and leaves the rest to read as shot-through accents,
     * which is what the pixel-flower does — a pink flower flecked with
     * violet, not an even three-way mix.
     */
    bodyBias: 0.62,
    /** Ember odds fall to nothing by this `u`… */
    emberTo: 0.4,
    /** …and pale odds climb from nothing at this one. */
    paleFrom: 0.56,
    /** Standing weight of the body inks, against those two ramps. */
    body: 1.05,
    /** Odds any dot is a spark instead, anywhere in the flower. */
    spark: 0.05,
    /** Odds a leaf dot takes a different green than its part's own. */
    leafDither: 0.3,
  },

  /**
   * The panel is held clear: no ink inside its own box plus `padPx`, ramping
   * back to full over `featherPx` — which also rounds the corners, so the
   * hollow reads as soft rather than as a cut-out rectangle.
   *
   * The box is measured from the live DOM, so the garden follows the panel
   * wherever it reflows to and however tall it grows — no viewport fractions
   * to re-tune when a row is added. Set padPx and featherPx to 0 and flowers
   * grow straight through the panel.
   */
  clearing: {
    padPx: 10,
    featherPx: 46,
    /**
     * Both are quoted for a roomy viewport and scaled down below it, in
     * proportion to the shorter side. On a phone the panel already takes most
     * of the screen; a desktop-sized margin around it would leave nowhere for
     * a flower to grow.
     */
    fullAtPx: 720,
    minScale: 0.45,
  },

  /**
   * Self-drawing: dots land one at a time at this rate, a flower at a time,
   * with a beat between flowers. popMs is how long a single dot takes to
   * press itself onto the canvas; headGlow dots at the drawing edge burn
   * bright, the way the needle used to lead the stitching.
   *
   * Tuned against the *current* flower size, not a fixed dot count: bigger
   * flowers and a finer mobile lattice both mean more dots per garden than
   * this rate was first set for, and a rate that does not keep pace reads as
   * a slow garden even though nothing about `dotsPerSecond` itself changed.
   */
  reveal: {
    startDelayMs: 80,
    /** Rates track the pitch: fewer, coarser dots at the same wall-clock. */
    dotsPerSecond: 5100,
    bloomGapMs: 50,
    popMs: 160,
    headGlow: 45,
  },

  /**
   * The garden breathes: draw → hold → erase → pause → draw again, forever.
   * Erasing is the drawing run backwards, dot by dot and flower by flower,
   * so the page empties the way it filled. `replant` deals a fresh garden
   * each time round rather than redrawing the same one — the rebuild lands
   * during `pauseMs`, on an empty screen, where it cannot be seen.
   *
   * Set loop false and the garden fills once and stays.
   */
  cycle: {
    loop: true,
    holdMs: 6000,
    /** Undoing should feel quicker than doing. 0 reuses the drawing rate. */
    eraseDotsPerSecond: 6700,
    eraseGapMs: 35,
    pauseMs: 800,
    replant: true,
  },

  /**
   * The sky. Every dot that twinkles is dealt its own moment inside the
   * cycle — never a shared clock — so the field scintillates instead of
   * pulsing. A dot flares up, holds for `flashMs`, falls back to its
   * printed self, and waits out the rest of `cycleMs` before its turn comes
   * round again.
   *
   * Feel guide:
   *   share ↑ busier sky · ↓ a few rare glints
   *   cycleMs ↑ rarer, calmer · ↓ frantic
   *   flashMs ↓ hard scintillation · ↑ slow breathing
   * share 0.6 + cycle 13s + flash 900ms keeps roughly one dot in twenty lit
   * at any moment, which is what reads as starlight rather than strobing.
   */
  twinkle: {
    /** Fraction of dots that ever twinkle. 0 turns the sky off entirely. */
    share: 0.6,
    cycleMs: 13000,
    flashMs: 900,
    /** Per-dot spread on flashMs, so no two flares last the same time. */
    jitter: 0.55,
    /** Peak radius multiplier at the top of a flare. */
    swell: 1.9,
    /** Star-sprite size at peak, as a multiple of the dot's radius. */
    flare: 9,
    /** Past this much of a flare a dot also gets the four-point star. */
    starAt: 0.5,
    /** Time buckets used to find the currently-flaring dots in O(lit). */
    slots: 96,
  },
  /**
   * The fabric: a Verlet lattice of threads the garden is embroidered onto,
   * and the only thing on the gate a visitor can break.
   *
   * `maxDriftPx` is the important one and it is deliberately tiny. A settled
   * flower is burned into the layer canvas and cannot follow the cloth, so
   * the cloth is only ever allowed to breathe a few pixels — past that the
   * embroidery visibly stops belonging to the fabric under it.
   */
  fabric: {
    /** px between lattice nodes; the grid is sized from the gate's box. */
    pitch: { desktop: 92, tablet: 78, mobile: 64 },
    /**
     * Rest positions are nudged this far off the perfect grid. Without it the
     * weave reads as graph paper; with it, as something woven by hand.
     */
    jitterPx: 4.5,
    /** Verlet: velocity kept per step, and how hard constraints pull back. */
    damping: 0.94,
    stiffness: 0.92,
    iterations: 3,
    /** A slow travelling swell, so the sheet is never quite still. */
    windAmp: 0.13,
    windSpeed: 0.00042,
    gravity: 0.008,
    maxDriftPx: 7,
    /** The cursor pushes threads aside within this radius. */
    pointerRadius: 96,
    pointerPush: 0.55,
    /**
     * A click kills every thread whose line passes this close to it. Set
     * against the pitch: near half of it, so cutting is easy to find without
     * swallowing the bare ground a click plants a flower on.
     */
    cutRadius: 26,
    /** …and the weave mends itself this long afterwards. */
    healAfterMs: 17000,
    /** Safety valve: a needle with nowhere to go mends the weave early. */
    strandedHealMs: 2400,
    /** Threads fade out across the panel so its text stays readable. */
    fadePadPx: 12,
    fadeFeatherPx: 64,
    /** Alpha buckets — one stroke per bucket per frame, not one per thread. */
    alphaSteps: 4,
  },

  /**
   * The needle. It walks the fabric from plot to plot and starts a flower
   * wherever it lands — then moves straight on, so the bloom finishes behind
   * it rather than holding up the queue. Cut the thread it was going to use
   * and it has to find another way round; cut every way round and that plot
   * simply never gets embroidered.
   */
  needle: {
    /** px per ms along a thread. */
    speed: 0.36,
    /** A beat at each plot, so the stitch reads as a stitch. */
    dwellMs: 170,
    /** Drawn length of the needle, px. */
    size: 15,
    /** Stitches left behind, and how long one takes to fade. */
    trailMax: 90,
    trailFadeMs: 5200,
    /** How far apart the running stitches are laid, px. */
    stitchPx: 13,
  },

  /**
   * Flowers planted one at a time — by the needle, or by a visitor's click.
   * Slower per dot than a whole garden going in at once: a single flower is
   * being watched, so it is allowed to take its time.
   */
  plant: {
    revealDotsPerSecond: 3400,
    /** A click-planted flower's life before it unpicks itself. */
    holdMs: 12000,
    /** The needle's own flowers stay longer — they are the garden. */
    needleHoldMs: 21000,
    /** Ceiling on flowers alive at once, whoever planted them. */
    maxAlive: 9,
    /** Ignore a second click this soon after the last one that took. */
    debounceMs: 320,
    /** Lattice cells either side of a click that must be bare to plant. */
    clearCells: 2,
  },

  /** Mobile watchdog: below this FPS for fpsWindowMs → freeze to a still. */
  fpsFloor: 30,
  fpsWindowMs: 2000,
  resizeDebounceMs: 200,
} as const

export type BloomBreakpoint = keyof typeof bloomConfig.lattice

export type BloomRole = keyof typeof bloomConfig.palette

/**
 * Every ink in the palette flattened into one list — a dot's colour is an
 * index into this, which is what lets the field carry colour as a byte per
 * dot and the renderer resolve the CSS variables exactly once per build.
 */
export const BLOOM_INKS: readonly string[] = [...new Set(Object.values(bloomConfig.palette).flat())]

/** The same list, sliced by role — the indices each role may deal. */
export const BLOOM_ROLE_INKS: Readonly<Record<BloomRole, readonly number[]>> = {
  ember: bloomConfig.palette.ember.map((n) => BLOOM_INKS.indexOf(n)),
  petal: bloomConfig.palette.petal.map((n) => BLOOM_INKS.indexOf(n)),
  pale: bloomConfig.palette.pale.map((n) => BLOOM_INKS.indexOf(n)),
  leaf: bloomConfig.palette.leaf.map((n) => BLOOM_INKS.indexOf(n)),
  spark: bloomConfig.palette.spark.map((n) => BLOOM_INKS.indexOf(n)),
}

/**
 * low/high force a pitch; auto matches the gate's own box.
 *
 * Width alone is not enough: a phone held sideways is 844px wide and 390px
 * tall, and treating that as a tablet plants three enormous flowers behind
 * the panel. Folding height in at 16:10 keeps a short viewport honest while
 * leaving a real desktop on desktop.
 */
export function resolveBreakpoint(
  density: "auto" | "low" | "high",
  width: number,
  height: number,
): BloomBreakpoint {
  if (density === "low") return "mobile"
  if (density === "high") return "desktop"
  const reach = Math.min(width, height * 1.6)
  if (reach < 640) return "mobile"
  // 1180 rather than 1024, so an iPad held sideways is still a tablet.
  if (reach < 1180) return "tablet"
  return "desktop"
}
