/**
 * The Burn Test — ทดสอบเส้นใย
 *
 * Four undyed cloth swatches hang on a black specimen board. A hairline flame
 * drifts in on its own, touches one, and the swatch burns exactly the way
 * that fibre really burns: cotton races and flares white-hot, polyester
 * shrinks away from the flame and melts into one hard bead, wool crawls and
 * puts itself out. Then a mono label prints beside the ash.
 *
 * A burn test is how textile people identify an unlabelled fibre. Running one
 * in public is quality control performed by a small-batch label — the least
 * fakeable claim there is to knowing what your cloth is. It also makes the
 * strongest colour argument on the list: the board rests in grey and ivory
 * because the swatches are UNDYED, and colour exists only inside combustion,
 * returning to grey as ash.
 *
 * The cost trick, as everywhere here: cells are sorted once by their position
 * along the burn axis, so the front is an index advancing through a list.
 * Cloth ahead of the front and ash behind it both live in the burned layer;
 * only the thin hot band is ever drawn live.
 */

import { BLOOM_ROLE_INKS } from "../bloom/config"
import { seededRandom } from "../bloom/species"
import type { GateEffect, GateEffectContext } from "./types"

const PITCH = { desktop: 5, tablet: 4.5, mobile: 4 } as const
/** The hot band, as a fraction of the swatch. Everything else is settled. */
const FRONT = 0.16
const IDLE_MIN_MS = 4200
const IDLE_MAX_MS = 7000
const LABEL_MS = 900

type Fibre = "cotton" | "polyester" | "wool" | "linen"

interface Recipe {
  /** How long the whole swatch takes to go, ms. */
  burnMs: number
  /** Where it stops: wool puts itself out. */
  reach: number
  /** Does the cloth leave ash, or pull into a bead? */
  melts: boolean
  labelTh: string
  labelEn: string
  family: string
}

const RECIPES: Record<Fibre, Recipe> = {
  cotton: {
    burnMs: 1250,
    reach: 1,
    melts: false,
    labelTh: "ฝ้าย",
    labelEn: "cotton",
    family: "cellulose",
  },
  linen: {
    burnMs: 1750,
    reach: 1,
    melts: false,
    labelTh: "ลินิน",
    labelEn: "linen",
    family: "cellulose",
  },
  polyester: {
    burnMs: 2300,
    reach: 1,
    melts: true,
    labelTh: "โพลีเอสเตอร์",
    labelEn: "polyester",
    family: "thermoplastic",
  },
  wool: {
    burnMs: 3400,
    reach: 0.62,
    melts: false,
    labelTh: "ขนแกะ",
    labelEn: "wool",
    family: "protein",
  },
}

const MONO = '"Geist Mono Variable", ui-monospace, monospace'

interface Swatch {
  cx: number
  cy: number
  fibre: Fibre
  /** Cells, sorted along the burn axis. */
  x: Float32Array
  y: Float32Array
  size: Float32Array
  /** Cloth ahead of the front, ash behind it. */
  burned: number
  state: "cloth" | "burning" | "done"
  litAt: number
  /** Where the flame entered, in gate coordinates. */
  ax: number
  ay: number
  bead: number
}

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let pitch = 5
  let seed = 0xb0f1
  const swatches: Swatch[] = []
  let nextStrike = 0
  let flameX = 0
  let flameY = 0
  let target = -1
  let hovered = -1
  let clothInk = "#fff"
  let ashInk = "#888"
  let emberInks: string[] = []

  const roll = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seededRandom(seed)
  }

  const noise = (x: number, y: number, salt: number) => {
    const n = Math.sin(x * 12.9898 + y * 78.233 + salt) * 43758.5453
    return n - Math.floor(n)
  }

  const smooth = (x: number, y: number, salt: number, scale: number) => {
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

  const clearOfPanel = (x: number, y: number, pad: number) => {
    if (!c) return true
    for (const box of c.keepOut) {
      if (
        x > box.x - pad &&
        x < box.x + box.width + pad &&
        y > box.y - pad &&
        y < box.y + box.height + pad
      ) {
        return false
      }
    }
    return true
  }

  /** One swatch: a frayed rectangle of cloth, screened into dots and sorted
   *  along the axis the flame will travel. */
  const makeSwatch = (cx: number, cy: number, half: number, fibre: Fibre): Swatch | null => {
    if (!c) return null
    const rand = roll()
    const salt = rand() * 900
    const halfW = half * (0.78 + rand() * 0.2)
    const halfH = half
    // The flame always enters from an edge, so the front sweeps across.
    const angle = rand() * Math.PI * 2
    const dirX = Math.cos(angle)
    const dirY = Math.sin(angle)

    const cells: { x: number; y: number; size: number; along: number }[] = []
    const span = Math.max(halfW, halfH) + pitch * 2
    for (let y = cy - span; y <= cy + span; y += pitch) {
      for (let x = cx - span; x <= cx + span; x += pitch) {
        if (x < 0 || y < 0 || x > c.width || y > c.height) continue
        if (!clearOfPanel(x, y, 10)) continue
        // A frayed edge: the boundary is eaten into by noise, so a swatch
        // reads as cut cloth rather than as a rectangle.
        const fray = (smooth(x, y, salt, 0.09) - 0.5) * 0.3
        const u = Math.abs(x - cx) / (halfW * (1 + fray))
        const v = Math.abs(y - cy) / (halfH * (1 - fray))
        if (Math.max(u, v) > 1) continue
        // Weave tone: this is what makes undyed cloth read as cloth.
        const tone = 0.35 + smooth(x, y, salt + 40, 0.22) * 0.45 + noise(x, y, 3) * 0.2
        if (tone < 0.34) continue
        cells.push({
          x,
          y,
          size: pitch * (0.3 + tone * 0.52),
          along: (x - cx) * dirX + (y - cy) * dirY,
        })
      }
    }
    if (cells.length < 40) return null
    cells.sort((a, b) => a.along - b.along)

    const n = cells.length
    const swatch: Swatch = {
      cx,
      cy,
      fibre,
      x: new Float32Array(n),
      y: new Float32Array(n),
      size: new Float32Array(n),
      burned: 0,
      state: "cloth",
      litAt: 0,
      ax: cx - dirX * (halfW + 22),
      ay: cy - dirY * (halfH + 22),
      bead: 0,
    }
    for (let k = 0; k < n; k += 1) {
      const cell = cells[k] as (typeof cells)[number]
      swatch.x[k] = cell.x
      swatch.y[k] = cell.y
      swatch.size[k] = cell.size
    }
    return swatch
  }

  const paintCell = (s: Swatch, k: number, ink: string, alpha: number) => {
    if (!c) return
    const side = s.size[k] as number
    c.layerCtx.globalAlpha = alpha
    c.layerCtx.fillStyle = ink
    c.layerCtx.fillRect((s.x[k] as number) - side / 2, (s.y[k] as number) - side / 2, side, side)
    c.layerCtx.globalAlpha = 1
  }

  const clearCell = (s: Swatch, k: number) => {
    if (!c) return
    const side = (s.size[k] as number) + 2
    c.layerCtx.clearRect((s.x[k] as number) - side / 2, (s.y[k] as number) - side / 2, side, side)
  }

  const layBoard = () => {
    if (!c) return
    swatches.length = 0
    c.layerCtx.clearRect(0, 0, c.width, c.height)
    const rand = roll()
    const fibres: Fibre[] = ["cotton", "polyester", "wool", "linen"]
    // Shuffle so the board is never the same two visits running.
    for (let i = fibres.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1))
      const swap = fibres[i] as Fibre
      fibres[i] = fibres[j] as Fibre
      fibres[j] = swap
    }
    const half = Math.min(c.width, c.height) * 0.115
    const spots = [
      [c.width * 0.17, c.height * 0.26],
      [c.width * 0.17, c.height * 0.72],
      [c.width * 0.83, c.height * 0.26],
      [c.width * 0.83, c.height * 0.72],
    ] as const
    for (let i = 0; i < spots.length; i += 1) {
      const spot = spots[i] as readonly [number, number]
      const swatch = makeSwatch(spot[0], spot[1], half, fibres[i] as Fibre)
      if (!swatch) continue
      swatches.push(swatch)
      for (let k = 0; k < swatch.x.length; k += 1) paintCell(swatch, k, clothInk, 0.62)
    }
    if (swatches.length > 0) {
      flameX = (swatches[0] as Swatch).ax
      flameY = (swatches[0] as Swatch).ay
    }
  }

  const pickTarget = () => {
    const cloth = swatches.map((s, i) => (s.state === "cloth" ? i : -1)).filter((i) => i >= 0)
    if (cloth.length === 0) return -1
    const rand = roll()
    return cloth[Math.floor(rand() * cloth.length)] as number
  }

  const light = (index: number, nowMs: number) => {
    const s = swatches[index]
    if (s?.state !== "cloth") return
    s.state = "burning"
    s.litAt = nowMs
  }

  const swatchUnder = (x: number, y: number) => {
    for (let i = 0; i < swatches.length; i += 1) {
      const s = swatches[i] as Swatch
      const half = Math.min(c?.width ?? 0, c?.height ?? 0) * 0.13
      if (Math.abs(x - s.cx) < half && Math.abs(y - s.cy) < half) return i
    }
    return -1
  }

  return {
    build(context) {
      c = context
      pitch = PITCH[context.breakpoint]
      clothInk = context.palette.inks[BLOOM_ROLE_INKS.pale[1] as number] ?? context.palette.dot
      ashInk = context.palette.thread
      emberInks = BLOOM_ROLE_INKS.ember.map((i) => context.palette.inks[i] ?? context.palette.glow)
      layBoard()
      nextStrike = performance.now() + 1200
    },

    step(_dtMs, nowMs) {
      if (!c) return

      if (target < 0 && nowMs >= nextStrike) {
        target = pickTarget()
        if (target < 0) {
          layBoard()
          nextStrike = nowMs + 1400
        }
      }

      if (target >= 0) {
        const s = swatches[target] as Swatch
        // The flame drifts in with visible intent, aiming before it arrives.
        const wantX = s.state === "burning" ? s.cx : s.ax
        const wantY = s.state === "burning" ? s.cy : s.ay
        flameX += (wantX - flameX) * 0.045
        flameY += (wantY - flameY) * 0.045
        if (s.state === "cloth" && Math.hypot(flameX - s.ax, flameY - s.ay) < 18) {
          light(target, nowMs)
        }
        if (s.state === "burning") {
          const recipe = RECIPES[s.fibre]
          const t = Math.min(1, (nowMs - s.litAt) / recipe.burnMs)
          const want = Math.floor(s.x.length * recipe.reach * t)
          while (s.burned < want) {
            if (recipe.melts) {
              // Polyester does not leave ash: it withdraws and beads up.
              clearCell(s, s.burned)
              s.bead += 1
            } else {
              paintCell(s, s.burned, ashInk, 0.26)
            }
            s.burned += 1
          }
          if (t >= 1) {
            s.state = "done"
            target = -1
            nextStrike = nowMs + IDLE_MIN_MS + Math.random() * (IDLE_MAX_MS - IDLE_MIN_MS)
          }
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

      // ── the hot band: the only colour anywhere on this gate ────────────
      for (const s of swatches) {
        if (s.state !== "burning") continue
        const band = Math.max(12, Math.floor(s.x.length * FRONT))
        const from = Math.max(0, s.burned - band)
        for (let step = 0; step < 3; step += 1) {
          ctx.fillStyle = emberInks[2 - step] ?? palette.glow
          ctx.globalAlpha = 0.35 + step * 0.3
          ctx.beginPath()
          const lo = from + Math.floor((band * step) / 3)
          const hi = from + Math.floor((band * (step + 1)) / 3)
          for (let k = lo; k < Math.min(hi, s.burned); k += 1) {
            const side = (s.size[k] as number) * (1 + step * 0.3)
            ctx.rect((s.x[k] as number) - side / 2, (s.y[k] as number) - side / 2, side, side)
          }
          ctx.fill()
        }
        ctx.globalAlpha = 1
        if (RECIPES[s.fibre].melts && s.bead > 0) {
          // The bead: one hard drop of melted fibre, growing as the cloth goes.
          ctx.fillStyle = palette.dot
          ctx.beginPath()
          ctx.arc(s.cx, s.cy, Math.min(9, Math.sqrt(s.bead) * 0.5), 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // ── the flame itself ───────────────────────────────────────────────
      if (target >= 0) {
        ctx.fillStyle = emberInks[0] ?? palette.glow
        ctx.beginPath()
        ctx.moveTo(flameX, flameY - 9)
        ctx.lineTo(flameX + 3, flameY)
        ctx.lineTo(flameX, flameY + 4)
        ctx.lineTo(flameX - 3, flameY)
        ctx.closePath()
        ctx.fill()
      }

      // ── hover pre-heats, which is the whole invitation ─────────────────
      if (hovered >= 0) {
        const s = swatches[hovered] as Swatch
        if (s && s.state === "cloth") {
          ctx.globalAlpha = 0.5 + 0.2 * Math.sin(nowMs * 0.006)
          ctx.fillStyle = emberInks[0] ?? palette.glow
          ctx.beginPath()
          for (let k = 0; k < s.x.length; k += 7) {
            const side = s.size[k] as number
            ctx.rect((s.x[k] as number) - side / 2, (s.y[k] as number) - side / 2, side, side)
          }
          ctx.fill()
          ctx.globalAlpha = 1
        }
      }

      // ── labels ────────────────────────────────────────────────────────
      ctx.font = `11px ${MONO}`
      ctx.textAlign = "center"
      ctx.textBaseline = "top"
      for (const s of swatches) {
        if (s.state !== "done") continue
        const recipe = RECIPES[s.fibre]
        const age = nowMs - (s.litAt + recipe.burnMs)
        ctx.globalAlpha = Math.min(1, age / LABEL_MS)
        ctx.fillStyle = palette.thread
        const half = Math.min(width, height) * 0.115
        ctx.fillText(
          `${recipe.labelTh} · ${recipe.labelEn} · ${recipe.family}`,
          s.cx,
          s.cy + half + 14,
        )
      }
      ctx.globalAlpha = 1
      ctx.textAlign = "left"
    },

    finish() {
      if (!c) return
      // A finished board: two burnt, one melted, one untouched.
      for (let i = 0; i < swatches.length; i += 1) {
        const s = swatches[i] as Swatch
        if (i === swatches.length - 1) continue
        const recipe = RECIPES[s.fibre]
        const want = Math.floor(s.x.length * recipe.reach)
        while (s.burned < want) {
          if (recipe.melts) {
            clearCell(s, s.burned)
            s.bead += 1
          } else {
            paintCell(s, s.burned, ashInk, 0.26)
          }
          s.burned += 1
        }
        s.state = "done"
        s.litAt = -100000
      }
      target = -1
      this.paint(0, 0)
    },

    pointerMove(x, y) {
      hovered = swatchUnder(x, y)
    },

    pointerLeave() {
      hovered = -1
    },

    click(x, y) {
      const index = swatchUnder(x, y)
      if (index < 0) return false
      const s = swatches[index]
      if (s?.state !== "cloth") return false
      target = index
      flameX = s.ax
      flameY = s.ay
      light(index, performance.now())
      return true
    },

    cursor() {
      return hovered >= 0 && swatches[hovered]?.state === "cloth" ? "crosshair" : ""
    },

    dispose() {
      swatches.length = 0
      c = null
    },
  }
}
