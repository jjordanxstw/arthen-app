/**
 * Every tunable of the cloth in one place — the designer's dial panel.
 *
 * Feel guide:
 *   gravity ↑ heavy canvas · ↓ floating silk
 *   iterations ↑ taut denim · ↓ stretchy jersey
 *   tearThreshold ↓ playful, tears easily · ↑ durable, serious
 * iterations 4 + gravity 0.35 lands close to heavy cotton — what the
 * brand actually sells.
 */
export const clothConfig = {
  gravity: 0.35,
  damping: 0.99,
  /** Constraint-solver passes per frame. */
  iterations: { desktop: 4, mobile: 2 },
  /** Multiple of restLength past which a thread tears. */
  tearThreshold: 2.8,
  /** px around the pointer that gets pulled along a drag. */
  dragRadius: 40,
  dragForce: 1.0,
  /** Points as [cols, rows] per breakpoint. */
  grids: {
    desktop: [48, 32],
    tablet: [32, 22],
    mobile: [24, 16],
  },
  /** Soft pins (bottom corners) move at this fraction of a normal solve. */
  softPinWeight: 0.25,
  /** Per-step displacement clamp (px) — NaN/explosion guard. */
  maxDisplacement: 80,
  /** Device-pixel-ratio cap for the canvas backing store. */
  dprCap: 1.5,
  /** Total motion below this counts as settled… */
  settleEpsilon: 0.06,
  /** …after this long settled, the loop stops (wakes on pointer). */
  settleMs: 2000,
  /** Mobile watchdog: below this FPS for fpsWindowMs → static fallback. */
  fpsFloor: 30,
  fpsWindowMs: 2000,
  resizeDebounceMs: 200,
  /** Surface the reset control once this share of threads is torn. */
  resetAtTornRatio: 0.4,

  /**
   * The embroidery stitched into the cloth. Stitches are bound to the weave,
   * so they distort as the fabric moves and disappear where it is torn.
   *
   * `paths` are a tiny SVG subset (M/L/Q/C/Z, absolute) drawn in a 0–100 box —
   * paste any single-stroke path from real artwork here to swap the motif.
   * Default is the "arthen" wordmark in single-stroke cursive (stitch order =
   * writing order, so the self-stitching animation writes the name). The
   * second path is the t crossbar, sewn last like a real signature.
   */
  motif: {
    paths: [
      "M4 60 C7 58 11 57 14 56 C17 54 18 50 17 46 C16 42 11 42 8 45 C6 48 6 53 8 57 C10 60 13 60 15 58 C17 56 18 51 18 46 C18 52 19 58 22 60 C24 61 26 58 27 54 C28 48 28 44 29 42 C30 40 33 40 33 43 C33 47 32 54 32 59 C32 60 33 61 34 60 C36 56 38 46 39 34 C39 31 40 29 40 30 C40 40 40 52 41 58 C41 61 43 61 45 58 C47 52 48 40 49 30 C49 28 50 27 50 28 C50 38 50 50 50 60 C51 52 53 46 56 45 C59 44 60 47 60 51 C60 55 60 58 61 60 C62 62 64 60 65 57 C67 51 69 47 71 45 C74 42 77 43 76 46 C75 49 72 50 70 48 C68 52 69 57 72 59 C74 60 76 58 77 55 C78 50 79 46 80 44 C80 47 80 53 80 59 C81 51 83 46 86 45 C89 44 90 47 90 51 C90 55 90 58 91 60 C92 62 95 58 97 52",
      "M34 39 C38 37 42 37 46 38",
    ],
    /** Where it sits on the sheet, in normalized cloth space (0–1). */
    center: [0.22, 0.8],
    /** Motif width as a fraction of sheet width. */
    scale: 0.34,
    /** Gap between stitches along the path, px — lower packs them denser. */
    stitchSpacing: 2.4,
    /** Half-width of each satin bar, px. */
    stitchLength: 3,
    /** Hand-made irregularity: 0 is machine-perfect, 1 is very loose. */
    jitter: 0.28,
  },

  /**
   * Self-stitching: the motif sews itself in on arrival, needle leading.
   * After holdMs it unravels (last stitch first, like pulling a thread),
   * pauses bare, and sews again — set loop false to sew once and keep it.
   */
  stitchIn: {
    durationMs: 4200,
    loop: true,
    holdMs: 9000,
    unravelMs: 1700,
    pauseMs: 900,
  },

  /**
   * Breeze: a drifting force field so the sheet never freezes. strength is
   * the constant sway, gust the occasional stronger push. Set strength and
   * gust to 0 to restore the settle-and-sleep behaviour.
   */
  wind: {
    strength: 0.012,
    gust: 0.05,
  },
} as const

export type ClothBreakpoint = keyof typeof clothConfig.grids

/** low/high force a grid; auto matches the viewport. */
export function resolveBreakpoint(
  density: "auto" | "low" | "high",
  viewportWidth: number,
): ClothBreakpoint {
  if (density === "low") return "mobile"
  if (density === "high") return "desktop"
  if (viewportWidth < 640) return "mobile"
  if (viewportWidth < 1024) return "tablet"
  return "desktop"
}
