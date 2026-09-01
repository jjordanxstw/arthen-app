/**
 * Separation — สีแตก
 *
 * A drop of black ink lands on the cloth, sits for a beat, then wicks outward
 * and comes apart: a fast component running ahead as a bright rim, a slower
 * body behind it, and an immobile fraction that never leaves the middle. The
 * fronts are lobed and ragged because the grain under them is not uniform,
 * and no two drops separate the same way because no two sit on the same
 * grain. Older drops dry into pale rings; the frame always holds three ages
 * at once.
 *
 * It resolves the brand rule literally. The site says emphasis comes from
 * contrast and never colour — here colour never arrives on its own terms, it
 * exists only as the decomposition of black. Every coloured cell on the gate
 * was black a moment ago.
 *
 * The cost trick is that a front is SLOW. Washburn wicking decelerates, so a
 * front crosses a new lattice ring only every several frames — which means
 * each cell can be drawn exactly once, at the moment the front reaches it,
 * and burned into the layer forever. Every cell of a drop is sorted by the
 * radius that will reach it at birth (off the frame, in an idle callback), so
 * growth is nothing but advancing an index through that list.
 */

import { BLOOM_ROLE_INKS } from "../bloom/config"
import { seededRandom } from "../bloom/species"
import type { GateEffect, GateEffectContext } from "./types"

const PITCH = { desktop: 5.5, tablet: 5, mobile: 4.5 } as const
/** Drops alive before the sheet is re-stamped from its survivors. */
const MAX_DROPS = 13
const BORN_MIN_MS = 3000
const BORN_MAX_MS = 5200
/** How long a drop takes to reach its full reach. */
const WICK_MS = 7600
/** …and how long after that it dries into a ring. */
const DRY_DELAY_MS = 2600
const DRY_MS = 2600
/** Cells re-stamped per frame while a drop dries. */
const DRY_BATCH = 90

interface Drop {
  cx: number
  cy: number
  reach: number
  bornAt: number
  /** Cell centres, sorted by the front radius that reaches them. */
  x: Float32Array
  y: Float32Array
  at: Float32Array
  wet: Uint8Array
  dry: Uint8Array
  /** How far growth and drying have each got through the list. */
  grown: number
  dried: number
}

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let pitch = 5.5
  let nextBirth = 0
  let seed = 0x51de
  const drops: Drop[] = []
  let swatch: string[] = []
  let THREAD = 0
  let pending = 0

  /** Cheap value noise: the grain that makes a front lobed instead of round. */
  const grainAt = (x: number, y: number, salt: number) => {
    const s = 0.011
    const hash = (i: number, j: number) => {
      const n = Math.sin(i * 127.1 + j * 311.7 + salt) * 43758.5453
      return n - Math.floor(n)
    }
    const fx = x * s
    const fy = y * s
    const i0 = Math.floor(fx)
    const j0 = Math.floor(fy)
    const tx = fx - i0
    const ty = fy - j0
    const ex = tx * tx * (3 - 2 * tx)
    const ey = ty * ty * (3 - 2 * ty)
    const a = hash(i0, j0)
    const b = hash(i0 + 1, j0)
    const d = hash(i0, j0 + 1)
    const e = hash(i0 + 1, j0 + 1)
    return (a + (b - a) * ex) * (1 - ey) + (d + (e - d) * ex) * ey
  }

  const keepOutFade = (x: number, y: number) => {
    if (!c) return 1
    let mask = 1
    for (const box of c.keepOut) {
      const ox = Math.abs(x - (box.x + box.width / 2)) - box.width / 2 - 14
      const oy = Math.abs(y - (box.y + box.height / 2)) - box.height / 2 - 14
      const d = Math.hypot(Math.max(0, ox), Math.max(0, oy))
      const t = Math.min(1, Math.max(0, d / 52))
      const eased = t * t * (3 - 2 * t)
      if (eased < mask) mask = eased
      if (mask <= 0.02) return 0
    }
    return mask
  }

  /**
   * Builds one drop: every cell it will ever reach, sorted by the front
   * radius that reaches it, with its wet and dried inks already decided.
   * Runs in an idle callback — it is real work, but never frame work.
   */
  const makeDrop = (cx: number, cy: number, bornAt: number) => {
    if (!c) return
    seed = (seed * 1664525 + 1013904223) >>> 0
    const rand = seededRandom(seed)
    const salt = rand() * 1000
    const short = Math.min(c.width, c.height)
    const reach = short * (0.05 + rand() * 0.055)

    // One petal family per drop plus a single contrast rim, so a drop reads
    // as one dye coming apart rather than as a spectrum.
    const petal = BLOOM_ROLE_INKS.petal
    const body = petal[Math.floor(rand() * petal.length)] as number
    const rim = BLOOM_ROLE_INKS.spark[Math.floor(rand() * BLOOM_ROLE_INKS.spark.length)] as number
    const pale = BLOOM_ROLE_INKS.pale[Math.floor(rand() * BLOOM_ROLE_INKS.pale.length)] as number

    const span = Math.ceil(reach / pitch) + 2
    const gx0 = Math.round(cx / pitch)
    const gy0 = Math.round(cy / pitch)
    const cells: { x: number; y: number; at: number; wet: number; dry: number }[] = []
    for (let j = -span; j <= span; j += 1) {
      for (let i = -span; i <= span; i += 1) {
        const x = (gx0 + i) * pitch + pitch / 2
        const y = (gy0 + j) * pitch + pitch / 2
        if (x < 0 || y < 0 || x > c.width || y > c.height) continue
        if (keepOutFade(x, y) < 0.5) continue
        const dx = x - cx
        const dy = y - cy
        const d = Math.hypot(dx, dy)
        // Grain modulates how far the liquid gets in this direction: this is
        // the whole reason a front is never a circle.
        const resist = 0.72 + grainAt(x, y, salt) * 0.62
        const effective = d * resist
        if (effective > reach) continue
        const q = effective / reach
        // The immobile fraction never leaves the middle: it stays black.
        if (q < 0.12) continue
        // Density, not just hue, carries the separation. A chromatogram is
        // mostly empty paper with a bright edge — filling the interior is
        // exactly what turns it into an oil slick or a target.
        const roll = rand()
        let wet: number
        let keep: number
        if (q > 0.86) {
          wet = rim
          keep = 0.9
        } else if (q > 0.62) {
          wet = body
          keep = 0.5
        } else {
          wet = roll < 0.22 ? body : THREAD
          keep = 0.18
        }
        if (rand() > keep) continue
        // Drying pulls the dye out to the edge and leaves the middle spent.
        const dryInk = q > 0.86 ? pale : q > 0.72 ? rim : THREAD
        cells.push({ x, y, at: effective, wet, dry: dryInk })
      }
    }
    if (cells.length === 0) return
    cells.sort((a, b) => a.at - b.at)

    const n = cells.length
    const drop: Drop = {
      cx,
      cy,
      reach,
      bornAt,
      x: new Float32Array(n),
      y: new Float32Array(n),
      at: new Float32Array(n),
      wet: new Uint8Array(n),
      dry: new Uint8Array(n),
      grown: 0,
      dried: 0,
    }
    for (let k = 0; k < n; k += 1) {
      const cell = cells[k] as (typeof cells)[number]
      drop.x[k] = cell.x
      drop.y[k] = cell.y
      drop.at[k] = cell.at
      drop.wet[k] = cell.wet
      drop.dry[k] = cell.dry
    }
    drops.push(drop)
    if (drops.length > MAX_DROPS) restamp()
  }

  const queueDrop = (cx: number, cy: number, bornAt: number) => {
    pending += 1
    const land = () => {
      pending -= 1
      if (!c) return
      makeDrop(cx, cy, bornAt)
    }
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(land, { timeout: 140 })
    } else {
      window.setTimeout(land, 1)
    }
  }

  const paintCell = (x: number, y: number, ci: number) => {
    if (!c) return
    c.layerCtx.fillStyle = swatch[ci] ?? "#fff"
    c.layerCtx.fillRect(x - pitch / 2, y - pitch / 2, pitch, pitch)
  }

  /** Clears the sheet and re-lays the survivors in whatever state they are in. */
  const restamp = () => {
    if (!c) return
    while (drops.length > MAX_DROPS) drops.shift()
    c.layerCtx.clearRect(0, 0, c.width, c.height)
    for (const drop of drops) {
      for (let k = 0; k < drop.grown; k += 1) {
        const dried = k < drop.dried
        paintCell(
          drop.x[k] as number,
          drop.y[k] as number,
          (dried ? drop.dry[k] : drop.wet[k]) as number,
        )
      }
    }
  }

  const seedSheet = (nowMs: number) => {
    if (!c) return
    // Start with a sheet that already has a history, so the first frame is
    // not an empty screen waiting for something to happen.
    const rand = seededRandom(0xc10f)
    for (let i = 0; i < 5; i += 1) {
      const x = c.width * (0.08 + rand() * 0.84)
      const y = c.height * (0.08 + rand() * 0.84)
      if (keepOutFade(x, y) < 0.6) continue
      makeDrop(x, y, nowMs - 3000 - rand() * 16000)
    }
    nextBirth = nowMs + BORN_MIN_MS
  }

  return {
    build(context) {
      c = context
      pitch = PITCH[context.breakpoint]
      swatch = [...context.palette.inks, context.palette.thread]
      THREAD = swatch.length - 1
      drops.length = 0
      pending = 0
      context.layerCtx.clearRect(0, 0, context.width, context.height)
      seedSheet(performance.now())
      restamp()
    },

    step(_dtMs, nowMs) {
      if (!c) return

      if (nowMs >= nextBirth && drops.length + pending < MAX_DROPS) {
        seed = (seed * 1664525 + 1013904223) >>> 0
        const rand = seededRandom(seed)
        const x = c.width * (0.06 + rand() * 0.88)
        const y = c.height * (0.06 + rand() * 0.88)
        if (keepOutFade(x, y) > 0.6) queueDrop(x, y, nowMs)
        nextBirth = nowMs + BORN_MIN_MS + rand() * (BORN_MAX_MS - BORN_MIN_MS)
      }

      for (const drop of drops) {
        const age = nowMs - drop.bornAt
        if (drop.grown < drop.x.length && age > 0) {
          // Washburn: the front decelerates, which is what makes drawing
          // once per cell affordable.
          const front = drop.reach * Math.sqrt(Math.min(1, age / WICK_MS))
          while (drop.grown < drop.at.length && (drop.at[drop.grown] as number) <= front) {
            paintCell(
              drop.x[drop.grown] as number,
              drop.y[drop.grown] as number,
              drop.wet[drop.grown] as number,
            )
            drop.grown += 1
          }
        }
        if (drop.grown >= drop.x.length && drop.dried < drop.x.length) {
          const dryAge = age - WICK_MS - DRY_DELAY_MS
          if (dryAge > 0) {
            const want = Math.min(drop.x.length, Math.ceil((dryAge / DRY_MS) * drop.x.length))
            let budget = DRY_BATCH
            while (drop.dried < want && budget > 0) {
              paintCell(
                drop.x[drop.dried] as number,
                drop.y[drop.dried] as number,
                drop.dry[drop.dried] as number,
              )
              drop.dried += 1
              budget -= 1
            }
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
      // Every drop taken to its dried end state, in one pass.
      for (const drop of drops) {
        drop.grown = drop.x.length
        drop.dried = drop.x.length
      }
      restamp()
      const { ctx, layer, width, height, palette } = c
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(layer, 0, 0, width, height)
    },

    click(x, y) {
      if (!c || keepOutFade(x, y) < 0.6) return false
      if (drops.length + pending >= MAX_DROPS) restamp()
      queueDrop(x, y, performance.now())
      return true
    },

    cursor() {
      return "cell"
    },

    dispose() {
      drops.length = 0
      c = null
    },
  }
}
