/**
 * The halftone screen.
 *
 * Every flower is rasterised once, off-screen, at a few samples per lattice
 * cell, and the ink under each cell is averaged into a single number. That
 * number becomes a dot radius — which is the whole trick behind the look:
 * the image lives in dot *size*, never in dot position, so the field stays a
 * perfectly regular lattice however dense the flowers get.
 *
 * A second flat pass records which part of the flower owns each cell. Dots
 * are then sorted by (part, distance from that part's anchor), which is what
 * makes a bloom open outward from its core instead of appearing in scanline
 * order. Cells are claimed globally, so two overlapping flowers can never
 * stack two dots on one lattice point.
 *
 * Runs once per (re)build, never inside the render loop.
 */

import { BLOOM_ROLE_INKS, type bloomConfig } from "./config"
import type { Plot } from "./garden"
import type { Bloom, BloomPart, Species } from "./species"
import { seededRandom } from "./species"

/**
 * Widened from `typeof bloomConfig` the same way garden.ts widens its own
 * dials: the config is `as const`, and pinning the reveal to today's literals
 * would stop a caller — a test, a future tuning — from handing this a
 * different drawing rate.
 */
type Config = Omit<typeof bloomConfig, "reveal" | "twinkle"> & {
  readonly reveal: Readonly<Record<keyof (typeof bloomConfig)["reveal"], number>>
  readonly twinkle: Readonly<Record<keyof (typeof bloomConfig)["twinkle"], number>>
}

export interface DotField {
  readonly count: number
  /** Screen px. */
  readonly x: Float32Array
  readonly y: Float32Array
  /** Settled radius, px. */
  readonly r: Float32Array
  /** ms into the reveal when this dot lands. Ascending — this is draw order. */
  readonly appearAt: Float32Array
  /** Lattice cell → dot index, or -1. */
  readonly cellIndex: Int32Array
  readonly cols: number
  readonly rows: number
  readonly spacing: number
  /** Twinkle: ms into the cycle this dot flares, or -1 if it never does. */
  readonly flashAt: Float32Array
  /** How long that dot's flare lasts, ms — no two are quite the same. */
  readonly flashMs: Float32Array
  /** Dot indices grouped by the cycle slot they flare in… */
  readonly slotDots: Int32Array
  /** …and where each slot starts in that list (length slots + 1). */
  readonly slotStart: Int32Array
  readonly slots: number
  /** The longest flare in the field — how far back a frame has to look. */
  readonly maxFlashMs: number
  /** How long the whole garden takes to draw itself, ms. */
  readonly durationMs: number
  /**
   * ms into the erase phase when this dot starts to go. Strictly *descending*
   * in index: the last dot of the last flower leaves first, and a flower is
   * emptied before the one drawn before it starts — the drawing run
   * backwards.
   */
  readonly vanishAt: Float32Array
  /** How long the whole garden takes to erase itself, ms. */
  readonly eraseMs: number
  /**
   * Flower boundaries into the dot arrays: flower `i` is dots
   * `[flowerFrom[i], flowerFrom[i + 1])`. Kept for the erase, which empties
   * a flower at a time.
   */
  readonly flowerFrom: Int32Array
  /** Each dot's ink, as an index into `BLOOM_INKS` — see `palette` in config.ts. */
  readonly ink: Uint8Array
}

export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** The off-screen canvas the flowers are rasterised into, reused for all. */
export function createScratch(): CanvasRenderingContext2D | null {
  const canvas = document.createElement("canvas")
  return canvas.getContext("2d", { willReadFrequently: true, alpha: false })
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x < edge0 ? 0 : 1
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * 1 out in the garden, 0 over the panel: a rounded rectangle around every
 * row of it, whichever is barest at this point. A hard rectangle would read
 * as a cut-out — `featherPx` doubles as the corner radius.
 *
 * Row by row rather than one box around the lot, because the panel's widest
 * row is the newsletter field while its tallest is a column of five short
 * links. One box around both hollows out the whole middle of a phone; this
 * lets flowers grow up the sides of the nav and only clears what is really
 * there to read.
 */
function clearing(x: number, y: number, c: Config["clearing"], scale: number, rows?: Box[]) {
  if (!rows || rows.length === 0 || (c.padPx <= 0 && c.featherPx <= 0)) return 1
  const pad = c.padPx * scale
  const feather = c.featherPx * scale
  let mask = 1
  for (const row of rows) {
    const ox = Math.abs(x - (row.x + row.width / 2)) - row.width / 2 - pad
    const oy = Math.abs(y - (row.y + row.height / 2)) - row.height / 2 - pad
    // Distance outside the padded row — zero anywhere on the row itself.
    const out = smoothstep(0, feather, Math.hypot(Math.max(0, ox), Math.max(0, oy)))
    if (out < mask) mask = out
    if (mask <= 0) return 0
  }
  return mask
}

/** How much of the quoted clearing a viewport this size can afford. */
function clearingScale(width: number, height: number, c: Config["clearing"]): number {
  const short = Math.min(width, height)
  if (short >= c.fullAtPx) return 1
  return c.minScale + (1 - c.minScale) * (short / Math.max(c.fullAtPx, 1))
}

const GREY = (tone: number) => {
  const v = Math.round(Math.min(1, Math.max(0, tone)) * 255)
  return `rgb(${v},${v},${v})`
}

/**
 * Which ink one dot prints in.
 *
 * `u` is how far out of the flower's head the dot sits, 0 at the centre and
 * 1 at the rim. It picks *odds*, never a band: a dot near the middle is very
 * likely to be an ember and might still come out pale, and the reverse at the
 * tips. Those crossings are the entire effect — clean zones would read as a
 * three-stop gradient, while odds that overlap read as a mosaic assembled out
 * of loose pixels, which is what a pixel-art flower actually looks like.
 *
 * Green is decided, never rolled for: a stem in petal colours stops reading
 * as a plant, so leaf parts only ever dither between their own greens.
 */
function mixInk(
  role: BloomPart["role"],
  u: number,
  bodyInks: readonly number[],
  mix: Config["mix"],
  rand: () => number,
): number {
  const roles = BLOOM_ROLE_INKS
  const pick = (from: readonly number[]) =>
    (from[Math.floor(rand() * from.length)] ?? from[0] ?? 0) as number

  if (role === "green") {
    return rand() < mix.leafDither ? pick(roles.leaf) : (roles.leaf[0] as number)
  }
  if (rand() < mix.spark) return pick(roles.spark)

  // Two ramps that deliberately overlap the body's standing weight, so all
  // three are partly lit across most of the flower and the speckle never
  // resolves into clean zones.
  const ember = Math.max(0, 1 - u / Math.max(mix.emberTo, 1e-6))
  const pale = Math.max(0, (u - mix.paleFrom) / Math.max(1 - mix.paleFrom, 1e-6))
  const roll = rand() * (ember + pale + mix.body)
  if (roll < ember) return pick(roles.ember)
  if (roll < ember + pale) return pick(roles.pale)
  // One ink carries the flower; the rest are flecks through it.
  if (rand() < mix.bodyBias || bodyInks.length === 0) {
    return (bodyInks[0] ?? roles.petal[0] ?? 0) as number
  }
  return pick(bodyInks.slice(1))
}

interface Placed {
  /** Part outlines in screen px, flat x,y pairs. */
  readonly polys: number[][]
  /** Per part: anchor and tip in screen px. */
  readonly anchors: number[]
  readonly tips: number[]
  readonly box: [number, number, number, number]
}

/** Rotates, scales and drops a flower onto the screen at its plot. */
function place(bloom: Bloom, plot: Plot): Placed {
  const [minX, minY, maxX, maxY] = bloom.box
  const k = plot.size / Math.max(maxX - minX, maxY - minY, 1e-6)
  const ox = (minX + maxX) / 2
  const oy = (minY + maxY) / 2
  const cos = Math.cos(plot.tilt) * k
  const sin = Math.sin(plot.tilt) * k

  let bx0 = Infinity
  let by0 = Infinity
  let bx1 = -Infinity
  let by1 = -Infinity
  const polys: number[][] = []
  const anchors: number[] = []
  const tips: number[] = []

  const toScreen = (ax: number, ay: number): [number, number] => {
    const ux = ax - ox
    const uy = ay - oy
    return [plot.x + ux * cos - uy * sin, plot.y + ux * sin + uy * cos]
  }

  for (const part of bloom.parts) {
    const poly: number[] = []
    for (let i = 0; i < part.poly.length; i += 2) {
      const [sx, sy] = toScreen(part.poly[i] as number, part.poly[i + 1] as number)
      poly.push(sx, sy)
      if (sx < bx0) bx0 = sx
      if (sx > bx1) bx1 = sx
      if (sy < by0) by0 = sy
      if (sy > by1) by1 = sy
    }
    polys.push(poly)
    anchors.push(...toScreen(part.anchor[0], part.anchor[1]))
    tips.push(...toScreen(part.tip[0], part.tip[1]))
  }
  return { polys, anchors, tips, box: [bx0, by0, bx1, by1] }
}

function tracePoly(ctx: CanvasRenderingContext2D, poly: number[]): void {
  ctx.beginPath()
  ctx.moveTo(poly[0] as number, poly[1] as number)
  for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i] as number, poly[i + 1] as number)
  ctx.closePath()
}

/**
 * Screens one flower into lattice cells. Returns nothing directly — it pushes
 * accepted cells into the caller's arrays, in the order they should be drawn.
 */
function screenBloom(
  bloom: Bloom,
  plot: Plot,
  ctx: CanvasRenderingContext2D,
  view: { width: number; height: number; spacing: number; cols: number; rows: number },
  config: Config,
  cellIndex: Int32Array,
  out: { x: number[]; y: number[]; r: number[]; ink: number[] },
  keepOut?: Box[],
): number {
  const { spacing, cols, rows } = view
  const shrink = clearingScale(view.width, view.height, config.clearing)
  const laid = place(bloom, plot)
  const ss = config.superSample
  const maxR = spacing * config.dotRadius

  // Lattice cells whose centres — at (g + 0.5) * spacing — the flower covers.
  const g0x = Math.max(0, Math.floor(laid.box[0] / spacing - 0.5))
  const g0y = Math.max(0, Math.floor(laid.box[1] / spacing - 0.5))
  const g1x = Math.min(cols - 1, Math.ceil(laid.box[2] / spacing - 0.5))
  const g1y = Math.min(rows - 1, Math.ceil(laid.box[3] / spacing - 0.5))
  const cw = g1x - g0x + 1
  const ch = g1y - g0y + 1
  if (cw < 1 || ch < 1) return 0

  const rw = cw * ss
  const rh = ch * ss
  ctx.canvas.width = rw
  ctx.canvas.height = rh
  const scale = ss / spacing
  // Draw in screen px; the transform lands them on this flower's tile.
  const frame = () =>
    ctx.setTransform(scale, 0, 0, scale, -g0x * spacing * scale, -g0y * spacing * scale)
  const wipe = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = "#000"
    ctx.fillRect(0, 0, rw, rh)
    frame()
  }

  // ── pass 1: ink, shaded, so tone becomes dot size ────────────────────
  wipe()
  bloom.parts.forEach((part, rank) => {
    const ax = laid.anchors[rank * 2] as number
    const ay = laid.anchors[rank * 2 + 1] as number
    const tx = laid.tips[rank * 2] as number
    const ty = laid.tips[rank * 2 + 1] as number
    const gradient = part.radial
      ? ctx.createRadialGradient(ax, ay, 0, ax, ay, Math.max(Math.hypot(tx - ax, ty - ay), 1e-3))
      : ctx.createLinearGradient(ax, ay, tx, ty)
    gradient.addColorStop(0, GREY(part.from))
    gradient.addColorStop(1, GREY(part.to))
    ctx.fillStyle = gradient
    tracePoly(ctx, laid.polys[rank] as number[])
    ctx.fill()
  })
  const ink = ctx.getImageData(0, 0, rw, rh).data

  // ── pass 2: flat, so every cell knows which part owns it ─────────────
  wipe()
  bloom.parts.forEach((_, rank) => {
    ctx.fillStyle = GREY(Math.min(255, rank + 1) / 255)
    tracePoly(ctx, laid.polys[rank] as number[])
    ctx.fill()
  })
  const owner = ctx.getImageData(0, 0, rw, rh).data

  const jitter = seededRandom(plot.seed ^ 0x1b873593)
  const picked: {
    x: number
    y: number
    r: number
    key: number
    /** Distance from the head's centre — normalised into the mixer's `u`. */
    reach: number
    role: BloomPart["role"]
  }[] = []
  const samples = ss * ss

  // The mixer measures out of the bloom's head, not the plot's box: the box
  // hangs low to take in the stem, and centring on it would put the hot
  // middle of every flower somewhere down the stalk.
  const headRank = bloom.parts.findIndex((part) => part.role === "core")
  const hx =
    headRank >= 0 ? (laid.anchors[headRank * 2] as number) : (laid.box[0] + laid.box[2]) / 2
  const hy =
    headRank >= 0 ? (laid.anchors[headRank * 2 + 1] as number) : (laid.box[1] + laid.box[3]) / 2

  for (let j = 0; j < ch; j += 1) {
    for (let i = 0; i < cw; i += 1) {
      const gx = g0x + i
      const gy = g0y + j
      const cell = gy * cols + gx
      if ((cellIndex[cell] as number) !== -1) continue

      let sum = 0
      let rank = 0
      for (let sy = 0; sy < ss; sy += 1) {
        let p = ((j * ss + sy) * rw + i * ss) * 4
        for (let sx = 0; sx < ss; sx += 1) {
          sum += ink[p] as number
          const o = owner[p] as number
          if (o > rank) rank = o
          p += 4
        }
      }
      const x = (gx + 0.5) * spacing
      const y = (gy + 0.5) * spacing
      const tone = (sum / samples / 255) * clearing(x, y, config.clearing, shrink, keepOut)
      if (tone < config.inkFloor) continue

      const part = Math.min(Math.max(rank - 1, 0), bloom.parts.length - 1)
      const ax = laid.anchors[part * 2] as number
      const ay = laid.anchors[part * 2 + 1] as number
      picked.push({
        x,
        y,
        r: Math.max(config.dotFloorPx, maxR * tone ** config.inkGamma),
        // Part first, then outward from where that part grows — plus a little
        // slop, so the drawing edge is ragged rather than a clean arc.
        key: part * 4096 + Math.min(4090, Math.hypot(x - ax, y - ay)) + (jitter() - 0.5) * 5,
        reach: Math.hypot(x - hx, y - hy),
        role: bloom.parts[part]?.role,
      })
    }
  }

  // Measured over the petals alone: a stem reaches much further from the head
  // than any petal does, and letting it set the scale would squash every
  // flower's colour into the first third of the ramp.
  let span = 0
  for (const dot of picked) {
    if (dot.role !== "green" && dot.reach > span) span = dot.reach
  }
  const reachScale = 1 / Math.max(span, 1e-6)

  picked.sort((a, b) => a.key - b.key)
  const tint = seededRandom(plot.seed ^ 0x85ebca6b)
  for (const dot of picked) {
    const gx = Math.floor(dot.x / spacing)
    const gy = Math.floor(dot.y / spacing)
    cellIndex[gy * cols + gx] = out.x.length
    out.x.push(dot.x)
    out.y.push(dot.y)
    out.r.push(dot.r)
    out.ink.push(mixInk(dot.role, Math.min(1, dot.reach * reachScale), plot.inks, config.mix, tint))
  }
  return picked.length
}

/** Screens every plot into one field, timed so a flower finishes before the next. */
export function buildField(
  plots: Plot[],
  species: readonly Species[],
  view: { width: number; height: number; spacing: number },
  ctx: CanvasRenderingContext2D,
  config: Config,
  panelRows?: Box[],
): DotField {
  const spacing = view.spacing
  const cols = Math.max(1, Math.ceil(view.width / spacing))
  const rows = Math.max(1, Math.ceil(view.height / spacing))
  const cellIndex = new Int32Array(cols * rows).fill(-1)
  const out = {
    x: [] as number[],
    y: [] as number[],
    r: [] as number[],
    ink: [] as number[],
  }
  const appearAt: number[] = []
  const frame = { ...view, spacing, cols, rows }

  const msPerDot = 1000 / Math.max(config.reveal.dotsPerSecond, 1)
  let clock = config.reveal.startDelayMs
  /**
   * Flower boundaries, as the dot arrays fill: flower `i` is dots
   * `[flowerFrom[i], flowerFrom[i + 1])`. Always contiguous and ascending,
   * because flowers are screened one after another with nothing interleaved.
   */
  const flowerFrom: number[] = [0]

  for (const plot of plots) {
    const maker = species[plot.species % species.length]
    if (!maker) continue
    const added = screenBloom(
      maker(seededRandom(plot.seed)),
      plot,
      ctx,
      frame,
      config,
      cellIndex,
      out,
      panelRows,
    )
    if (added === 0) continue
    flowerFrom.push(out.x.length)
    for (let k = 0; k < added; k += 1) appearAt.push(clock + k * msPerDot)
    clock += added * msPerDot + config.reveal.bloomGapMs
  }

  const count = out.x.length
  return {
    count,
    x: Float32Array.from(out.x),
    y: Float32Array.from(out.y),
    r: Float32Array.from(out.r),
    appearAt: Float32Array.from(appearAt),
    cellIndex,
    cols,
    rows,
    spacing,
    flowerFrom: Int32Array.from(flowerFrom),
    ink: Uint8Array.from(out.ink),
    ...scheduleTwinkle(count, config.twinkle),
    ...scheduleErase(count, flowerFrom, config),
    durationMs: Math.max(0, clock - config.reveal.bloomGapMs),
  }
}

/**
 * Screens one extra flower into a *live* field's lattice — the click-to-plant
 * path. The host field's `cellIndex` does the negotiating: cells the garden
 * already claimed are skipped (a planted flower grows around its neighbours,
 * never through them), and the new dots write their own claims in, so two
 * quick clicks cannot stack. The result is a self-contained mini-field with
 * its own reveal/erase schedule, sharing the host's lattice and claim table;
 * the host's typed arrays are never touched.
 *
 * The claim values it writes are its own indices — they collide with the
 * host's numbering, which is safe because occupancy (`!== -1`) is the only
 * thing anything reads. `releaseCells` hands the cells back when the flower
 * is gone.
 */
export function buildSingle(
  plot: Plot,
  maker: Species,
  host: DotField,
  view: { width: number; height: number },
  ctx: CanvasRenderingContext2D,
  config: Config,
  keepOut?: Box[],
): DotField | null {
  const { spacing, cols, rows } = host
  const out = {
    x: [] as number[],
    y: [] as number[],
    r: [] as number[],
    ink: [] as number[],
  }
  const frame = { width: view.width, height: view.height, spacing, cols, rows }
  const added = screenBloom(
    maker(seededRandom(plot.seed)),
    plot,
    ctx,
    frame,
    config,
    host.cellIndex,
    out,
    keepOut,
  )
  if (added === 0) return null

  const msPerDot = 1000 / Math.max(config.reveal.dotsPerSecond, 1)
  const appearAt: number[] = []
  for (let k = 0; k < added; k += 1) appearAt.push(k * msPerDot)
  const count = out.x.length
  const flowerFrom = [0, count]
  return {
    count,
    x: Float32Array.from(out.x),
    y: Float32Array.from(out.y),
    r: Float32Array.from(out.r),
    appearAt: Float32Array.from(appearAt),
    cellIndex: host.cellIndex,
    cols,
    rows,
    spacing,
    flowerFrom: Int32Array.from(flowerFrom),
    ink: Uint8Array.from(out.ink),
    // A planted flower does not join the sky: share 0 keeps its slots empty.
    ...scheduleTwinkle(count, { ...config.twinkle, share: 0 }),
    ...scheduleErase(count, flowerFrom, config),
    durationMs: count * msPerDot,
  }
}

/** Hands a disposed mini-field's lattice cells back to the claim table. */
export function releaseCells(field: DotField, cellIndex: Int32Array): void {
  for (let k = 0; k < field.count; k += 1) {
    const gx = Math.floor((field.x[k] as number) / field.spacing)
    const gy = Math.floor((field.y[k] as number) / field.spacing)
    const cell = gy * field.cols + gx
    if (cell >= 0 && cell < cellIndex.length) cellIndex[cell] = -1
  }
}

/**
 * The drawing, run backwards: the last flower planted is the first emptied,
 * and inside it the last dot laid is the first to go. Erasing forwards would
 * look like a second, worse drawing; this reads as the garden being taken
 * back apart.
 */
function scheduleErase(count: number, flowerFrom: number[], config: Config) {
  const rate = config.cycle.eraseDotsPerSecond || config.reveal.dotsPerSecond
  const msPerDot = 1000 / Math.max(rate, 1)
  const vanishAt = new Float32Array(count)
  let clock = 0
  for (let f = flowerFrom.length - 2; f >= 0; f -= 1) {
    const from = flowerFrom[f] as number
    const to = flowerFrom[f + 1] as number
    for (let k = to - 1; k >= from; k -= 1) {
      vanishAt[k] = clock
      clock += msPerDot
    }
    clock += config.cycle.eraseGapMs
  }
  return { vanishAt, eraseMs: Math.max(0, clock - config.cycle.eraseGapMs) }
}

/**
 * Deals every twinkling dot its own moment in the cycle and its own flare
 * length — a shared clock would make the field pulse instead of scintillate.
 * Dots are then bucketed by the slot they fire in, so a frame can find the
 * handful that are currently lit without walking the whole field.
 */
function scheduleTwinkle(count: number, tw: Config["twinkle"]) {
  const slots = Math.max(1, tw.slots)
  const cycle = Math.max(tw.cycleMs, 1)
  const flashAt = new Float32Array(count).fill(-1)
  const flashMs = new Float32Array(count)
  const perSlot = new Int32Array(slots)
  const rand = seededRandom(0xc0ffee)
  const slotOf = (at: number) => Math.min(slots - 1, Math.floor((at / cycle) * slots))

  let lit = 0
  for (let k = 0; k < count; k += 1) {
    if (rand() >= tw.share) continue
    const at = rand() * cycle
    flashAt[k] = at
    flashMs[k] = Math.max(1, tw.flashMs * (1 + (rand() - 0.5) * 2 * tw.jitter))
    perSlot[slotOf(at)] = (perSlot[slotOf(at)] as number) + 1
    lit += 1
  }

  const slotStart = new Int32Array(slots + 1)
  for (let s = 0; s < slots; s += 1) {
    slotStart[s + 1] = (slotStart[s] as number) + (perSlot[s] as number)
  }
  const cursor = Int32Array.from(slotStart.subarray(0, slots))
  const slotDots = new Int32Array(lit)
  for (let k = 0; k < count; k += 1) {
    const at = flashAt[k] as number
    if (at < 0) continue
    const s = slotOf(at)
    slotDots[cursor[s] as number] = k
    cursor[s] = (cursor[s] as number) + 1
  }

  return {
    flashAt,
    flashMs,
    slotDots,
    slotStart,
    slots,
    maxFlashMs: tw.flashMs * (1 + tw.jitter),
  }
}
