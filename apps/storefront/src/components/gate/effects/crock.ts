/**
 * Crock — สีตก
 *
 * A dyed panel that already has a history before anything moves: half a dozen
 * torn patches laid over each other, of which only the topmost is ever
 * visible. Then entropy. A wear-head drifts across and abrades whatever it
 * passes over, and where a cell runs out of its top layer the dot is
 * repainted in the ink of the layer BELOW. Nothing fades to grey — the
 * surface wears THROUGH, and the colour underneath surfaces.
 *
 * It is the one direction here set after the sale. Every other gate stops at
 * the moment the garment ships; this one is year three, and it inverts the
 * usual entropy piece: the panel gets MORE colourful with use, because the
 * only saturated colour left is the colour someone chose to put there.
 *
 * Two decisions keep it cheap. The strata are seeded analytically — a
 * rotated rect with a noise-perturbed edge is a closed-form inside test, so
 * six layers cost a few ms with no scratch canvas and no getImageData. And a
 * cell that falls through is repainted with a dirty rect (clear the cell,
 * refill it from the strata arrays) rather than with the engine's unstamp,
 * which punches wider than a dot and would rot the layer over thousands of
 * changes.
 */

import { BLOOM_ROLE_INKS } from "../bloom/config"
import { seededRandom } from "../bloom/species"
import type { GateEffect, GateEffectContext } from "./types"

/** Coarse on purpose: a patch has to read as cloth, not as speckle. */
const PITCH = { desktop: 7, tablet: 6, mobile: 5 } as const
const MAX_DEPTH = 4
const SEED_LAYERS = 9
/** How fast the head eats through a layer, and how far it reaches. */
const WEAR_RATE = 0.0016
const WEAR_RADIUS = 78
/** Dwelling with the pointer burnishes: this is the multiplier. */
const BURNISH = 7
const LAYER_THICKNESS = 1

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let pitch = 7
  let cols = 0
  let rows = 0

  /** Per cell: the column of inks, how deep it goes, and what is left on top. */
  let stack = new Uint8Array(0)
  let depth = new Uint8Array(0)
  let thick = new Float32Array(0)
  /** Static field: some of the cloth was always going to go first. */
  let exposure = new Float32Array(0)
  /** Per-cell weave tone — this is what keeps a patch from being flat paint. */
  let tone = new Float32Array(0)
  let fade = new Float32Array(0)

  let swatch: string[] = []
  let headX = 0
  let headY = 0
  let pointerX = -1
  let pointerY = -1
  let pointerOn = false
  let seed = 0xc0cb

  const noise = (x: number, y: number, salt: number) => {
    const n = Math.sin(x * 12.9898 + y * 78.233 + salt) * 43758.5453
    return n - Math.floor(n)
  }

  const smoothNoise = (x: number, y: number, salt: number, scale: number) => {
    const fx = x * scale
    const fy = y * scale
    const i0 = Math.floor(fx)
    const j0 = Math.floor(fy)
    const tx = fx - i0
    const ty = fy - j0
    const ex = tx * tx * (3 - 2 * tx)
    const ey = ty * ty * (3 - 2 * ty)
    const a = noise(i0, j0, salt)
    const b = noise(i0 + 1, j0, salt)
    const d = noise(i0, j0 + 1, salt)
    const e = noise(i0 + 1, j0 + 1, salt)
    return (a + (b - a) * ex) * (1 - ey) + (d + (e - d) * ex) * ey
  }

  const cellX = (i: number) => i * pitch + pitch / 2
  const cellY = (j: number) => j * pitch + pitch / 2

  /** Repaints one cell from its column — the dirty rect that does everything. */
  const repaint = (index: number) => {
    if (!c) return
    const i = index % cols
    const j = (index - i) / cols
    const x = i * pitch
    const y = j * pitch
    c.layerCtx.clearRect(x, y, pitch, pitch)
    const d = depth[index] as number
    if (d === 0) return
    const t = tone[index] as number
    if (t < 0.18) return
    const ink = stack[index * MAX_DEPTH + d - 1] as number
    const side = pitch * (0.34 + t * 0.62)
    const inset = (pitch - side) / 2
    c.layerCtx.globalAlpha = (fade[index] as number) * (0.55 + t * 0.45)
    c.layerCtx.fillStyle = swatch[ink] ?? "#fff"
    c.layerCtx.fillRect(x + inset, y + inset, side, side)
    c.layerCtx.globalAlpha = 1
  }

  /**
   * A torn patch: a rotated rectangle whose edge is pushed in and out by
   * noise. Closed form, so laying one is a loop over its own bounding box
   * and nothing else.
   */
  const layPatch = (
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    angle: number,
    ink: number,
    salt: number,
    onCell?: (index: number) => void,
  ) => {
    if (!c) return
    const cos = Math.cos(-angle)
    const sin = Math.sin(-angle)
    const span = Math.hypot(halfW, halfH) + pitch * 3
    const i0 = Math.max(0, Math.floor((cx - span) / pitch))
    const i1 = Math.min(cols - 1, Math.ceil((cx + span) / pitch))
    const j0 = Math.max(0, Math.floor((cy - span) / pitch))
    const j1 = Math.min(rows - 1, Math.ceil((cy + span) / pitch))
    for (let j = j0; j <= j1; j += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const x = cellX(i)
        const y = cellY(j)
        const dx = x - cx
        const dy = y - cy
        const lx = dx * cos - dy * sin
        const ly = dx * sin + dy * cos
        // The torn edge: the boundary wanders by up to a fifth of the patch.
        const tear = (smoothNoise(x, y, salt, 0.02) - 0.5) * 0.34
        if (Math.abs(lx) > halfW * (1 + tear) || Math.abs(ly) > halfH * (1 - tear)) continue
        const index = j * cols + i
        const d = depth[index] as number
        if (d >= MAX_DEPTH) {
          // Full column: the new patch replaces the top rather than growing.
          stack[index * MAX_DEPTH + MAX_DEPTH - 1] = ink
        } else {
          stack[index * MAX_DEPTH + d] = ink
          depth[index] = d + 1
        }
        thick[index] = LAYER_THICKNESS
        onCell?.(index)
      }
    }
  }

  const seedPanel = () => {
    if (!c) return
    const rand = seededRandom(seed)
    // Hues dealt far apart, so a fall-through reads as a different cloth
    // rather than as the same cloth slightly darker.
    const pool = [
      BLOOM_ROLE_INKS.petal[5] as number,
      BLOOM_ROLE_INKS.ember[0] as number,
      BLOOM_ROLE_INKS.petal[2] as number,
      BLOOM_ROLE_INKS.leaf[0] as number,
      BLOOM_ROLE_INKS.spark[0] as number,
      BLOOM_ROLE_INKS.petal[0] as number,
      BLOOM_ROLE_INKS.spark[1] as number,
    ]
    for (let layer = 0; layer < SEED_LAYERS; layer += 1) {
      const cx = c.width * (0.12 + rand() * 0.76)
      const cy = c.height * (0.12 + rand() * 0.76)
      layPatch(
        cx,
        cy,
        c.width * (0.07 + rand() * 0.09),
        c.height * (0.08 + rand() * 0.11),
        (rand() - 0.5) * 0.7,
        pool[layer % pool.length] as number,
        rand() * 500,
        undefined,
      )
    }
  }

  const paintAll = () => {
    if (!c) return
    c.layerCtx.clearRect(0, 0, c.width, c.height)
    for (let index = 0; index < depth.length; index += 1) repaint(index)
  }

  return {
    build(context) {
      c = context
      pitch = PITCH[context.breakpoint]
      cols = Math.ceil(context.width / pitch)
      rows = Math.ceil(context.height / pitch)
      const cells = cols * rows
      stack = new Uint8Array(cells * MAX_DEPTH)
      depth = new Uint8Array(cells)
      thick = new Float32Array(cells).fill(LAYER_THICKNESS)
      exposure = new Float32Array(cells)
      tone = new Float32Array(cells)
      fade = new Float32Array(cells)
      swatch = context.palette.inks
      headX = context.width * 0.5
      headY = context.height * 0.35

      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const index = j * cols + i
          const x = cellX(i)
          const y = cellY(j)
          // Some of the cloth was always going to go first.
          exposure[index] = 0.35 + smoothNoise(x, y, 91, 0.006) * 1.5
          // Two scales of weave: a slow drift and a per-cell speckle.
          tone[index] = 0.28 + smoothNoise(x, y, 17, 0.05) * 0.5 + noise(i, j, 5) * 0.32
          // The panel keeps its own light: the dye never crosses it.
          let mask = 1
          for (const box of context.keepOut) {
            const ox = Math.abs(x - (box.x + box.width / 2)) - box.width / 2 - 12
            const oy = Math.abs(y - (box.y + box.height / 2)) - box.height / 2 - 12
            const d = Math.hypot(Math.max(0, ox), Math.max(0, oy))
            const t = Math.min(1, Math.max(0, d / 60))
            const eased = t * t * (3 - 2 * t)
            if (eased < mask) mask = eased
          }
          fade[index] = mask
        }
      }
      seedPanel()
      paintAll()
    },

    step(dtMs, nowMs) {
      if (!c) return
      // The head wanders on its own; the pointer is a second, fiercer one.
      const t = nowMs * 0.001
      headX = c.width * (0.5 + 0.36 * Math.sin(t * 0.17) + 0.1 * Math.sin(t * 0.53 + 1.1))
      headY = c.height * (0.5 + 0.34 * Math.cos(t * 0.13 + 0.6) + 0.1 * Math.sin(t * 0.41))

      const heads: [number, number, number][] = [[headX, headY, 1]]
      if (pointerOn) heads.push([pointerX, pointerY, BURNISH])

      for (const [hx, hy, force] of heads) {
        const i0 = Math.max(0, Math.floor((hx - WEAR_RADIUS) / pitch))
        const i1 = Math.min(cols - 1, Math.ceil((hx + WEAR_RADIUS) / pitch))
        const j0 = Math.max(0, Math.floor((hy - WEAR_RADIUS) / pitch))
        const j1 = Math.min(rows - 1, Math.ceil((hy + WEAR_RADIUS) / pitch))
        for (let j = j0; j <= j1; j += 1) {
          for (let i = i0; i <= i1; i += 1) {
            const index = j * cols + i
            if ((depth[index] as number) === 0) continue
            const dx = cellX(i) - hx
            const dy = cellY(j) - hy
            const d2 = dx * dx + dy * dy
            if (d2 > WEAR_RADIUS * WEAR_RADIUS) continue
            const falloff = 1 - Math.sqrt(d2) / WEAR_RADIUS
            const wear = WEAR_RATE * dtMs * force * falloff * falloff * (exposure[index] as number)
            const left = (thick[index] as number) - wear
            if (left > 0) {
              thick[index] = left
              continue
            }
            // Through: the layer below surfaces, and only this cell redraws.
            depth[index] = (depth[index] as number) - 1
            thick[index] = LAYER_THICKNESS
            repaint(index)
          }
        }
      }
    },

    paint() {
      if (!c) return
      const { ctx, layer, width, height, palette } = c
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = 1
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(layer, 0, 0, width, height)
    },

    finish() {
      if (!c) return
      // Run the wear analytically to a worn state, then one paint.
      const rand = seededRandom(0xfade)
      for (let index = 0; index < depth.length; index += 1) {
        const d = depth[index] as number
        if (d === 0) continue
        const worn = Math.floor((exposure[index] as number) * rand() * 2.2)
        depth[index] = Math.max(0, d - Math.min(d, worn))
      }
      paintAll()
      const { ctx, layer, width, height, palette } = c
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(layer, 0, 0, width, height)
    },

    pointerMove(x, y) {
      pointerX = x
      pointerY = y
      pointerOn = true
    },

    pointerLeave() {
      pointerOn = false
    },

    /** A patch: laid over whatever you just dug up, and diggable in its turn. */
    click(x, y) {
      if (!c) return false
      seed = (seed * 1664525 + 1013904223) >>> 0
      const rand = seededRandom(seed)
      const pool = [
        BLOOM_ROLE_INKS.petal[Math.floor(rand() * BLOOM_ROLE_INKS.petal.length)] as number,
        BLOOM_ROLE_INKS.spark[Math.floor(rand() * BLOOM_ROLE_INKS.spark.length)] as number,
        BLOOM_ROLE_INKS.ember[Math.floor(rand() * BLOOM_ROLE_INKS.ember.length)] as number,
      ]
      const short = Math.min(c.width, c.height)
      const touched: number[] = []
      layPatch(
        x,
        y,
        short * (0.05 + rand() * 0.04),
        short * (0.045 + rand() * 0.04),
        (rand() - 0.5) * 1.2,
        pool[Math.floor(rand() * pool.length)] as number,
        rand() * 500,
        (index) => touched.push(index),
      )
      for (const index of touched) repaint(index)
      return touched.length > 0
    },

    cursor() {
      return "crosshair"
    },

    dispose() {
      stack = new Uint8Array(0)
      depth = new Uint8Array(0)
      thick = new Float32Array(0)
      exposure = new Float32Array(0)
      tone = new Float32Array(0)
      fade = new Float32Array(0)
      c = null
    },
  }
}
