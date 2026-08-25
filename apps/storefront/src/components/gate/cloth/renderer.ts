import type { ClothEngine } from "./engine"
import type { StitchBinding } from "./motif"

/**
 * Draws the sheet as denim rather than a net: ecru weft laid down first, then
 * indigo warp floating over it, with one warp segment in four sunk into the
 * cloth so the twill diagonal reads across the sheet. Embroidery goes on top.
 *
 * Every pass is a single beginPath/stroke over thousands of segments — five
 * stroke calls per frame total, which is what keeps this at 60fps.
 */

export interface ClothPalette {
  warp: string
  warpFloat: string
  weft: string
  thread: string
  threadShadow: string
  needle: string
}

/** Thread colours come from the token system, read once per (re)build. */
export function readPalette(canvas: HTMLCanvasElement): ClothPalette {
  const styles = getComputedStyle(canvas)
  const read = (name: string) => {
    const value = styles.getPropertyValue(name).trim()
    return value === "" ? styles.color : value
  }
  return {
    warp: read("--cloth-warp"),
    warpFloat: read("--cloth-warp-float"),
    weft: read("--cloth-weft"),
    thread: read("--cloth-thread"),
    threadShadow: read("--cloth-thread-shadow"),
    needle: read("--color-ink"),
  }
}

export function drawCloth(
  ctx: CanvasRenderingContext2D,
  engine: ClothEngine,
  width: number,
  height: number,
  palette: ClothPalette,
  stitches?: StitchBinding,
  /** How many stitches are on the cloth (self-stitching); default all. */
  reveal?: number,
): void {
  ctx.clearRect(0, 0, width, height)
  ctx.lineCap = "round"

  const { pos, pairs, alive, constraintCount, cols } = engine

  // ── weft: the threads running across, laid under everything ──────────
  ctx.strokeStyle = palette.weft
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let k = 0; k < constraintCount; k += 1) {
    if (alive[k] === 0) continue
    const a = pairs[k * 2] as number
    const b = pairs[k * 2 + 1] as number
    if (b - a !== 1) continue
    ctx.moveTo(pos[a * 2] as number, pos[a * 2 + 1] as number)
    ctx.lineTo(pos[b * 2] as number, pos[b * 2 + 1] as number)
  }
  ctx.stroke()

  // ── warp: indigo, in two passes so the twill diagonal shows ──────────
  const strokeWarp = (sunkenPass: boolean) => {
    ctx.strokeStyle = sunkenPass ? palette.warp : palette.warpFloat
    ctx.lineWidth = sunkenPass ? 1 : 1.25
    ctx.beginPath()
    for (let k = 0; k < constraintCount; k += 1) {
      if (alive[k] === 0) continue
      const a = pairs[k * 2] as number
      const b = pairs[k * 2 + 1] as number
      if (b - a === 1) continue
      const i = a % cols
      const j = (a - i) / cols
      // 1 segment in 4, stepping one column per row — a 3×1 twill.
      const sunken = (i + j) % 4 === 0
      if (sunken !== sunkenPass) continue
      ctx.moveTo(pos[a * 2] as number, pos[a * 2 + 1] as number)
      ctx.lineTo(pos[b * 2] as number, pos[b * 2 + 1] as number)
    }
    ctx.stroke()
  }
  strokeWarp(true)
  strokeWarp(false)

  if (stitches && stitches.count > 0) {
    drawStitches(ctx, engine, stitches, palette, Math.min(reveal ?? stitches.count, stitches.count))
  }
}

/**
 * Resolves each stitch from the four threads around it, then lays satin bars
 * across the path. Stitches whose cloth has torn away are dropped.
 */
function drawStitches(
  ctx: CanvasRenderingContext2D,
  engine: ClothEngine,
  stitches: StitchBinding,
  palette: ClothPalette,
  reveal: number,
): void {
  const { pos, cols, cellH, cellV, alive } = engine
  const { count, cell, weight, seam, half, tiltCos, tiltSin, xy, live } = stitches

  for (let k = 0; k < count; k += 1) {
    const i = cell[k * 2] as number
    const j = cell[k * 2 + 1] as number
    const p00 = j * cols + i
    const p10 = p00 + 1
    const p01 = p00 + cols
    const p11 = p01 + 1

    const h = cellH[p00] as number
    const v = cellV[p00] as number
    live[k] = h >= 0 && v >= 0 && alive[h] === 1 && alive[v] === 1 ? 1 : 0

    const tx = weight[k * 2] as number
    const ty = weight[k * 2 + 1] as number
    const w00 = (1 - tx) * (1 - ty)
    const w10 = tx * (1 - ty)
    const w01 = (1 - tx) * ty
    const w11 = tx * ty
    xy[k * 2] =
      w00 * (pos[p00 * 2] as number) +
      w10 * (pos[p10 * 2] as number) +
      w01 * (pos[p01 * 2] as number) +
      w11 * (pos[p11 * 2] as number)
    xy[k * 2 + 1] =
      w00 * (pos[p00 * 2 + 1] as number) +
      w10 * (pos[p10 * 2 + 1] as number) +
      w01 * (pos[p01 * 2 + 1] as number) +
      w11 * (pos[p11 * 2 + 1] as number)
  }

  const bars = (offsetX: number, offsetY: number) => {
    ctx.beginPath()
    for (let k = 0; k < reveal; k += 1) {
      if (live[k] === 0) continue
      const prev = k > 0 && seam[k - 1] === 0 ? k - 1 : k
      const next = k + 1 < reveal && seam[k] === 0 ? k + 1 : k
      if (prev === next) continue
      let dx = (xy[next * 2] as number) - (xy[prev * 2] as number)
      let dy = (xy[next * 2 + 1] as number) - (xy[prev * 2 + 1] as number)
      const len = Math.hypot(dx, dy)
      if (len < 1e-6) continue
      dx /= len
      dy /= len
      const c = tiltCos[k] as number
      const s = tiltSin[k] as number
      // Perpendicular to the path, rotated by this stitch's own tilt.
      const px = -dy * c - dx * s
      const py = dx * c - dy * s
      const reach = half[k] as number
      const x = (xy[k * 2] as number) + offsetX
      const y = (xy[k * 2 + 1] as number) + offsetY
      ctx.moveTo(x - px * reach, y - py * reach)
      ctx.lineTo(x + px * reach, y + py * reach)
    }
    ctx.stroke()
  }

  // Floss sits proud of the cloth: a shadow under, the thread over.
  ctx.lineWidth = 2.6
  ctx.strokeStyle = palette.threadShadow
  bars(0.7, 1.3)
  ctx.lineWidth = 2.1
  ctx.strokeStyle = palette.thread
  bars(0, 0)
}

/**
 * The needle at the reveal head while the motif is being sewn: a bright bar
 * angled into the cloth, with the feed thread running up and off the sheet.
 * Positions come from the scratch buffer drawStitches just filled, so the
 * needle rides the fabric like everything else.
 */
export function drawNeedle(
  ctx: CanvasRenderingContext2D,
  stitches: StitchBinding,
  reveal: number,
  palette: ClothPalette,
): void {
  const head = Math.min(reveal, stitches.count) - 1
  if (head < 0) return
  const x = stitches.xy[head * 2] as number
  const y = stitches.xy[head * 2 + 1] as number

  // Feed thread from above, slack curving off the top edge.
  ctx.strokeStyle = palette.thread
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x + 26, y - 90, x + 44, -20)
  ctx.stroke()
  ctx.globalAlpha = 1

  // The needle itself, leaning the way it sews.
  ctx.strokeStyle = palette.needle
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(x + 4, y - 14)
  ctx.lineTo(x, y + 1)
  ctx.stroke()
}
