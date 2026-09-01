/**
 * The Tape — เทปเจาะรู
 *
 * A punched paper tape with sprocket holes scrolls past a read head, and
 * above it a plotter lays down satin bars and running stitches in the order
 * the tape tells it to. Punch a hole in a lane and you can watch your edit
 * travel toward the head for a beat before the machine obeys it.
 *
 * The Jacquard card is the common ancestor of computing and textile
 * production, and an embroidery machine still runs a byte-stream stitch
 * program today — a Tajima DST file is exactly an op stream. This is the one
 * gate here where the animation IS embroidery's own machine language rather
 * than a process next to it, and it is the one no other kind of brand could
 * put on its front door.
 *
 * Two decisions keep it cheap and legible. The tape is drawn as 1px hairlines
 * and hard square holes, never as halftone — that deletes the dominant
 * per-frame cost and is more on-brand besides; the dot screen stays where it
 * belongs, on the satin the machine stitches. And a hole IS an op rather than
 * a bit of a packed byte, which deletes the encoder, the decoder and the
 * fault path while losing nothing anybody could have read.
 */

import { BLOOM_ROLE_INKS } from "../bloom/config"
import { seededRandom } from "../bloom/species"
import type { GateEffect, GateEffectContext } from "./types"

const LANES = ["COLOR", "JUMP", "SATIN", "TRIM"] as const
type Lane = 0 | 1 | 2 | 3

const ROW_PITCH = { desktop: 22, tablet: 20, mobile: 17 } as const
const LANE_H = 15
/** Rows consumed per second. */
const SPEED = 3
/** Where the read head sits, as a fraction of the width. */
const HEAD_AT = 0.74
const ROWS = 512
const MONO = '"Geist Mono Variable", ui-monospace, monospace'
/** How long one satin block takes to stitch in. */
const SATIN_MS = 620

interface Block {
  x: Float32Array
  y: Float32Array
  size: Float32Array
  ink: string
  bornAt: number
  laid: number
}

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let rowPitch = 22
  let bandY = 0
  let headX = 0
  /** One byte per row, one bit per lane. */
  const punch = new Uint8Array(ROWS)
  let cursor = 0
  let consumed = 0
  let seed = 0x7a9e

  // The plotter.
  let plotX = 0
  let plotY = 0
  let threadInk = "#fff"
  let lastOp = "READY"
  const blocks: Block[] = []
  let hoverRow = -1
  let hoverLane: Lane | 0 = 0
  let hoverOn = false

  const roll = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seededRandom(seed)
  }

  /** A seeded weighted program: mostly satin, punctuated by the rest. */
  const writeProgram = () => {
    const rand = roll()
    for (let r = 0; r < ROWS; r += 1) {
      let bits = 0
      if (rand() < 0.34) bits |= 1 << 2 // SATIN
      if (rand() < 0.09) bits |= 1 << 1 // JUMP
      if (rand() < 0.06) bits |= 1 << 0 // COLOR
      if (rand() < 0.05) bits |= 1 << 3 // TRIM
      punch[r] = bits
    }
  }

  const rowX = (row: number, at: number) => headX + (row - at) * rowPitch
  const laneY = (lane: number) => bandY + lane * LANE_H + LANE_H / 2

  const clearOfPanel = (x: number, y: number) => {
    if (!c) return true
    for (const box of c.keepOut) {
      if (
        x > box.x - 16 &&
        x < box.x + box.width + 16 &&
        y > box.y - 16 &&
        y < box.y + box.height + 16
      ) {
        return false
      }
    }
    return true
  }

  /** One satin bar: a tapered parallelogram of stitches at the plotter. */
  const stitchBlock = (nowMs: number) => {
    if (!c) return
    const rand = roll()
    const w = 26 + rand() * 54
    const h = 9 + rand() * 13
    const slant = (rand() - 0.5) * 0.8
    const step = 3.1
    const xs: number[] = []
    const ys: number[] = []
    const ss: number[] = []
    for (let v = -h / 2; v <= h / 2; v += step) {
      // Tapered: the bar is fuller in the middle, like a real satin stitch.
      const taper = 1 - (Math.abs(v) / (h / 2)) ** 2 * 0.45
      for (let u = -w / 2; u <= w / 2; u += step) {
        const x = plotX + u + v * slant
        const y = plotY + v
        if (x < 6 || y < 6 || x > c.width - 6 || y > c.height - 6) continue
        if (!clearOfPanel(x, y)) continue
        if (Math.abs(u) > (w / 2) * taper) continue
        xs.push(x)
        ys.push(y)
        ss.push(2.1 + rand() * 1.1)
      }
    }
    if (xs.length === 0) return
    blocks.push({
      x: Float32Array.from(xs),
      y: Float32Array.from(ys),
      size: Float32Array.from(ss),
      ink: threadInk,
      bornAt: nowMs,
      laid: 0,
    })
    // The work accumulates, but not forever.
    if (blocks.length > 40) {
      blocks.shift()
      if (c) c.layerCtx.clearRect(0, 0, c.width, c.height)
      for (const b of blocks) b.laid = 0
    }
    plotX += w * 0.62
    // Walk on, but step over the panel rather than through it.
    if (plotX > c.width * 0.3 && plotX < c.width * 0.7) plotX = c.width * 0.7
    if (plotX > c.width * 0.92) plotX = c.width * 0.06
  }

  const runRow = (row: number, nowMs: number) => {
    if (!c) return
    const bits = punch[row % ROWS] as number
    if (bits === 0) return
    const rand = roll()
    if (bits & (1 << 0)) {
      const pool = [...BLOOM_ROLE_INKS.petal, ...BLOOM_ROLE_INKS.ember]
      threadInk = c.palette.inks[pool[Math.floor(rand() * pool.length)] as number] ?? c.palette.dot
      lastOp = "COLOR"
    }
    if (bits & (1 << 1)) {
      // Left margin or right margin — never across the panel.
      plotX = rand() < 0.5 ? c.width * (0.06 + rand() * 0.24) : c.width * (0.7 + rand() * 0.24)
      plotY = c.height * (0.12 + rand() * 0.34)
      lastOp = "JUMP"
    }
    if (bits & (1 << 2)) {
      stitchBlock(nowMs)
      lastOp = "SATIN"
    }
    if (bits & (1 << 3)) {
      lastOp = "TRIM"
    }
  }

  const cellUnder = (x: number, y: number) => {
    if (y < bandY || y > bandY + LANES.length * LANE_H) return null
    const lane = Math.floor((y - bandY) / LANE_H)
    if (lane < 0 || lane >= LANES.length) return null
    const row = Math.round((x - headX) / rowPitch + cursor)
    // Only upstream rows can still be changed — that is the whole point.
    if (row <= Math.ceil(cursor)) return null
    return { row, lane: lane as Lane }
  }

  return {
    build(context) {
      c = context
      rowPitch = ROW_PITCH[context.breakpoint]
      bandY = Math.round(context.height * 0.855)
      headX = Math.round(context.width * HEAD_AT)
      plotX = context.width * 0.08
      plotY = context.height * 0.2
      threadInk = context.palette.inks[BLOOM_ROLE_INKS.pale[1] as number] ?? context.palette.dot
      blocks.length = 0
      cursor = 0
      consumed = 0
      lastOp = "READY"
      writeProgram()
      context.layerCtx.clearRect(0, 0, context.width, context.height)
    },

    step(dtMs, nowMs) {
      if (!c) return
      cursor += (dtMs / 1000) * SPEED
      while (consumed < Math.floor(cursor)) {
        runRow(consumed, nowMs)
        consumed += 1
      }
      // Lay the stitches of any block still going in.
      for (const b of blocks) {
        if (b.laid >= b.x.length) continue
        const want = Math.min(b.x.length, Math.ceil(((nowMs - b.bornAt) / SATIN_MS) * b.x.length))
        while (b.laid < want) {
          const side = b.size[b.laid] as number
          c.layerCtx.fillStyle = b.ink
          c.layerCtx.globalAlpha = 0.9
          c.layerCtx.fillRect(
            (b.x[b.laid] as number) - side / 2,
            (b.y[b.laid] as number) - side / 2,
            side,
            side,
          )
          c.layerCtx.globalAlpha = 1
          b.laid += 1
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

      const bandH = LANES.length * LANE_H
      const first = Math.floor(cursor - headX / rowPitch) - 1
      const last = Math.ceil(cursor + (width - headX) / rowPitch) + 1

      // ── the tape: two hairlines, a sprocket track and the punched holes ──
      ctx.strokeStyle = palette.thread
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, bandY - 7)
      ctx.lineTo(width, bandY - 7)
      ctx.moveTo(0, bandY + bandH + 7)
      ctx.lineTo(width, bandY + bandH + 7)
      ctx.stroke()

      ctx.fillStyle = palette.thread
      for (let row = first; row <= last; row += 1) {
        const x = rowX(row, cursor)
        if (x < -8 || x > width + 8) continue
        // Sprocket holes: the thing that says "this is a tape".
        ctx.fillRect(x - 1, bandY + bandH / 2 - 1, 2, 2)
      }

      ctx.fillStyle = palette.dot
      for (let row = first; row <= last; row += 1) {
        const x = rowX(row, cursor)
        if (x < -8 || x > width + 8) continue
        const bits = punch[((row % ROWS) + ROWS) % ROWS] as number
        if (bits === 0) continue
        // Spent tape is dimmer than tape still to be read.
        ctx.globalAlpha = row < cursor ? 0.28 : 0.85
        for (let lane = 0; lane < LANES.length; lane += 1) {
          if (!(bits & (1 << lane))) continue
          ctx.fillRect(x - 3, laneY(lane) - 3, 6, 6)
        }
      }
      ctx.globalAlpha = 1

      // ── the read head ─────────────────────────────────────────────────
      ctx.strokeStyle = palette.dot
      ctx.beginPath()
      ctx.moveTo(headX + 0.5, bandY - 15)
      ctx.lineTo(headX + 0.5, bandY + bandH + 15)
      ctx.stroke()

      // ── the plotter, and what it is doing ─────────────────────────────
      ctx.fillStyle = threadInk
      ctx.fillRect(plotX - 2, plotY - 8, 4, 16)
      ctx.fillRect(plotX - 6, plotY - 1, 12, 2)

      // ── labels ────────────────────────────────────────────────────────
      ctx.font = `10px ${MONO}`
      ctx.textBaseline = "middle"
      ctx.textAlign = "right"
      ctx.fillStyle = palette.thread
      for (let lane = 0; lane < LANES.length; lane += 1) {
        ctx.fillText(LANES[lane] as string, 62, laneY(lane))
      }
      ctx.textAlign = "left"
      ctx.fillStyle = palette.dot
      ctx.fillText(`> ${lastOp}`, headX + 10, bandY - 26)

      // ── the hole your click would punch ───────────────────────────────
      if (hoverOn && hoverRow >= 0) {
        const x = rowX(hoverRow, cursor)
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(nowMs * 0.007)
        ctx.strokeStyle = palette.threadLit
        ctx.strokeRect(x - 3.5, laneY(hoverLane) - 3.5, 7, 7)
        ctx.globalAlpha = 1
        ctx.fillStyle = palette.threadLit
        ctx.textAlign = "center"
        ctx.fillText(LANES[hoverLane] as string, x, bandY + bandH + 20)
        ctx.textAlign = "left"
      }
    },

    finish() {
      if (!c) return
      // A machine caught mid-instruction: the tape frozen at the head with a
      // few blocks already stitched.
      for (let i = 0; i < 26; i += 1) {
        runRow(consumed, 0)
        consumed += 1
      }
      cursor = consumed
      for (const b of blocks) {
        while (b.laid < b.x.length) {
          const side = b.size[b.laid] as number
          c.layerCtx.fillStyle = b.ink
          c.layerCtx.fillRect(
            (b.x[b.laid] as number) - side / 2,
            (b.y[b.laid] as number) - side / 2,
            side,
            side,
          )
          b.laid += 1
        }
      }
      this.paint(0, 0)
    },

    pointerMove(x, y) {
      const cell = cellUnder(x, y)
      hoverOn = cell !== null
      if (cell) {
        hoverRow = cell.row
        hoverLane = cell.lane
      }
    },

    pointerLeave() {
      hoverOn = false
      hoverRow = -1
    },

    /** Punch a hole, or plug one. Either way the machine finds out later. */
    click(x, y) {
      const cell = cellUnder(x, y)
      if (!cell) return false
      const index = ((cell.row % ROWS) + ROWS) % ROWS
      punch[index] = (punch[index] as number) ^ (1 << cell.lane)
      return true
    },

    cursor() {
      return hoverOn ? "crosshair" : ""
    },

    dispose() {
      blocks.length = 0
      c = null
    },
  }
}
