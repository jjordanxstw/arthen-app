/**
 * The Marker — ผังวางแบบ
 *
 * A bolt of cloth fills the gate selvedge to selvedge, and a chalk head walks
 * the outline of a shirt front onto it, pausing at every notch. A cuff drops
 * into the gap the front left, the efficiency figure ticks, and a ghosted
 * chalk outline of the next piece follows your cursor showing exactly where
 * it would fit.
 *
 * A marker is the document that decides how much fabric a small batch wastes
 * — the piece of paperwork that makes "small-batch, made-to-order" true
 * rather than a slogan, and one almost no customer has ever seen. Three
 * independent concepts in the study converged on this image, which is itself
 * the signal.
 *
 * The geometry is static on purpose. A scrolling roll would cost the baked
 * keep-out, the layer burn and a claim-table rewrite; a fixed cut length
 * keeps every one of them. Occupancy is its own coarse grid, not the dot
 * lattice: a halftone cell claim is a per-dot skip, which would happily draw
 * two pieces overlapping with bites missing out of each. And the efficiency
 * number is a real count over that grid, not a decoration.
 */

import { BLOOM_ROLE_INKS } from "../bloom/config"
import { cutOrder, type Piece, smallOrder } from "./patterns"
import type { GateEffect, GateEffectContext } from "./types"

const CELL = 7
/** How long the chalk takes to walk one outline. */
const TRACE_MS = 900
/** The beat where a candidate placement is shown before it commits. */
const GHOST_MS = 260
const REST_MS = 520
/** Held at the end of a marker before the next cut order is dealt. */
const HOLD_MS = 5200
const MONO = '"Geist Mono Variable", ui-monospace, monospace'

interface Mask {
  w: number
  h: number
  bits: Uint8Array
  count: number
}

interface Placed {
  piece: Piece
  mask: Mask
  ox: number
  oy: number
  flipped: boolean
  /** How far the chalk has walked this outline, 0..1. */
  traced: number
  tracedAt: number
}

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let cols = 0
  let rows = 0
  let occupied = new Uint8Array(0)
  let usable = 0
  let taken = 0
  let scale = 3

  let order: Piece[] = []
  let queue: Piece[] = []
  const placed: Placed[] = []
  let phase: "ghost" | "trace" | "rest" | "hold" = "rest"
  let phaseAt = 0
  let candidate: { mask: Mask; ox: number; oy: number; piece: Piece; flipped: boolean } | null =
    null
  let hovered = -1
  let pointerX = -1
  let pointerY = -1
  let pointerOn = false
  let chalkInk = "#fff"
  let noteInk = "#888"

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

  /** A piece as a grid of occupied cells, at the bolt scale. */
  const maskOf = (piece: Piece, flipped: boolean): Mask => {
    const w = Math.ceil(((piece.halfW * 2 * scale) / CELL) * 1) + 2
    const h = Math.ceil(((piece.halfH * 2 * scale) / CELL) * 1) + 2
    const bits = new Uint8Array(w * h)
    let count = 0
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        // Cell centre back into piece space.
        const px = ((i + 0.5 - w / 2) * CELL) / scale
        const py = ((j + 0.5 - h / 2) * CELL) / scale
        const qx = flipped ? -px : px
        const qy = flipped ? -py : py
        if (inside(piece.poly, qx, qy)) {
          bits[j * w + i] = 1
          count += 1
        }
      }
    }
    return { w, h, bits, count }
  }

  const fits = (mask: Mask, ox: number, oy: number) => {
    if (ox < 0 || oy < 0 || ox + mask.w > cols || oy + mask.h > rows) return false
    for (let j = 0; j < mask.h; j += 1) {
      const row = (oy + j) * cols + ox
      const mrow = j * mask.w
      for (let i = 0; i < mask.w; i += 1) {
        if ((mask.bits[mrow + i] as number) === 1 && (occupied[row + i] as number) === 1) {
          return false
        }
      }
    }
    return true
  }

  const claim = (mask: Mask, ox: number, oy: number) => {
    for (let j = 0; j < mask.h; j += 1) {
      const row = (oy + j) * cols + ox
      const mrow = j * mask.w
      for (let i = 0; i < mask.w; i += 1) {
        if ((mask.bits[mrow + i] as number) === 1) {
          occupied[row + i] = 1
          taken += 1
        }
      }
    }
  }

  /** Bottom-left fit: the classic marker heuristic, and the readable one. */
  const findFit = (piece: Piece) => {
    for (const flipped of [false, true]) {
      const mask = maskOf(piece, flipped)
      let best: { ox: number; oy: number } | null = null
      // Lowest row wins, leftmost within it: the classic bottom-left fill,
      // and the one whose order of decisions is readable as it happens.
      for (let oy = 0; oy + mask.h <= rows; oy += 1) {
        for (let ox = 0; ox + mask.w <= cols; ox += 1) {
          if (!fits(mask, ox, oy)) continue
          best = { ox, oy }
          break
        }
        if (best) break
      }
      if (best) return { mask, ox: best.ox, oy: best.oy, piece, flipped }
    }
    return null
  }

  const nearestFit = (piece: Piece, px: number, py: number) => {
    let best: { mask: Mask; ox: number; oy: number; piece: Piece; flipped: boolean } | null = null
    let bestD = Infinity
    for (const flipped of [false, true]) {
      const mask = maskOf(piece, flipped)
      const wantX = Math.round(px / CELL - mask.w / 2)
      const wantY = Math.round(py / CELL - mask.h / 2)
      for (let oy = Math.max(0, wantY - 14); oy <= Math.min(rows - mask.h, wantY + 14); oy += 1) {
        for (let ox = Math.max(0, wantX - 14); ox <= Math.min(cols - mask.w, wantX + 14); ox += 1) {
          if (!fits(mask, ox, oy)) continue
          const d = (ox - wantX) ** 2 + (oy - wantY) ** 2
          if (d < bestD) {
            bestD = d
            best = { mask, ox, oy, piece, flipped }
          }
        }
      }
    }
    return best
  }

  const commit = (
    fit: { mask: Mask; ox: number; oy: number; piece: Piece; flipped: boolean },
    nowMs: number,
  ) => {
    claim(fit.mask, fit.ox, fit.oy)
    placed.push({ ...fit, traced: 0, tracedAt: nowMs })
  }

  const dealOrder = () => {
    if (!c) return
    order = c.breakpoint === "mobile" ? smallOrder() : cutOrder()
    queue = [...order]
    placed.length = 0
    taken = 0
    occupied = new Uint8Array(cols * rows)
    usable = cols * rows
    // The panel is not cloth: the nester routes around it rather than being
    // trimmed by it.
    for (const box of c.keepOut) {
      const i0 = Math.max(0, Math.floor((box.x - 14) / CELL))
      const i1 = Math.min(cols - 1, Math.ceil((box.x + box.width + 14) / CELL))
      const j0 = Math.max(0, Math.floor((box.y - 14) / CELL))
      const j1 = Math.min(rows - 1, Math.ceil((box.y + box.height + 14) / CELL))
      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          if ((occupied[j * cols + i] as number) === 0) {
            occupied[j * cols + i] = 1
            usable -= 1
          }
        }
      }
    }
    c.layerCtx.clearRect(0, 0, c.width, c.height)
    phase = "rest"
    phaseAt = 0
  }

  const pieceCentre = (p: Placed) => ({
    x: (p.ox + p.mask.w / 2) * CELL,
    y: (p.oy + p.mask.h / 2) * CELL,
  })

  /** Walks the outline into the layer — the chalk head doing its work. */
  const drawOutline = (p: Placed, upto: number) => {
    if (!c) return
    const { x, y } = pieceCentre(p)
    const poly = p.piece.poly
    const n = poly.length / 2
    const last = Math.max(1, Math.floor(n * upto))
    const ctx = c.layerCtx
    ctx.strokeStyle = chalkInk
    ctx.lineWidth = 1
    ctx.globalAlpha = 0.85
    ctx.beginPath()
    for (let i = 0; i < last; i += 1) {
      const sx = (poly[i * 2] as number) * (p.flipped ? -1 : 1) * scale + x
      const sy = (poly[i * 2 + 1] as number) * (p.flipped ? -1 : 1) * scale + y
      if (i === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    }
    if (upto >= 1) ctx.closePath()
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  /** Notches, grainline and the piece name: what makes it a pattern piece. */
  const annotate = (p: Placed) => {
    if (!c) return
    const ctx = c.layerCtx
    const { x, y } = pieceCentre(p)
    const flip = p.flipped ? -1 : 1
    ctx.strokeStyle = chalkInk
    ctx.globalAlpha = 0.75
    ctx.lineWidth = 1
    for (let i = 0; i < p.piece.notches.length; i += 2) {
      const nx = (p.piece.notches[i] as number) * flip * scale + x
      const ny = (p.piece.notches[i + 1] as number) * flip * scale + y
      ctx.beginPath()
      ctx.moveTo(nx - 3, ny - 3)
      ctx.lineTo(nx + 3, ny + 3)
      ctx.moveTo(nx + 3, ny - 3)
      ctx.lineTo(nx - 3, ny + 3)
      ctx.stroke()
    }
    const [gx0, gy0, gx1, gy1] = p.piece.grain
    const ax = gx0 * flip * scale + x
    const ay = gy0 * flip * scale + y
    const bx = gx1 * flip * scale + x
    const by = gy1 * flip * scale + y
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
    const a = Math.atan2(by - ay, bx - ax)
    for (const [tx, ty, dir] of [
      [bx, by, a],
      [ax, ay, a + Math.PI],
    ] as const) {
      ctx.beginPath()
      ctx.moveTo(tx, ty)
      ctx.lineTo(tx - Math.cos(dir - 0.4) * 6, ty - Math.sin(dir - 0.4) * 6)
      ctx.moveTo(tx, ty)
      ctx.lineTo(tx - Math.cos(dir + 0.4) * 6, ty - Math.sin(dir + 0.4) * 6)
      ctx.stroke()
    }
    ctx.globalAlpha = 0.6
    ctx.fillStyle = noteInk
    ctx.font = `9px ${MONO}`
    ctx.textAlign = "center"
    ctx.fillText(p.piece.name, x, y + 4)
    ctx.globalAlpha = 1
    ctx.textAlign = "left"
  }

  const efficiency = () => (usable > 0 ? (taken / usable) * 100 : 0)

  const placedUnder = (x: number, y: number) => {
    for (let i = placed.length - 1; i >= 0; i -= 1) {
      const p = placed[i] as Placed
      const { x: cx, y: cy } = pieceCentre(p)
      const flip = p.flipped ? -1 : 1
      if (inside(p.piece.poly, ((x - cx) / scale) * flip, ((y - cy) / scale) * flip)) return i
    }
    return -1
  }

  return {
    build(context) {
      c = context
      cols = Math.ceil(context.width / CELL)
      rows = Math.ceil(context.height / CELL)
      // A FRONT stands about a third of the bolt: big enough that its notches
      // and grainline are visible, small enough that a whole order fits.
      scale = (context.height * 0.15) / 32.5
      chalkInk = context.palette.inks[BLOOM_ROLE_INKS.pale[2] as number] ?? context.palette.dot
      noteInk = context.palette.thread
      dealOrder()
      phaseAt = performance.now()
    },

    step(_dtMs, nowMs) {
      if (!c) return
      const since = nowMs - phaseAt

      if (phase === "rest" && since > REST_MS) {
        const next = queue[0]
        if (!next) {
          phase = "hold"
          phaseAt = nowMs
          return
        }
        const fit = findFit(next)
        if (!fit) {
          // No room left for this one: it is simply not cut from this length.
          queue.shift()
          phaseAt = nowMs
          return
        }
        candidate = fit
        phase = "ghost"
        phaseAt = nowMs
        return
      }

      if (phase === "ghost" && since > GHOST_MS) {
        if (candidate) {
          queue.shift()
          commit(candidate, nowMs)
          candidate = null
        }
        phase = "trace"
        phaseAt = nowMs
        return
      }

      if (phase === "trace") {
        const p = placed[placed.length - 1]
        if (!p) {
          phase = "rest"
          phaseAt = nowMs
          return
        }
        const t = Math.min(1, since / TRACE_MS)
        if (t > p.traced) {
          drawOutline(p, t)
          p.traced = t
        }
        if (t >= 1) {
          annotate(p)
          phase = "rest"
          phaseAt = nowMs
        }
        return
      }

      if (phase === "hold" && since > HOLD_MS) {
        dealOrder()
        phaseAt = nowMs
      }
    },

    paint(_elapsed, nowMs) {
      if (!c) return
      const { ctx, layer, width, height, palette } = c
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = 1
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)

      // Selvedges: the bolt has edges, and they are what make it a bolt.
      ctx.strokeStyle = palette.thread
      ctx.lineWidth = 1
      ctx.globalAlpha = 0.55
      ctx.beginPath()
      ctx.moveTo(0, 18.5)
      ctx.lineTo(width, 18.5)
      ctx.moveTo(0, height - 18.5)
      ctx.lineTo(width, height - 18.5)
      ctx.stroke()
      ctx.globalAlpha = 1

      ctx.drawImage(layer, 0, 0, width, height)

      // The candidate placement, shown before it commits.
      if (candidate) {
        const cx = (candidate.ox + candidate.mask.w / 2) * CELL
        const cy = (candidate.oy + candidate.mask.h / 2) * CELL
        ctx.strokeStyle = palette.threadLit
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(nowMs * 0.02)
        ctx.beginPath()
        const poly = candidate.piece.poly
        const flip = candidate.flipped ? -1 : 1
        for (let i = 0; i < poly.length; i += 2) {
          const sx = (poly[i] as number) * flip * scale + cx
          const sy = (poly[i + 1] as number) * flip * scale + cy
          if (i === 0) ctx.moveTo(sx, sy)
          else ctx.lineTo(sx, sy)
        }
        ctx.closePath()
        ctx.stroke()
        ctx.globalAlpha = 1
      }

      // The chalk ghost of the next piece, tracking the pointer.
      const next = queue[0]
      if (pointerOn && next && phase !== "hold") {
        const fit = nearestFit(next, pointerX, pointerY)
        ctx.globalAlpha = 0.42
        ctx.strokeStyle = fit ? palette.dot : palette.threadLit
        const cx = fit ? (fit.ox + fit.mask.w / 2) * CELL : pointerX
        const cy = fit ? (fit.oy + fit.mask.h / 2) * CELL : pointerY
        const flip = fit?.flipped ? -1 : 1
        ctx.beginPath()
        for (let i = 0; i < next.poly.length; i += 2) {
          const sx = (next.poly[i] as number) * flip * scale + cx
          const sy = (next.poly[i + 1] as number) * flip * scale + cy
          if (i === 0) ctx.moveTo(sx, sy)
          else ctx.lineTo(sx, sy)
        }
        ctx.closePath()
        ctx.stroke()
        ctx.globalAlpha = 1
      }

      // ── the readout, which is a real count and not a decoration ────────
      ctx.font = `11px ${MONO}`
      ctx.fillStyle = palette.dot
      ctx.textAlign = "left"
      ctx.textBaseline = "alphabetic"
      ctx.fillText(
        `MARKER · ${placed.length}/${order.length} PIECES · ${efficiency().toFixed(1)}% USED`,
        16,
        height - 30,
      )
      if (next) ctx.fillText(`NEXT · ${next.name}`, 16, height - 44)

      // A callout on whatever the pointer is over.
      if (hovered >= 0) {
        const p = placed[hovered]
        if (p) {
          const { x, y } = pieceCentre(p)
          ctx.strokeStyle = palette.dot
          ctx.globalAlpha = 0.8
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + 40, y - 26)
          ctx.lineTo(x + 92, y - 26)
          ctx.stroke()
          ctx.fillStyle = palette.dot
          ctx.fillText(`${p.piece.name} · ${p.flipped ? "180" : "0"}deg`, x + 44, y - 30)
          ctx.globalAlpha = 1
        }
      }
    },

    finish() {
      if (!c) return
      // One finished marker: everything nested, chalked and annotated.
      let guard = 0
      while (queue.length > 0 && guard < 40) {
        guard += 1
        const next = queue[0] as Piece
        const fit = findFit(next)
        queue.shift()
        if (!fit) continue
        commit(fit, 0)
        const p = placed[placed.length - 1] as Placed
        drawOutline(p, 1)
        annotate(p)
        p.traced = 1
      }
      phase = "hold"
      this.paint(0, 0)
    },

    pointerMove(x, y) {
      pointerX = x
      pointerY = y
      pointerOn = true
      hovered = placedUnder(x, y)
    },

    pointerLeave() {
      pointerOn = false
      hovered = -1
    },

    /** Place the next piece yourself: it snaps to the nearest legal fit. */
    click(x, y) {
      const next = queue[0]
      if (!next || phase === "hold") return false
      const fit = nearestFit(next, x, y)
      if (!fit) return false
      queue.shift()
      const nowMs = performance.now()
      commit(fit, nowMs)
      candidate = null
      phase = "trace"
      phaseAt = nowMs
      return true
    },

    cursor() {
      return queue.length > 0 && phase !== "hold" ? "copy" : ""
    },

    dispose() {
      placed.length = 0
      queue = []
      occupied = new Uint8Array(0)
      c = null
    },
  }
}
