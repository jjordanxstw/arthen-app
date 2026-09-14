/**
 * Quality presets, one per gate breakpoint.
 *
 * The figure is drawn into a grid coarser than the canvas, so cost is
 * cols × rows: every pixel of the grid is filled, snapped to the palette and
 * stamped. A 480-column desktop frame is ~140k pixels — three device pixels
 * to a pixel, the grain of a fine pixel-art portrait — and a phone at 200
 * columns about half that. The breakpoint comes from the gate's own box
 * (height folded in), so admin "density" maps low → mobile, high → desktop.
 */

import type { GateBreakpoint } from "../surface-config"

export interface QualityPreset {
  /** Columns the pixel grid aims for across the gate's width. */
  readonly targetCols: number
  /** Hard cap on cols × rows — the per-frame budget of the fill and snap passes. */
  readonly maxPixels: number
  /** Render cadence. The surface still runs its own rAF; we skip frames. */
  readonly fps: number
}

export const PRESETS: Record<GateBreakpoint, QualityPreset> = {
  desktop: { targetCols: 480, maxPixels: 160_000, fps: 30 },
  tablet: { targetCols: 320, maxPixels: 110_000, fps: 30 },
  mobile: { targetCols: 200, maxPixels: 80_000, fps: 24 },
}
