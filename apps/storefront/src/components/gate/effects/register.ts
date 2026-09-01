/**
 * Register — ตรงพิมพ์
 *
 * Two plain dot screens lie over the gate and neither of them contains a
 * picture. Screen A is a perfectly regular lattice. Screen B is the same
 * lattice, except that inside a hidden 1-bit mask its sites are displaced by
 * half a pitch — which, on its own, is still a featureless field. The mark
 * exists nowhere on the canvas; it exists only in the agreement between the
 * two screens.
 *
 * Drift the plates apart and you get moiré: broad bands rolling and rotating
 * as the press wanders. Bring them back and, for a moment, a lot number
 * assembles itself out of two blank fields.
 *
 * Why it costs almost nothing: screen A never moves, so it is burned into
 * the layer canvas once and blitted. Only B is redrawn, and it is drawn with
 * plain source-over rather than `lighter` — with equal dot sizes, B's
 * exterior sites land exactly on A's and add no covered area, while B's
 * interior sites at half pitch add a second dot. That is a clean doubling of
 * mean luminance in the exact shape of the letters, it needs no hue trick to
 * be legible, and it keeps the opaque fast path that `lighter` disables.
 */

import { BLOOM_INKS } from "../bloom/config"
import type { GateEffect, GateEffectContext } from "./types"

/** How many sites per screen. Pitch is solved from this, never fixed, so a
 *  4K monitor does not quietly cost four times as much as a laptop. */
const SITES_DESKTOP = 4000
const SITES_COARSE = 2600

/** Live error below this on both axes counts as the null. */
const NULL_ANGLE = 0.34
const NULL_PITCH = 0.09
/** How long the null must be held before the press locks. */
const LOCK_MS = 170
/** How long a resolved impression is shown before the next plate is dealt. */
const HOLD_MS = 2100

const MARKS = ["AR-014", "1 OF 40", "BKK", "LOT 07", "MADE TO ORDER", "SMALL BATCH"]

const MONO = '"Geist Mono Variable", ui-monospace, monospace'

const inkOf = (palette: { inks: string[]; dot: string }, name: string) => {
  const index = BLOOM_INKS.indexOf(name)
  return index >= 0 ? (palette.inks[index] ?? palette.dot) : palette.dot
}

/**
 * A fixed ramp between two inks, resolved once at build. Sampling a canvas
 * per frame would be exact too, but a 1px getImageData every frame is a
 * GPU-to-CPU sync in the middle of the loop for a colour nobody can see
 * sixteen steps of.
 */
const RAMP_STEPS = 16
function bakeRamp(scratch: CanvasRenderingContext2D, from: string, to: string): string[] {
  const canvas = scratch.canvas
  canvas.width = RAMP_STEPS
  canvas.height = 1
  scratch.setTransform(1, 0, 0, 1, 0, 0)
  scratch.globalAlpha = 1
  scratch.fillStyle = from
  scratch.fillRect(0, 0, RAMP_STEPS, 1)
  for (let i = 0; i < RAMP_STEPS; i += 1) {
    scratch.globalAlpha = i / (RAMP_STEPS - 1)
    scratch.fillStyle = to
    scratch.fillRect(i, 0, 1, 1)
  }
  scratch.globalAlpha = 1
  const data = scratch.getImageData(0, 0, RAMP_STEPS, 1).data
  const ramp: string[] = []
  for (let i = 0; i < RAMP_STEPS; i += 1) {
    ramp.push(`rgb(${data[i * 4]} ${data[i * 4 + 1]} ${data[i * 4 + 2]})`)
  }
  return ramp
}

export function create(): GateEffect {
  let c: GateEffectContext | null = null

  // Screen B, in its own plate coordinates, relative to the plate centre.
  let bx = new Float32Array(0)
  let by = new Float32Array(0)
  let bf = new Float32Array(0)
  let pitch = 12
  let side = 6
  let cols = 0
  let rows = 0

  // Live registration error, and where the idle wander has drifted to.
  let angle = 0
  let scale = 0
  let pointerAngle = 0
  let pointerScale = 0
  let pointerOn = false
  let grip = 0

  let holdMs = 0
  let locked = false
  let lockedAt = 0
  let markIndex = 0
  let seedPhase = 0

  const proofs: string[] = []
  let ramp: string[] = []

  /** Bakes screen A into the layer, and screen B's site table for this mark. */
  const layout = () => {
    if (!c) return
    const { width, height, breakpoint, keepOut, layerCtx, palette, scratch } = c
    const budget = breakpoint === "desktop" ? SITES_DESKTOP : SITES_COARSE
    pitch = Math.max(6, Math.sqrt((width * height) / budget))
    side = Math.max(1.5, pitch * 0.3)
    cols = Math.ceil(width / pitch) + 2
    rows = Math.ceil(height / pitch) + 2

    // The panel is a masked-off area of the sheet. Feathered, not punched: a
    // hard rectangle of bare black reads as a bug, a soft one as a resist.
    const pad = pitch * 1.2
    const feather = Math.max(28, pitch * 5)
    const clear = (x: number, y: number) => {
      let mask = 1
      for (const box of keepOut) {
        const ox = Math.abs(x - (box.x + box.width / 2)) - box.width / 2 - pad
        const oy = Math.abs(y - (box.y + box.height / 2)) - box.height / 2 - pad
        const d = Math.hypot(Math.max(0, ox), Math.max(0, oy))
        const t = Math.min(1, Math.max(0, d / feather))
        const eased = t * t * (3 - 2 * t)
        if (eased < mask) mask = eased
        if (mask <= 0.02) return 0
      }
      return mask
    }

    // ── the hidden plate: the mark, rendered once and sampled per site ──
    const mask = scratch.canvas
    mask.width = Math.max(1, Math.round(width))
    mask.height = Math.max(1, Math.round(height))
    scratch.setTransform(1, 0, 0, 1, 0, 0)
    scratch.fillStyle = "#000"
    scratch.fillRect(0, 0, mask.width, mask.height)
    scratch.fillStyle = "#fff"
    scratch.textAlign = "center"
    scratch.textBaseline = "middle"
    const text = MARKS[markIndex % MARKS.length] as string
    // Big enough that a letter is a dozen cells tall; below that the reveal
    // is a smudge rather than a word, whatever the pitch.
    let size = Math.min(height * 0.42, (width * 0.82) / Math.max(4, text.length * 0.62))
    scratch.font = `${Math.round(size)}px ${MONO}`
    const measured = scratch.measureText(text).width
    if (measured > width * 0.86) {
      size *= (width * 0.86) / measured
      scratch.font = `${Math.round(size)}px ${MONO}`
    }
    scratch.fillText(text, mask.width / 2, mask.height / 2)
    const bits = scratch.getImageData(0, 0, mask.width, mask.height).data

    // ── screen A: never moves, so it is burned in and blitted ──────────
    layerCtx.clearRect(0, 0, width, height)
    layerCtx.fillStyle = inkOf(palette, "--bloom-ink-ivory")
    layerCtx.beginPath()
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const x = (i - 1) * pitch + pitch / 2
        const y = (j - 1) * pitch + pitch / 2
        const mask = clear(x, y)
        if (mask <= 0.05) continue
        const s2 = side * mask
        layerCtx.rect(x - s2 / 2, y - s2 / 2, s2, s2)
      }
    }

    layerCtx.fill()

    // ── screen B: the same lattice, displaced half a pitch inside the mark
    const px: number[] = []
    const py: number[] = []
    const pf: number[] = []
    const cx = width / 2
    const cy = height / 2
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const x = (i - 1) * pitch + pitch / 2
        const y = (j - 1) * pitch + pitch / 2
        const fade = clear(x, y)
        if (fade <= 0.05) continue
        const mx = Math.min(mask.width - 1, Math.max(0, Math.round(x)))
        const my = Math.min(mask.height - 1, Math.max(0, Math.round(y)))
        const inside = (bits[(my * mask.width + mx) * 4] as number) > 128
        px.push(x - cx + (inside ? pitch / 2 : 0))
        py.push(y - cy + (inside ? pitch / 2 : 0))
        pf.push(fade)
      }
    }
    bx = Float32Array.from(px)
    by = Float32Array.from(py)
    bf = Float32Array.from(pf)
    // Last, because it repurposes the scratch canvas the mask was read from.
    ramp = bakeRamp(
      scratch,
      inkOf(palette, "--bloom-ink-crimson"),
      inkOf(palette, "--bloom-ink-ivory"),
    )
  }

  const readout = (elapsed: number) => {
    if (!c) return
    const { ctx, palette, width, height } = c
    ctx.save()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.thread
    ctx.font = `11px ${MONO}`
    ctx.textAlign = "left"
    ctx.textBaseline = "alphabetic"
    const line = locked
      ? `LOCKED · ${MARKS[markIndex % MARKS.length]}`
      : `d0 ${Math.abs(angle).toFixed(2)}deg · dp ${Math.abs(scale * pitch).toFixed(2)}px`
    ctx.fillText(line, 16, height - 16)
    if (proofs.length > 0) {
      ctx.textAlign = "right"
      for (let i = 0; i < proofs.length; i += 1) {
        ctx.globalAlpha = 0.28 + 0.5 * (i / Math.max(1, proofs.length - 1))
        ctx.fillText(proofs[i] as string, width - 16, 28 + i * 15)
      }
    }
    // The affordance: the readout says what the pointer is for.
    if (!pointerOn && !locked) {
      ctx.globalAlpha = 0.5
      ctx.textAlign = "left"
      ctx.fillText("MOVE TO REGISTER", 16, height - 32)
    }
    ctx.restore()
    void elapsed
  }

  const targets = (alpha: number) => {
    if (!c || alpha <= 0.01) return
    const { ctx, width, height, palette } = c
    const inset = Math.min(width, height) * 0.09
    const arm = 11
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = palette.dot
    ctx.lineWidth = 1
    for (const [x, y] of [
      [inset, inset],
      [width - inset, inset],
      [inset, height - inset],
      [width - inset, height - inset],
    ] as const) {
      ctx.beginPath()
      ctx.moveTo(x - arm, y)
      ctx.lineTo(x + arm, y)
      ctx.moveTo(x, y - arm)
      ctx.lineTo(x, y + arm)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y, arm * 0.5, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }

  const drawScreens = (nearness: number) => {
    if (!c) return
    const { ctx, layer, width, height, palette, scratch } = c
    ctx.globalCompositeOperation = "source-over"
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.bg
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(layer, 0, 0, width, height)

    // Out of register the second plate reads as a colour fringe; in register
    // it converges on the first and the fringe disappears. Colour means error.
    ctx.fillStyle = ramp[
      Math.min(RAMP_STEPS - 1, Math.max(0, Math.round(nearness * (RAMP_STEPS - 1))))
    ] as string
    void scratch
    const cx = width / 2
    const cy = height / 2
    const rad = (angle * Math.PI) / 180
    const cos = Math.cos(rad) * (1 + scale)
    const sin = Math.sin(rad) * (1 + scale)
    // One path, one fill. Thousands of separate fillRect calls is where this
    // effect spends its whole budget; batching them is the difference
    // between holding 60fps on a throttled machine and not.
    ctx.globalAlpha = 0.42 + 0.58 * nearness
    ctx.beginPath()
    for (let k = 0; k < bx.length; k += 1) {
      const ox = bx[k] as number
      const oy = by[k] as number
      const s2 = side * (bf[k] as number)
      ctx.rect(cx + ox * cos - oy * sin - s2 / 2, cy + ox * sin + oy * cos - s2 / 2, s2, s2)
    }
    ctx.fill()
    ctx.globalAlpha = 1
  }

  return {
    build(context) {
      c = context
      markIndex = 0
      proofs.length = 0
      locked = false
      holdMs = 0
      angle = 0.9
      scale = 0.006
      grip = 0
      layout()
    },

    step(dtMs, nowMs) {
      if (!c) return
      const t = nowMs * 0.001

      if (locked) {
        if (nowMs - lockedAt > HOLD_MS) {
          locked = false
          holdMs = 0
          markIndex += 1
          seedPhase += 1.7
          layout()
        }
        return
      }

      // The press wanders on sums of sines at incommensurate rates, so the
      // orbit never closes and the field never repeats exactly.
      const wanderAngle =
        0.82 * Math.sin(t * 0.31 + seedPhase) +
        0.46 * Math.sin(t * 0.137 + seedPhase * 2.1) +
        0.22 * Math.sin(t * 0.79)
      const wanderScale =
        0.0045 * Math.sin(t * 0.23 + seedPhase * 1.3) + 0.0028 * Math.sin(t * 0.091)

      // The pointer is the adjustment knob: while it is on the gate the
      // wander decays out and the error is yours.
      grip += ((pointerOn ? 1 : 0) - grip) * Math.min(1, dtMs / 260)
      angle = wanderAngle * (1 - grip) + pointerAngle * grip
      scale = wanderScale * (1 - grip) + pointerScale * grip

      if (Math.abs(angle) < NULL_ANGLE && Math.abs(scale * pitch) < NULL_PITCH) {
        holdMs += dtMs
        if (holdMs >= LOCK_MS) {
          locked = true
          lockedAt = nowMs
          angle = 0
          scale = 0
        }
      } else {
        holdMs = 0
      }
    },

    paint(elapsed) {
      if (!c) return
      const off = Math.min(1, Math.abs(angle) / 1.6 + Math.abs(scale * pitch) / 0.6)
      const nearness = locked ? 1 : 1 - off
      drawScreens(nearness)
      targets(locked ? 1 : Math.max(0, (holdMs / LOCK_MS) * 0.7))
      readout(elapsed)
    },

    finish() {
      if (!c) return
      // The best frame this concept has is a perfectly registered proof.
      angle = 0
      scale = 0
      locked = true
      drawScreens(1)
      targets(1)
      readout(0)
    },

    pointerMove(x, y) {
      if (!c) return
      pointerOn = true
      // Absolute mapping, so the null is findable in a second rather than hunted.
      pointerAngle = ((x / c.width) * 2 - 1) * 1.7
      pointerScale = ((y / c.height) * 2 - 1) * 0.012
    },

    pointerLeave() {
      pointerOn = false
    },

    click() {
      if (!locked) return false
      // Pull a proof: an accepted impression joins the column in the margin.
      const mark = MARKS[markIndex % MARKS.length] as string
      if (proofs[proofs.length - 1] !== mark) proofs.push(mark)
      if (proofs.length > 6) proofs.shift()
      return true
    },

    cursor() {
      return locked ? "copy" : ""
    },

    dispose() {
      c = null
      bx = new Float32Array(0)
      by = new Float32Array(0)
    },
  }
}
