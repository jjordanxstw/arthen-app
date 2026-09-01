/**
 * Two canvases, so a field of thousands of dots still runs at 60fps.
 *
 * A dot is only ever drawn twice: once while it presses itself onto the page,
 * and once — permanently — into an off-screen layer the moment it settles.
 * Every frame is then a single blit plus the handful of dots that are still
 * moving: the ones mid-pop and the ones currently twinkling, found through
 * the field's time buckets. Nothing iterates the whole field.
 *
 * Colour comes from the token system; the spark sprite is built as a white
 * luminance mask and tinted through it, so the flare follows the theme.
 *
 * Every dot carries its own ink (`field.ink`), so a bloom is a mosaic rather
 * than a flat plate. Neighbouring dots rarely share a colour, so nothing can
 * be batched as a contiguous run — instead each pass buckets the dots it is
 * about to draw by ink and lays one path per ink. That is a fill per palette
 * entry, a fixed cost, rather than the fill per dot the naive version would
 * cost; and the passes are small to begin with (the settled image lives in
 * the layer, so only the pop, erase and twinkle edges are ever redrawn).
 */

import { BLOOM_INKS, type bloomConfig } from "./config"
import type { DotField } from "./stipple"

const TAU = Math.PI * 2

export interface BloomPalette {
  bg: string
  dot: string
  glow: string
  /** The fabric under the garden, the thread under the cursor, the needle. */
  thread: string
  threadLit: string
  needle: string
  /** One resolved colour per `BLOOM_INKS` entry, same order. */
  inks: string[]
}

export function readPalette(canvas: HTMLCanvasElement): BloomPalette {
  const styles = getComputedStyle(canvas)
  const read = (name: string) => {
    const value = styles.getPropertyValue(name).trim()
    return value === "" ? styles.color : value
  }
  return {
    bg: read("--bloom-bg"),
    dot: read("--bloom-dot"),
    glow: read("--bloom-glow"),
    thread: read("--bloom-thread"),
    threadLit: read("--bloom-thread-lit"),
    needle: read("--bloom-needle"),
    inks: BLOOM_INKS.map(read),
  }
}

/** The ink one dot prints in, falling back to the flat default if unset. */
function inkOf(palette: BloomPalette, ink: number): string {
  return palette.inks[ink] || palette.dot
}

/**
 * Buckets dots [from, to) by ink and hands each group to `cb` — one fill per
 * colour present, whatever order the dots themselves are in.
 *
 * The buckets live at module scope and are drained after every call: this
 * runs a few times per frame on every mounted field, and per-call Map and
 * array churn was the one steady GC feed in the whole loop. Safe because the
 * loop is single-threaded and no callback ever re-enters the bucketing.
 */
const inkBuckets: number[][] = []
const inkUsed: number[] = []

function forEachInk(
  field: DotField,
  from: number,
  to: number,
  cb: (dots: number[], ink: number) => void,
): void {
  if (to <= from) return
  for (let k = from; k < to; k += 1) {
    const ink = field.ink[k] as number
    let bucket = inkBuckets[ink]
    if (!bucket) {
      bucket = []
      inkBuckets[ink] = bucket
    }
    if (bucket.length === 0) inkUsed.push(ink)
    bucket.push(k)
  }
  for (const ink of inkUsed) {
    const dots = inkBuckets[ink] as number[]
    cb(dots, ink)
    dots.length = 0
  }
  inkUsed.length = 0
}

/**
 * The star a dot flares into: a tight halo crossed by four spikes, drawn
 * white and then tinted through its own alpha so the token colour wins.
 */
export function makeSpark(size: number, color: string): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  const c = size / 2

  // A tight core: any wider and neighbouring dots merge into one blown-out
  // blob instead of each reading as its own star.
  const halo = ctx.createRadialGradient(c, c, 0, c, c, c)
  halo.addColorStop(0, "rgba(255,255,255,1)")
  halo.addColorStop(0.07, "rgba(255,255,255,0.5)")
  halo.addColorStop(0.2, "rgba(255,255,255,0.09)")
  halo.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, size, size)

  // The four spikes carry the star read, so they stay thick enough to
  // survive being scaled down to a couple of dozen pixels.
  ctx.globalCompositeOperation = "lighter"
  const spike = ctx.createLinearGradient(0, 0, size, 0)
  spike.addColorStop(0, "rgba(255,255,255,0)")
  spike.addColorStop(0.5, "rgba(255,255,255,0.85)")
  spike.addColorStop(1, "rgba(255,255,255,0)")
  const thin = Math.max(1, size * 0.075)
  ctx.fillStyle = spike
  ctx.fillRect(0, c - thin / 2, size, thin)
  ctx.translate(c, c)
  ctx.rotate(Math.PI / 2)
  ctx.translate(-c, -c)
  ctx.fillRect(0, c - thin / 2, size, thin)

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = "source-in"
  ctx.fillStyle = color
  ctx.fillRect(0, 0, size, size)
  return canvas
}

/** Twinkle scratch, module-scoped for the same zero-churn reason as the ink buckets. */
const litPairs: number[] = []
const litByInk: number[][] = []
const litInks: number[] = []

/** Radius multiplier while a dot lands: overshoots, then settles onto 1. */
function pop(t: number): number {
  const eased = 1 - (1 - t) ** 3
  return eased * (1 + 0.45 * Math.sin(Math.PI * t))
}

/** Writes dots [from, to) into the permanent layer — one path per flower's ink. */
export function stamp(
  layer: CanvasRenderingContext2D,
  field: DotField,
  from: number,
  to: number,
  palette: BloomPalette,
): void {
  forEachInk(field, from, to, (dots, ink) => {
    layer.fillStyle = inkOf(palette, ink)
    layer.beginPath()
    for (const k of dots) {
      const x = field.x[k] as number
      const y = field.y[k] as number
      const r = field.r[k] as number
      layer.moveTo(x + r, y)
      layer.arc(x, y, r, 0, TAU)
    }
    layer.fill()
  })
}

/**
 * Cuts dots [from, to) back out of the permanent layer. Erasing has to punch
 * the layer rather than paint over it — the dot then shrinks away on the live
 * pass, which it cannot do while a full-size copy is still burned underneath.
 */
export function unstamp(
  layer: CanvasRenderingContext2D,
  field: DotField,
  from: number,
  to: number,
): void {
  if (to <= from) return
  layer.save()
  layer.globalCompositeOperation = "destination-out"
  layer.fillStyle = "#000"
  layer.beginPath()
  for (let k = from; k < to; k += 1) {
    const x = field.x[k] as number
    const y = field.y[k] as number
    // A shade wider than the dot, so no antialiased rim is left behind.
    const r = (field.r[k] as number) + 0.75
    layer.moveTo(x + r, y)
    layer.arc(x, y, r, 0, TAU)
  }
  layer.fill()
  layer.restore()
}

/** Dots [from, to) mid-landing: each pressed on at its own moment on `elapsed`. */
export function drawLanding(
  ctx: CanvasRenderingContext2D,
  field: DotField,
  elapsed: number,
  from: number,
  to: number,
  palette: BloomPalette,
  popMs: number,
): void {
  forEachInk(field, from, to, (dots, ink) => {
    ctx.fillStyle = inkOf(palette, ink)
    ctx.beginPath()
    for (const k of dots) {
      const t = Math.min(1, (elapsed - (field.appearAt[k] as number)) / popMs)
      const r = (field.r[k] as number) * pop(t)
      if (r <= 0.01) continue
      const x = field.x[k] as number
      const y = field.y[k] as number
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, TAU)
    }
    ctx.fill()
  })
}

/** Dots [from, to) on their way out, shrinking on the erase clock. */
export function drawLeaving(
  ctx: CanvasRenderingContext2D,
  field: DotField,
  eraseElapsed: number,
  from: number,
  to: number,
  palette: BloomPalette,
  popMs: number,
): void {
  forEachInk(field, from, to, (dots, ink) => {
    ctx.fillStyle = inkOf(palette, ink)
    ctx.beginPath()
    for (const k of dots) {
      const t = Math.min(1, (eraseElapsed - (field.vanishAt[k] as number)) / popMs)
      // Straight back down the way it came in, without the overshoot.
      const r = (field.r[k] as number) * (1 - t) ** 2
      if (r <= 0.01) continue
      const x = field.x[k] as number
      const y = field.y[k] as number
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, TAU)
    }
    ctx.fill()
  })
}

export interface PaintState {
  /** ms since the reveal began. */
  elapsed: number
  /** Monotonic clock, for the twinkle. */
  now: number
  /** Dots already burned into the layer. */
  settled: number
  /** Dots that have started landing. */
  revealed: number
  /** ms into the erase phase; below 0 while the garden is still filling. */
  eraseElapsed: number
  /** Dots from the end that have started leaving — already cut from the layer. */
  erasing: number
  /** …and how many of those are fully gone. */
  cleared: number
  /** Resting frame: the settled image only, no drawing head and no sky. */
  quiet?: boolean
}

export function paint(
  ctx: CanvasRenderingContext2D,
  layer: HTMLCanvasElement,
  field: DotField,
  state: PaintState,
  palette: BloomPalette,
  spark: HTMLCanvasElement | null,
  config: typeof bloomConfig,
  width: number,
  height: number,
  /**
   * Drawn onto the bare ground before the settled dots land on top of it —
   * where the fabric goes, so the embroidery sits over its own cloth rather
   * than under it.
   */
  underlay?: () => void,
): void {
  const { elapsed, settled, revealed, eraseElapsed, erasing, cleared } = state
  ctx.globalCompositeOperation = "source-over"
  ctx.globalAlpha = 1
  // A field with no ground of its own floats over whatever is behind it;
  // only the gate owns an opaque ground.
  if (palette.bg === "transparent") {
    ctx.clearRect(0, 0, width, height)
  } else {
    ctx.fillStyle = palette.bg
    ctx.fillRect(0, 0, width, height)
  }
  if (underlay) {
    underlay()
    ctx.globalCompositeOperation = "source-over"
    ctx.globalAlpha = 1
  }
  ctx.drawImage(layer, 0, 0, width, height)

  // Dots the layer still holds: landed, and not yet cut back out of it.
  const printed = Math.min(settled, field.count - erasing)
  const popMs = Math.max(config.reveal.popMs, 1)

  // ── dots still landing, and dots on their way out — one path per flower ──
  if (revealed > settled) {
    drawLanding(ctx, field, elapsed, settled, revealed, palette, popMs)
  }
  if (erasing > cleared) {
    drawLeaving(
      ctx,
      field,
      eraseElapsed,
      field.count - erasing,
      field.count - cleared,
      palette,
      popMs,
    )
  }

  if (!spark || state.quiet) return
  ctx.globalCompositeOperation = "lighter"

  const drawSpark = (x: number, y: number, size: number, alpha: number) => {
    if (alpha <= 0.01 || size <= 0.5) return
    ctx.globalAlpha = Math.min(1, alpha)
    ctx.drawImage(spark, x - size / 2, y - size / 2, size, size)
  }

  // ── both working edges burn: the ink going down and the ink lifting ──
  const head = Math.max(1, config.reveal.headGlow)
  const glow = (k: number, age: number) =>
    drawSpark(
      field.x[k] as number,
      field.y[k] as number,
      (field.r[k] as number) * config.twinkle.flare * 0.75,
      (1 - age) ** 2,
    )
  for (let k = Math.max(settled, revealed - head); k < revealed; k += 1) {
    glow(k, (revealed - k) / head)
  }
  const lifting = field.count - erasing
  for (let k = lifting; k < Math.min(field.count - cleared, lifting + head); k += 1) {
    glow(k, (k - lifting) / head)
  }

  // ── the sky: every twinkling dot on its own clock ────────────────────
  const tw = config.twinkle
  if (tw.share > 0 && field.slots > 0) {
    const cycle = Math.max(tw.cycleMs, 1)
    const now = ((state.now % cycle) + cycle) % cycle
    const slotMs = cycle / field.slots
    // A flare can only have started within maxFlashMs, so only the buckets
    // covering that window are worth looking at.
    const back = Math.min(field.slots, Math.ceil(field.maxFlashMs / slotMs) + 1)
    const head = Math.floor(now / slotMs)

    // Bucketed by ink as they are found — the swell pass needs them grouped
    // anyway, and grouping here deletes what used to be a second pass and a
    // per-frame Map. `litPairs` keeps the flat list for the star pass.
    for (let n = 0; n <= back; n += 1) {
      const slot = (((head - n) % field.slots) + field.slots) % field.slots
      const from = field.slotStart[slot] as number
      const to = field.slotStart[slot + 1] as number
      for (let i = from; i < to; i += 1) {
        const k = field.slotDots[i] as number
        // Only dots the layer is still holding can twinkle.
        if (k >= printed) continue
        let age = now - (field.flashAt[k] as number)
        if (age < 0) age += cycle
        const span = field.flashMs[k] as number
        if (age < 0 || age >= span) continue
        // Fast attack, slower fall — a star scintillates, it does not pulse.
        const u = age / span
        const ramp = u < 0.3 ? u / 0.3 : 1 - (u - 0.3) / 0.7
        const env = ramp * ramp * (3 - 2 * ramp)
        litPairs.push(k, env)
        const ink = field.ink[k] as number
        let bucket = litByInk[ink]
        if (!bucket) {
          bucket = []
          litByInk[ink] = bucket
        }
        if (bucket.length === 0) litInks.push(ink)
        bucket.push(k, env)
      }
    }

    // Swell, in a few alpha steps so this stays a handful of fills however
    // many dots happen to be lit — grouped by flower first, since the swell
    // is the same printed dot growing, in its own flower's ink, not a flash
    // to white.
    const steps = 4
    for (const ink of litInks) {
      const dots = litByInk[ink] as number[]
      ctx.fillStyle = inkOf(palette, ink)
      for (let step = 0; step < steps; step += 1) {
        ctx.globalAlpha = ((step + 1) / steps) * 0.62
        ctx.beginPath()
        let drew = false
        for (let i = 0; i < dots.length; i += 2) {
          const env = dots[i + 1] as number
          if (Math.min(steps - 1, Math.floor(env * steps)) !== step) continue
          const k = dots[i] as number
          const x = field.x[k] as number
          const y = field.y[k] as number
          const r = (field.r[k] as number) * (1 + (tw.swell - 1) * env)
          ctx.moveTo(x + r, y)
          ctx.arc(x, y, r, 0, TAU)
          drew = true
        }
        if (drew) ctx.fill()
      }
      dots.length = 0
    }
    litInks.length = 0

    // The brightest few also throw the four-point star.
    for (let i = 0; i < litPairs.length; i += 2) {
      const env = litPairs[i + 1] as number
      if (env < tw.starAt) continue
      const k = litPairs[i] as number
      drawSpark(
        field.x[k] as number,
        field.y[k] as number,
        (field.r[k] as number) * tw.flare * env,
        env,
      )
    }
    litPairs.length = 0
  }

  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = "source-over"
}
