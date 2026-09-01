/**
 * One Pull — ปาดสี
 *
 * A blank sheet sits on a platen with a hairline squeegee bar tracking your
 * cursor, angled and ready before you commit. The press pulls a colour every
 * couple of seconds — a dim underbase, then a body ink, then a contrast, each
 * a few pixels and a fraction of a degree out of register — and the
 * mis-registered halo where the separations overlap is exactly what makes a
 * hand-pulled print look expensive.
 *
 * This is literally how the brand decorates its garments, and it is the only
 * gate where the interaction and the product are the same act. The
 * separations are not abstract: they are pattern pieces with a grainline and
 * a lot code, so the pre-order small-batch story arrives as an image.
 *
 * The one piece of plumbing that matters is that a separation is rasterised
 * ONCE and re-stamped per pull at a genuine sub-cell offset. Offsetting the
 * shape instead would move the polygon but not the lattice, so a 3-7px
 * misregistration would quantise straight back onto the same cell centres
 * and vanish — which is the entire look, gone.
 */

import { BLOOM_ROLE_INKS } from "../bloom/config"
import { seededRandom } from "../bloom/species"
import { PIECES } from "./patterns"
import type { GateEffect, GateEffectContext } from "./types"

const PITCH = { desktop: 5, tablet: 4.5, mobile: 4 } as const
/** The press runs on its own at this cadence. */
const AUTO_MIN_MS = 1400
const AUTO_MAX_MS = 2600
/** How long the bar takes to travel, fast versus held. */
const FAST_MS = 620
const SLOW_MS = 1250
/** A freshly printed dot lands a hair oversized and shrinks: wet ink. */
const WET_MS = 200
const HOLD_MS = 7000
const MONO = '"Geist Mono Variable", ui-monospace, monospace'

interface Separation {
  name: string
  ink: string
  x: Float32Array
  y: Float32Array
  size: Float32Array
  /** How many times this plate has been pulled. */
  hits: number
}

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let pitch = 5
  let seed = 0x9911
  let separations: Separation[] = []
  let next = 0
  let lotCode = "AR-014 · 1 OF 40"

  // The pull in progress.
  let pulling = false
  let pullFrom = 0
  let pullMs = FAST_MS
  let pullPlate = 0
  let pullDensity = 1
  let pullOffX = 0
  let pullOffY = 0
  let laid = 0
  let wetAt = 0

  let barAngle = -0.32
  let pointerOn = false
  let holdFrom = 0
  let nextAuto = 0
  let doneAt = 0

  const roll = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seededRandom(seed)
  }

  const inside = (poly: readonly number[], x: number, y: number) => {
    let hit = false
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      const xi = poly[i] as number
      const yi = poly[i + 1] as number
      const xj = poly[j] as number
      const yj = poly[j + 1] as number
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
    }
    return hit
  }

  const clearOfPanel = (x: number, y: number) => {
    if (!c) return true
    for (const box of c.keepOut) {
      if (
        x > box.x - 12 &&
        x < box.x + box.width + 12 &&
        y > box.y - 12 &&
        y < box.y + box.height + 12
      ) {
        return false
      }
    }
    return true
  }

  /** Screens one plate: every cell the shape covers, at the sheet lattice. */
  const plate = (
    poly: readonly number[],
    cx: number,
    cy: number,
    scale: number,
    ink: string,
    name: string,
  ): Separation | null => {
    if (!c) return null
    const rand = roll()
    const xs: number[] = []
    const ys: number[] = []
    const ss: number[] = []
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < poly.length; i += 2) {
      const x = poly[i] as number
      const y = poly[i + 1] as number
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    for (let y = minY; y <= maxY; y += pitch / scale) {
      for (let x = minX; x <= maxX; x += pitch / scale) {
        if (!inside(poly, x, y)) continue
        const sx = cx + x * scale
        const sy = cy + y * scale
        if (sx < 8 || sy < 8 || sx > c.width - 8 || sy > c.height - 8) continue
        if (!clearOfPanel(sx, sy)) continue
        xs.push(sx)
        ys.push(sy)
        ss.push(pitch * (0.42 + rand() * 0.34))
      }
    }
    if (xs.length === 0) return null
    return {
      name,
      ink,
      x: Float32Array.from(xs),
      y: Float32Array.from(ys),
      size: Float32Array.from(ss),
      hits: 0,
    }
  }

  const composition = () => {
    if (!c) return
    const rand = roll()
    separations = []
    next = 0
    const short = Math.min(c.width, c.height)
    const scale = (short * 0.3) / 35
    // The sheet sits in the margin the centred panel leaves alone.
    const cx = rand() < 0.5 ? c.width * 0.24 : c.width * 0.76
    const cy = c.height * 0.44
    const pool = BLOOM_ROLE_INKS.petal
    const bodyInk =
      c.palette.inks[pool[Math.floor(rand() * pool.length)] as number] ?? c.palette.dot
    const sparkInk =
      c.palette.inks[
        BLOOM_ROLE_INKS.spark[Math.floor(rand() * BLOOM_ROLE_INKS.spark.length)] as number
      ] ?? c.palette.dot

    const front = PIECES.front()
    const pocket = PIECES.pocket()
    const collar = PIECES.collar()
    // Underbase first, exactly as a real job is separated.
    const order: [readonly number[], number, number, number, string, string][] = [
      [front.poly, cx, cy, scale, c.palette.thread, "UNDERBASE"],
      [front.poly, cx, cy, scale * 0.97, bodyInk, "BODY"],
      [pocket.poly, cx + 12 * scale, cy + 6 * scale, scale, sparkInk, "POCKET"],
      [collar.poly, cx, cy - 26 * scale, scale, c.palette.dot, "COLLAR"],
    ]
    for (const [poly, px, py, ps, ink, name] of order) {
      const made = plate(poly, px, py, ps, ink, name)
      if (made) separations.push(made)
    }
    lotCode = `AR-0${14 + Math.floor(rand() * 9)} · 1 OF ${20 + Math.floor(rand() * 30)}`
    c.layerCtx.clearRect(0, 0, c.width, c.height)
    doneAt = 0
  }

  const startPull = (fast: boolean, nowMs: number) => {
    if (pulling || separations.length === 0) return
    const rand = roll()
    pullPlate = next % separations.length
    pulling = true
    pullFrom = nowMs
    pullMs = fast ? FAST_MS : SLOW_MS
    // A fast pull prints thin and patchy; a slow one lays it down heavy.
    pullDensity = fast ? 0.52 : 0.95
    // Registration is never perfect, and the halo is the whole point.
    const plateHits = (separations[pullPlate] as Separation).hits
    const drift = plateHits > 0 ? 1.4 : 4.2
    pullOffX = (rand() - 0.5) * drift
    pullOffY = (rand() - 0.5) * drift
    laid = 0
    wetAt = nowMs
  }

  return {
    build(context) {
      c = context
      pitch = PITCH[context.breakpoint]
      composition()
      nextAuto = performance.now() + 900
    },

    step(_dtMs, nowMs) {
      if (!c) return
      if (!pulling && separations.length > 0) {
        if (next >= separations.length) {
          if (doneAt === 0) doneAt = nowMs
          else if (nowMs - doneAt > HOLD_MS) composition()
        } else if (nowMs >= nextAuto) {
          startPull(true, nowMs)
        }
      }

      if (pulling) {
        const sep = separations[pullPlate] as Separation
        const t = Math.min(1, (nowMs - pullFrom) / pullMs)
        // The bar sweeps along its own normal; cells behind it are printed.
        const want = Math.floor(sep.x.length * t)
        const rand = roll()
        while (laid < want) {
          if (rand() <= pullDensity) {
            const side = sep.size[laid] as number
            c.layerCtx.fillStyle = sep.ink
            c.layerCtx.globalAlpha = 0.86
            c.layerCtx.fillRect(
              (sep.x[laid] as number) + pullOffX - side / 2,
              (sep.y[laid] as number) + pullOffY - side / 2,
              side,
              side,
            )
            c.layerCtx.globalAlpha = 1
          }
          laid += 1
        }
        if (t >= 1) {
          pulling = false
          sep.hits += 1
          // A second pull on the same plate is the printer trick for opacity,
          // so it does not advance the job.
          if (sep.hits === 1) next += 1
          nextAuto = nowMs + AUTO_MIN_MS + Math.random() * (AUTO_MAX_MS - AUTO_MIN_MS)
        }
      }
    },

    paint(_elapsed, nowMs) {
      if (!c) return
      const { ctx, layer, width, height, palette } = c
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = 1
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(layer, 0, 0, width, height)

      // Wet ink: the last pull sits a hair proud for a moment.
      if (pulling && nowMs - wetAt < WET_MS + pullMs) {
        const sep = separations[pullPlate] as Separation
        const from = Math.max(0, laid - 260)
        ctx.fillStyle = sep.ink
        ctx.globalAlpha = 0.5
        ctx.beginPath()
        for (let k = from; k < laid; k += 1) {
          const side = (sep.size[k] as number) * 1.35
          ctx.rect(
            (sep.x[k] as number) + pullOffX - side / 2,
            (sep.y[k] as number) + pullOffY - side / 2,
            side,
            side,
          )
        }
        ctx.fill()
        ctx.globalAlpha = 1
      }

      // ── the squeegee: always visible, always angled, always ready ──────
      const cx = width / 2
      const cy = height / 2
      const len = Math.hypot(width, height)
      const nx = Math.cos(barAngle)
      const ny = Math.sin(barAngle)
      let along = 0
      if (pulling) {
        const t = Math.min(1, (nowMs - pullFrom) / pullMs)
        along = (t - 0.5) * len * 0.75
      }
      ctx.strokeStyle = pulling ? palette.dot : palette.thread
      ctx.lineWidth = pulling ? 2 : 1
      ctx.globalAlpha = pulling ? 0.95 : 0.5
      ctx.beginPath()
      ctx.moveTo(cx + nx * along - ny * len, cy + ny * along + nx * len)
      ctx.lineTo(cx + nx * along + ny * len, cy + ny * along - nx * len)
      ctx.stroke()
      ctx.globalAlpha = 1

      // ── the job sheet ─────────────────────────────────────────────────
      ctx.font = `11px ${MONO}`
      ctx.fillStyle = palette.thread
      ctx.textAlign = "left"
      ctx.textBaseline = "alphabetic"
      const plateName =
        next < separations.length ? (separations[next] as Separation).name : "COMPLETE"
      ctx.fillText(`${lotCode}`, 16, height - 44)
      ctx.fillText(
        `PLATE ${Math.min(next + 1, separations.length)}/${separations.length} · ${plateName}`,
        16,
        height - 30,
      )
      if (!pointerOn && !pulling) {
        ctx.globalAlpha = 0.55
        ctx.fillText("CLICK TO PULL · HOLD FOR A HEAVY PULL", 16, height - 16)
        ctx.globalAlpha = 1
      }
    },

    finish() {
      if (!c) return
      // A finished four-colour print, misregistration halo and all.
      for (let s = 0; s < separations.length; s += 1) {
        const sep = separations[s] as Separation
        const rand = roll()
        const ox = (rand() - 0.5) * 4
        const oy = (rand() - 0.5) * 4
        for (let k = 0; k < sep.x.length; k += 1) {
          if (rand() > 0.9) continue
          const side = sep.size[k] as number
          c.layerCtx.fillStyle = sep.ink
          c.layerCtx.globalAlpha = 0.86
          c.layerCtx.fillRect(
            (sep.x[k] as number) + ox - side / 2,
            (sep.y[k] as number) + oy - side / 2,
            side,
            side,
          )
          c.layerCtx.globalAlpha = 1
        }
      }
      next = separations.length
      pulling = false
      this.paint(0, 0)
    },

    pointerMove(x, y) {
      if (!c) return
      pointerOn = true
      // The bar angles to the pointer, so the tool is aimed before it is used.
      barAngle = Math.atan2(y - c.height / 2, x - c.width / 2) + Math.PI / 2
    },

    pointerLeave() {
      pointerOn = false
    },

    click() {
      const nowMs = performance.now()
      // A quick click is a fast pull; the surface reports a held pointer as a
      // second click, which is close enough to the printer distinction.
      const fast = nowMs - holdFrom > 400
      holdFrom = nowMs
      if (pulling) return false
      if (next >= separations.length) {
        composition()
        return true
      }
      startPull(fast, nowMs)
      return true
    },

    cursor() {
      return pulling ? "progress" : "grab"
    },

    dispose() {
      separations = []
      c = null
    },
  }
}
