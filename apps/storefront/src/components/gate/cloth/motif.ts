/**
 * Embroidery bound to the cloth.
 *
 * A motif path is flattened, resampled into evenly spaced stitches, and each
 * stitch is pinned to the *weave* — the grid cell it falls in, plus its
 * bilinear position inside that cell. From then on the stitch has no screen
 * coordinates of its own: the renderer resolves it from wherever the four
 * surrounding threads happen to be, so the embroidery stretches, sags and
 * skews with the fabric exactly as thread would.
 *
 * Pure TypeScript — no DOM, no canvas.
 */

export interface MotifConfig {
  readonly paths: readonly string[]
  readonly center: readonly [number, number]
  readonly scale: number
  readonly stitchSpacing: number
  readonly stitchLength: number
  readonly jitter: number
}

export interface StitchBinding {
  readonly count: number
  /** Anchor cell per stitch: i, j into the point grid. */
  readonly cell: Int32Array
  /** Bilinear weights inside that cell: tx, ty. */
  readonly weight: Float32Array
  /** 1 marks the last stitch of a subpath (no tangent to the next one). */
  readonly seam: Uint8Array
  /** Half-width of each satin bar, px — carries the hand-made jitter. */
  readonly half: Float32Array
  /** Precomputed tilt so no stitch sits perfectly square to the path. */
  readonly tiltCos: Float32Array
  readonly tiltSin: Float32Array
  /** Scratch buffer the renderer fills with resolved positions each frame. */
  readonly xy: Float32Array
  /** Scratch: 0 where the surrounding cloth has torn away. */
  readonly live: Uint8Array
}

export interface StitchTimeline {
  readonly durationMs: number
  readonly loop: boolean
  readonly holdMs: number
  readonly unravelMs: number
  readonly pauseMs: number
}

export interface StitchPhase {
  /** How many stitches are currently on the cloth. */
  reveal: number
  /** True while the needle is actively sewing (head stitch is advancing). */
  sewing: boolean
}

/**
 * Pure timeline for the self-stitching animation: sew in over durationMs,
 * hold, unravel last-stitch-first, pause bare, then loop (or stay complete
 * when loop is off). Driven only by elapsed time so it survives the render
 * loop pausing off-screen.
 */
export function stitchPhaseAt(
  elapsedMs: number,
  count: number,
  timeline: StitchTimeline,
): StitchPhase {
  if (count <= 0) return { reveal: 0, sewing: false }
  const { durationMs, holdMs, unravelMs, pauseMs, loop } = timeline
  const cycle = durationMs + holdMs + unravelMs + pauseMs
  const t = loop ? ((elapsedMs % cycle) + cycle) % cycle : Math.min(elapsedMs, durationMs)
  if (t < durationMs) {
    const reveal = Math.min(count, Math.floor((count * t) / durationMs) + 1)
    return { reveal, sewing: reveal < count }
  }
  if (!loop || t < durationMs + holdMs) return { reveal: count, sewing: false }
  if (t < durationMs + holdMs + unravelMs) {
    const undone = (t - durationMs - holdMs) / unravelMs
    return { reveal: Math.max(0, Math.ceil(count * (1 - undone))), sewing: false }
  }
  return { reveal: 0, sewing: false }
}

/** Deterministic 0–1 noise, so a given stitch always looks the same. */
function noise(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

/** Flattens a tiny SVG subset (M, L, Q, C, Z; absolute) into polylines. */
export function flattenPath(d: string, steps: number): number[][] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? []
  const polys: number[][] = []
  let poly: number[] = []
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let cmd = "M"
  let i = 0
  const next = () => Number(tokens[i++] ?? 0)

  const closePoly = () => {
    if (poly.length >= 4) polys.push(poly)
    poly = []
  }

  while (i < tokens.length) {
    const token = tokens[i] as string
    if (/[a-zA-Z]/.test(token)) {
      cmd = token.toUpperCase()
      i += 1
      if (cmd === "Z") {
        if (poly.length >= 4) poly.push(startX, startY)
        closePoly()
        x = startX
        y = startY
        continue
      }
      if (i >= tokens.length) break
    }
    if (cmd === "M") {
      closePoly()
      x = next()
      y = next()
      startX = x
      startY = y
      poly.push(x, y)
      // Repeated coordinate pairs after an M are implicit line segments.
      cmd = "L"
    } else if (cmd === "L") {
      x = next()
      y = next()
      poly.push(x, y)
    } else if (cmd === "Q") {
      const cx = next()
      const cy = next()
      const ex = next()
      const ey = next()
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps
        const u = 1 - t
        poly.push(u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey)
      }
      x = ex
      y = ey
    } else if (cmd === "C") {
      const c1x = next()
      const c1y = next()
      const c2x = next()
      const c2y = next()
      const ex = next()
      const ey = next()
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps
        const u = 1 - t
        poly.push(
          u * u * u * x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex,
          u * u * u * y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey,
        )
      }
      x = ex
      y = ey
    } else {
      i += 1
    }
  }
  closePoly()
  return polys
}

/** Walks a polyline emitting a point every `spacing` units of arc length. */
export function resample(poly: number[], spacing: number): number[] {
  const out: number[] = [poly[0] as number, poly[1] as number]
  if (spacing <= 0) return out
  let carry = 0
  for (let k = 2; k < poly.length; k += 2) {
    const x0 = poly[k - 2] as number
    const y0 = poly[k - 1] as number
    const x1 = poly[k] as number
    const y1 = poly[k + 1] as number
    const seg = Math.hypot(x1 - x0, y1 - y0)
    if (seg < 1e-6) continue
    let travelled = spacing - carry
    while (travelled <= seg) {
      const t = travelled / seg
      out.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
      travelled += spacing
    }
    carry = seg - (travelled - spacing)
  }
  return out
}

/**
 * Binds a motif to a cloth grid. `sheetWidth`/`sheetHeight` are the cloth's
 * own dimensions, used to keep the motif square regardless of viewport shape.
 */
export function buildStitches(
  motif: MotifConfig,
  cols: number,
  rows: number,
  sheetWidth: number,
  sheetHeight: number,
): StitchBinding {
  const motifPx = Math.max(motif.scale * sheetWidth, 1)
  // Stitch spacing is authored in pixels; the paths live in a 0–100 box.
  const spacing = (motif.stitchSpacing / motifPx) * 100
  const spanU = motif.scale
  const spanV = motif.scale * (sheetWidth / Math.max(sheetHeight, 1))

  const cell: number[] = []
  const weight: number[] = []
  const seam: number[] = []

  for (const d of motif.paths) {
    for (const poly of flattenPath(d, 12)) {
      const points = resample(poly, spacing)
      const stitches = points.length / 2
      if (stitches < 2) continue
      for (let k = 0; k < stitches; k += 1) {
        const px = points[k * 2] as number
        const py = points[k * 2 + 1] as number
        const u = motif.center[0] + (px / 100 - 0.5) * spanU
        const v = motif.center[1] + (py / 100 - 0.5) * spanV
        const fx = Math.min(Math.max(u, 0), 1) * (cols - 1)
        const fy = Math.min(Math.max(v, 0), 1) * (rows - 1)
        const i = Math.min(Math.floor(fx), cols - 2)
        const j = Math.min(Math.floor(fy), rows - 2)
        cell.push(i, j)
        weight.push(fx - i, fy - j)
        seam.push(k === stitches - 1 ? 1 : 0)
      }
    }
  }

  const count = seam.length
  const half = new Float32Array(count)
  const tiltCos = new Float32Array(count)
  const tiltSin = new Float32Array(count)
  for (let k = 0; k < count; k += 1) {
    half[k] = motif.stitchLength * (1 + (noise(k) - 0.5) * motif.jitter)
    const tilt = (noise(k + 977) - 0.5) * motif.jitter
    tiltCos[k] = Math.cos(tilt)
    tiltSin[k] = Math.sin(tilt)
  }

  return {
    count,
    cell: Int32Array.from(cell),
    weight: Float32Array.from(weight),
    seam: Uint8Array.from(seam),
    half,
    tiltCos,
    tiltSin,
    xy: new Float32Array(count * 2),
    live: new Uint8Array(count),
  }
}
