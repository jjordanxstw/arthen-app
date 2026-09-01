/**
 * The Wearing — ทรงจำ
 *
 * A shoulder yoke hangs across the top of the gate with two sleeves falling
 * down the left and right margins, breathing on a wind that never repeats.
 * Every few seconds the shoulders square off and the sleeves fill from the
 * armscye down as though someone invisible had stepped into it, then the
 * cloth remembers it is alone and collapses back. No body is ever drawn.
 *
 * A made-to-order label's whole promise is that a garment is waiting for one
 * specific body, and this animates exactly that and nothing else. Skinning
 * the dots to the cloth is also the strongest argument anywhere for keeping
 * the house dot screen: the dots behave as stitches sewn INTO the fabric
 * rather than as a screen effect floating over it, so the embroidery folds
 * when the fabric folds.
 *
 * Two decisions carry it. The crop is yoke-and-sleeves rather than a whole
 * shirt, because a tall centred garment is the same shape in the same place
 * as the centred panel — this way the cloth FRAMES the panel and lives in the
 * two vertical strips a centred panel never occupies, which is also where the
 * room still is on a phone. And the drape is authored from sums of sines
 * rather than solved: about ten flops per dot looks better than a
 * three-iteration constraint solver and removes the drift clamp, the strain
 * limiting and the whole stability problem with it.
 */

import { BLOOM_ROLE_INKS } from "../bloom/config"
import type { GateEffect, GateEffectContext } from "./types"

const PITCH = { desktop: 11, tablet: 10, mobile: 8 } as const
/** Mesh resolution per panel — nodes, not dots. */
const NODES_X = 9
const NODES_Y = 11
/** A body arrives on a Poisson-ish beat, never on a metronome. */
const VISIT_MIN_MS = 6000
const VISIT_MAX_MS = 9500
const ENTER_MS = 1600
const STAY_MS = 900
const LEAVE_MS = 2200
/** How long a touch keeps its colour before the cloth forgets. */
const WARM_MS = 3000

interface Panel {
  /** Rest quad in screen space. */
  x0: number
  y0: number
  x1: number
  y1: number
  /** Node positions, live. */
  nx: Float32Array
  ny: Float32Array
  /** Dots in material coordinates, plus their weave tone. */
  du: Float32Array
  dv: Float32Array
  tone: Float32Array
  ink: Uint8Array
  /** Live screen positions, recomputed each frame. */
  sx: Float32Array
  sy: Float32Array
  ss: Float32Array
  /** Which way the body pushes this panel when it is worn. */
  push: number
  phase: number
  /** How much the panel narrows toward its hem. */
  taper: number
}

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let pitch = 9
  const panels: Panel[] = []
  let visitAt = 0
  let visitFrom = -1e9
  /** Material-space origin of the last touch, and when it happened. */
  let warmPanel = -1
  let warmU = 0
  let warmV = 0
  let warmAt = -1e9
  let inks: string[] = []
  let greyInk = "#888"

  const keepFade = (x: number, y: number) => {
    if (!c) return 1
    let mask = 1
    for (const box of c.keepOut) {
      const ox = Math.abs(x - (box.x + box.width / 2)) - box.width / 2 - 10
      const oy = Math.abs(y - (box.y + box.height / 2)) - box.height / 2 - 10
      const d = Math.hypot(Math.max(0, ox), Math.max(0, oy))
      const t = Math.min(1, Math.max(0, d / 46))
      const eased = t * t * (3 - 2 * t)
      if (eased < mask) mask = eased
    }
    return mask
  }

  const makePanel = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    push: number,
    phase: number,
    taper: number,
  ): Panel | null => {
    if (!c) return null
    const du: number[] = []
    const dv: number[] = []
    const tone: number[] = []
    const ink: number[] = []
    const w = x1 - x0
    const h = y1 - y0
    const petal = BLOOM_ROLE_INKS.petal
    for (let y = y0; y <= y1; y += pitch) {
      for (let x = x0; x <= x1; x += pitch) {
        const fade = keepFade(x, y)
        if (fade < 0.35) continue
        // Weave: two scales, so the cloth has a grain rather than a flat fill.
        const n = Math.sin(x * 0.07) * Math.cos(y * 0.055) * 0.5 + 0.5
        const speck = (Math.sin(x * 1.7 + y * 2.3) * 43758.5453) % 1
        const t = 0.35 + n * 0.4 + Math.abs(speck) * 0.25
        if (t < 0.42) continue
        du.push((x - x0) / w)
        dv.push((y - y0) / h)
        tone.push(t * fade)
        ink.push(petal[Math.floor(Math.abs(speck) * petal.length) % petal.length] as number)
      }
    }
    if (du.length === 0) return null
    const n = du.length
    return {
      x0,
      y0,
      x1,
      y1,
      nx: new Float32Array(NODES_X * NODES_Y),
      ny: new Float32Array(NODES_X * NODES_Y),
      du: Float32Array.from(du),
      dv: Float32Array.from(dv),
      tone: Float32Array.from(tone),
      ink: Uint8Array.from(ink),
      sx: new Float32Array(n),
      sy: new Float32Array(n),
      ss: new Float32Array(n),
      push,
      phase,
      taper,
    }
  }

  /** The drape: authored, not solved. */
  const moveNodes = (p: Panel, t: number, wear: number) => {
    const w = p.x1 - p.x0
    const h = p.y1 - p.y0
    for (let j = 0; j < NODES_Y; j += 1) {
      const v = j / (NODES_Y - 1)
      for (let i = 0; i < NODES_X; i += 1) {
        const u = i / (NODES_X - 1)
        const k = j * NODES_X + i
        // Sway grows toward the hem, and the hem lags the shoulder, which is
        // the whole reason hanging cloth reads as heavy.
        const sway =
          Math.sin(t * 0.6 + p.phase + v * 2.1) * 5.5 +
          Math.sin(t * 0.41 + p.phase * 1.7 + v * 3.3) * 3.2 +
          Math.sin(t * 0.23 + u * 1.9) * 2.1
        const lift = Math.sin(t * 0.5 + p.phase + u * 2.6) * 2.4
        // A body fills the cloth outward from its own centre line, most at
        // the chest and least at the hem.
        const belly = wear * Math.sin(Math.PI * Math.min(1, v * 1.15)) * 26 * p.push
        const square = wear * (1 - v) * 9
        // The sleeve narrows toward the cuff, hanging from its outer seam.
        const widthAt = w * (1 - p.taper * v)
        const anchor = p.push > 0 ? p.x1 - widthAt : p.x0
        p.nx[k] = anchor + u * widthAt + sway * v + belly
        p.ny[k] = p.y0 + v * h + lift * v - square
      }
    }
  }

  /** Skins the dots to the cloth: every dot is a blend of four nodes. */
  const skin = (p: Panel) => {
    const cellW = 1 / (NODES_X - 1)
    const cellH = 1 / (NODES_Y - 1)
    for (let k = 0; k < p.du.length; k += 1) {
      const u = p.du[k] as number
      const v = p.dv[k] as number
      const gi = Math.min(NODES_X - 2, Math.floor(u / cellW))
      const gj = Math.min(NODES_Y - 2, Math.floor(v / cellH))
      const fu = u / cellW - gi
      const fv = v / cellH - gj
      const a = gj * NODES_X + gi
      const b = a + 1
      const d = a + NODES_X
      const e = d + 1
      const x0 = (p.nx[a] as number) + ((p.nx[b] as number) - (p.nx[a] as number)) * fu
      const x1 = (p.nx[d] as number) + ((p.nx[e] as number) - (p.nx[d] as number)) * fu
      const y0 = (p.ny[a] as number) + ((p.ny[b] as number) - (p.ny[a] as number)) * fu
      const y1 = (p.ny[d] as number) + ((p.ny[e] as number) - (p.ny[d] as number)) * fu
      p.sx[k] = x0 + (x1 - x0) * fv
      p.sy[k] = y0 + (y1 - y0) * fv
      // A fold crowds the stitches: the local quad's width sets the dot size.
      const spanX = Math.abs((p.nx[b] as number) - (p.nx[a] as number))
      const squeeze = Math.min(1.5, Math.max(0.5, spanX / ((p.x1 - p.x0) * cellW)))
      p.ss[k] = pitch * 0.46 * (0.5 + (p.tone[k] as number)) * squeeze
    }
  }

  const wearAmount = (nowMs: number) => {
    const since = nowMs - visitFrom
    if (since < 0) return 0
    if (since < ENTER_MS) {
      const t = since / ENTER_MS
      // Ease in with a little overshoot: someone stepping into a garment.
      return 1 - (1 - t) ** 3
    }
    if (since < ENTER_MS + STAY_MS) return 1
    const t = (since - ENTER_MS - STAY_MS) / LEAVE_MS
    if (t >= 1) return 0
    return (1 - t) ** 2
  }

  return {
    build(context) {
      c = context
      pitch = PITCH[context.breakpoint]
      inks = context.palette.inks
      greyInk = context.palette.dot
      panels.length = 0
      const { width, height } = context
      // Yoke across the top, sleeves down the margins the panel never uses.
      const yoke = makePanel(width * 0.14, height * 0.03, width * 0.86, height * 0.17, 0, 0.4, 0.06)
      const left = makePanel(width * 0.02, height * 0.16, width * 0.17, height * 0.86, -1, 1.9, 0.4)
      const right = makePanel(width * 0.83, height * 0.16, width * 0.98, height * 0.86, 1, 3.4, 0.4)
      for (const p of [yoke, left, right]) if (p) panels.push(p)
      visitAt = performance.now() + 2400
      visitFrom = -1e9
    },

    step(_dtMs, nowMs) {
      if (!c) return
      if (nowMs >= visitAt) {
        visitFrom = nowMs
        visitAt =
          nowMs +
          ENTER_MS +
          STAY_MS +
          LEAVE_MS +
          VISIT_MIN_MS +
          Math.random() * (VISIT_MAX_MS - VISIT_MIN_MS)
      }
      const t = nowMs * 0.001
      const wear = wearAmount(nowMs)
      for (const p of panels) {
        moveNodes(p, t, wear)
        skin(p)
      }
    },

    paint(_elapsed, nowMs) {
      if (!c) return
      const { ctx, width, height, palette } = c
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = 1
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)

      // Every dot in one pass, in thread grey: the cloth as it rests.
      ctx.fillStyle = greyInk
      ctx.globalAlpha = 0.34
      ctx.beginPath()
      for (const p of panels) {
        for (let k = 0; k < p.sx.length; k += 1) {
          const s = p.ss[k] as number
          ctx.rect((p.sx[k] as number) - s / 2, (p.sy[k] as number) - s / 2, s, s)
        }
      }
      ctx.fill()
      ctx.globalAlpha = 1

      // …and then only the dots a touch is still warming, in their own ink.
      const warmth = 1 - Math.min(1, (nowMs - warmAt) / WARM_MS)
      if (warmth > 0.02 && warmPanel >= 0) {
        const p = panels[warmPanel]
        if (p) {
          // The wavefront runs in MATERIAL space, so it follows the folds.
          const front = (1 - warmth) * 1.5
          for (let bucket = 0; bucket < 3; bucket += 1) {
            ctx.globalAlpha = warmth * (0.45 + bucket * 0.25)
            ctx.beginPath()
            let drew = false
            for (let k = bucket; k < p.sx.length; k += 3) {
              const d = Math.hypot((p.du[k] as number) - warmU, (p.dv[k] as number) - warmV)
              if (d > front || d < front - 0.42) continue
              ctx.fillStyle = inks[p.ink[k] as number] ?? palette.dot
              const s = (p.ss[k] as number) * 1.15
              ctx.rect((p.sx[k] as number) - s / 2, (p.sy[k] as number) - s / 2, s, s)
              drew = true
            }
            if (drew) ctx.fill()
          }
          ctx.globalAlpha = 1
        }
      }
    },

    finish() {
      if (!c) return
      // One frame of the garment caught mid-wear.
      visitFrom = performance.now() - ENTER_MS
      for (const p of panels) {
        moveNodes(p, 3.1, 1)
        skin(p)
      }
      this.paint(0, performance.now())
    },

    click(x, y) {
      if (!c) return false
      // Find the panel and the material point under the touch.
      let best = -1
      let bestD = Infinity
      let bu = 0
      let bv = 0
      for (let i = 0; i < panels.length; i += 1) {
        const p = panels[i] as Panel
        for (let k = 0; k < p.sx.length; k += 7) {
          const d = ((p.sx[k] as number) - x) ** 2 + ((p.sy[k] as number) - y) ** 2
          if (d < bestD) {
            bestD = d
            best = i
            bu = p.du[k] as number
            bv = p.dv[k] as number
          }
        }
      }
      if (best < 0 || bestD > 90 * 90) return false
      warmPanel = best
      warmU = bu
      warmV = bv
      warmAt = performance.now()
      // Wearing it is the same gesture: the body arrives where you touched.
      visitFrom = warmAt
      visitAt = warmAt + ENTER_MS + STAY_MS + LEAVE_MS + VISIT_MIN_MS
      return true
    },

    cursor() {
      return "pointer"
    },

    dispose() {
      panels.length = 0
      c = null
    },
  }
}
