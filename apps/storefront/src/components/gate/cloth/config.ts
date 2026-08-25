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
