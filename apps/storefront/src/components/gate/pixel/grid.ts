/**
 * The pixel grid: how many coarse pixels the frame gets, and how many device
 * pixels each one covers.
 *
 * `block` is an integer number of device pixels so every coarse pixel lands as
 * an exact square — a fractional block would give alternating 5- and 6-pixel
 * columns, which the eye reads as a shimmer the moment the camera moves. The
 * grid may overflow the canvas by less than one block; the surface clips it.
 */

import type { QualityPreset } from "./presets"

export interface PixelGrid {
  readonly cols: number
  readonly rows: number
  /** Device pixels per coarse pixel, always an integer ≥ 2. */
  readonly block: number
}

/** Below this the room stops reading as a room, so the cap yields instead. */
const MIN_COLS = 48

export function resolveGrid(input: {
  deviceWidth: number
  deviceHeight: number
  preset: QualityPreset
}): PixelGrid {
  const width = Math.max(1, Math.floor(input.deviceWidth))
  const height = Math.max(1, Math.floor(input.deviceHeight))
  let block = Math.max(2, Math.round(width / input.preset.targetCols))
  for (;;) {
    const cols = Math.ceil(width / block)
    const rows = Math.ceil(height / block)
    if (cols * rows <= input.preset.maxPixels || cols <= MIN_COLS) return { cols, rows, block }
    block += 1
  }
}
