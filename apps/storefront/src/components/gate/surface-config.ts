/**
 * What the gate surface needs to run, independent of what is drawn on it.
 *
 * These were the only pieces of the old halftone-garden engine that the
 * surface itself used; the garden is gone, so they live here instead of
 * behind an import into a module that no longer exists.
 */

export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type GateBreakpoint = "desktop" | "tablet" | "mobile"

/** The colours an effect draws in, read off the `--bloom-*` tokens. */
export interface GatePalette {
  bg: string
  dot: string
  glow: string
}

export const surfaceConfig = {
  /** A retina phone gains nothing from a third pixel per CSS px. */
  dprCap: 2,
  /** Watchdog: below this FPS for fpsWindowMs → freeze to a still frame. */
  fpsFloor: 30,
  fpsWindowMs: 2000,
  resizeDebounceMs: 200,
} as const

/**
 * Falls back to the canvas's own colour for any token that is unset, so an
 * effect never has to guard against an empty string.
 */
export function readPalette(canvas: HTMLCanvasElement): GatePalette {
  const styles = getComputedStyle(canvas)
  const read = (name: string) => {
    const value = styles.getPropertyValue(name).trim()
    return value === "" ? styles.color : value
  }
  return {
    bg: read("--bloom-bg"),
    dot: read("--bloom-dot"),
    glow: read("--bloom-glow"),
  }
}

/** The off-screen canvas an effect can rasterise into. */
export function createScratch(): CanvasRenderingContext2D | null {
  const canvas = document.createElement("canvas")
  return canvas.getContext("2d", { willReadFrequently: true, alpha: false })
}

/**
 * Height is folded in at 16:10 because a phone held sideways is wide and very
 * short, and treating that as a tablet gives an effect far more room than the
 * viewport actually has.
 */
export function resolveBreakpoint(
  density: "auto" | "low" | "high",
  width: number,
  height: number,
): GateBreakpoint {
  if (density === "low") return "mobile"
  if (density === "high") return "desktop"
  const reach = Math.min(width, height * 1.6)
  if (reach < 640) return "mobile"
  // 1180 rather than 1024, so an iPad held sideways is still a tablet.
  if (reach < 1180) return "tablet"
  return "desktop"
}
