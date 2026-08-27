/**
 * Every tunable of the dot garden in one place — the designer's dial panel.
 *
 * Feel guide:
 *   lattice ↓ finer halftone, more dots, heavier · ↑ coarser, graphic, cheap
 *   dotRadius ↑ dots touch and the flowers read solid · ↓ airy, sparse
 *   inkGamma ↓ fattens mid-tones (contrasty) · ↑ thins them (delicate)
 *   reveal.dotsPerSecond ↓ slow, meditative drawing · ↑ hurried
 * lattice 5 + dotRadius 0.5 + inkGamma 0.6 is the halftone-print look: petal
 * bases nearly solid, tips dissolving into single specks, black between the
 * petals. Coarsen the lattice before touching anything else if it costs.
 */
export const bloomConfig = {
  /** Halftone pitch in px per breakpoint — the distance between dot centres. */
  lattice: { desktop: 5, tablet: 6, mobile: 7 },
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

  /** Layout: the viewport is divided into plots roughly this wide (px)… */
  plotSize: { desktop: 300, tablet: 270, mobile: 225 },
  /** …and one flower grows in each, this fraction of its plot wide. */
  bloomScale: [0.8, 1.45],
  /** How far a flower may wander off its plot centre, as a fraction of it. */
  plotJitter: 0.46,
  /** Tilt spread, radians either way — nothing grows perfectly upright. */
  tilt: 0.3,
  /** Hard caps, so a phone and an ultrawide both behave. */
  bloomCount: { min: 3, max: 28 },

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
   */
  reveal: {
    startDelayMs: 300,
    dotsPerSecond: 2600,
    bloomGapMs: 190,
    popMs: 420,
    headGlow: 60,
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
    eraseDotsPerSecond: 3400,
    eraseGapMs: 120,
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
  /** Mobile watchdog: below this FPS for fpsWindowMs → freeze to a still. */
  fpsFloor: 30,
  fpsWindowMs: 2000,
  resizeDebounceMs: 200,
} as const

export type BloomBreakpoint = keyof typeof bloomConfig.lattice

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
  if (reach < 1024) return "tablet"
  return "desktop"
}
