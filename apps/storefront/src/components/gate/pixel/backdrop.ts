/**
 * What a backdrop is, and the machine that runs one.
 *
 * A backdrop owns a room: where the camera goes, what lights it, what is in
 * it and what moves. Everything else — the pixel grid, the palette snap, the
 * film grain, the throttle, the freeze harness, carrying the loop across a
 * rebuild — is the same whichever room is mounted, and lives here.
 *
 * Each frame: the backdrop's camera gives an eye and an aim, the panel's
 * measured boxes give the lens shift that keeps the picture clear of the menu,
 * the clock gives the room its state, and the room is built as triangles in
 * metres. Those go through the software rasteriser in `gfx/render.ts`, which
 * shades them straight onto the palette; the frame is then faded at the edge
 * the menu sits over, grained, snapped and stamped onto the surface's canvas
 * with nearest-neighbour scaling — every coarse pixel an exact integer block
 * of device pixels. The surface keeps calling `paint` at its own rAF rate; we
 * render at the preset's cadence and let the canvas hold the last frame in
 * between, so the surface's watchdog counts its own frames and the throttle
 * never trips it.
 *
 * No WebGL anywhere: a 2D context is all it takes, so the page's one shader
 * slot stays free for the photographs.
 */

import type { GateEffect, GateEffectContext, GateEffectOptions } from "../effects/types"
import type { Box } from "../surface-config"
import { type Framing, resolveFraming } from "./framing"
import type { Mesh } from "./gfx/mesh"
import {
  clearTarget,
  createTarget,
  type DrawOptions,
  draw,
  type Frame,
  resolveFrame,
  type Target,
} from "./gfx/render"
import { type PixelGrid, resolveGrid } from "./grid"
import { LOOP_MS, LOOP_SECONDS, phaseAt } from "./loop"
import {
  buildGrain,
  buildSnapLut,
  DEFAULT_PALETTE_MODE,
  fadeColumns,
  hexToRgb255,
  MONO_FALLBACK,
  type Rgb255,
  readTokenRgb,
  rgbToCss,
  type SnapLut,
  SWATCHES,
  type Swatch,
  snapColor,
  snapMono,
  toRgb255,
} from "./palette"
import { PRESETS, type QualityPreset } from "./presets"
import type { Vec3 } from "./vec"

export interface CameraPose {
  readonly eye: Vec3
  readonly target: Vec3
}

/** The least a room's per-frame state has to carry. */
export interface BackdropState {
  readonly grainFrame: number
}

/**
 * Where the menu panel is, in the pixel grid's own units: its centre and its
 * size in coarse pixels, and the grid it sits in. Measured off the live DOM
 * on every build, so it follows the panel through any reflow.
 */
export interface PanelRect {
  readonly cx: number
  readonly cy: number
  readonly width: number
  readonly height: number
  readonly cols: number
  readonly rows: number
}

/**
 * A camera worked out from the panel rather than from the clock: the pose,
 * plus the lens shift that lands its aim on a given pixel. A room that holds
 * the menu *inside* something it draws — a mirror, a screen — answers with
 * one of these, and the shot is then fixed for as long as the panel is.
 */
export interface AnchoredCamera {
  readonly pose: CameraPose
  readonly shiftX: number
  readonly shiftY: number
  /** A lens for this fit, degrees; the room's own when omitted. */
  readonly fov?: number
}

/**
 * A room the gate can mount.
 *
 * `stateAt` and `build` are declared as methods on purpose: TypeScript checks
 * method parameters bivariantly, which is what lets a `Backdrop<StudioState>`
 * be handed to code that only knows about `Backdrop` without the state type
 * escaping into this file.
 */
export interface Backdrop<S extends BackdropState = BackdropState> {
  readonly id: string
  /** Vertical field of view, degrees. */
  readonly fov: number
  /** The second `finish()` paints for reduced motion and the watchdog. */
  readonly still: number
  /** Lights and fog — everything the rasteriser needs that is not geometry. */
  readonly draw: DrawOptions
  /**
   * How dark the edge the menu sits over is pushed, 0..1. It only applies
   * where the panel is actually at the edge; a centred layout gets none.
   */
  readonly edgeShade: number
  /** The palette this room paints with — what its pixels are snapped against. */
  readonly tones: readonly Swatch[]
  cameraAt(seconds: number): CameraPose
  /** The same shot, framed for a narrow screen. `weight` is the framing's reach. */
  forLayout(pose: CameraPose, weight: number): CameraPose
  stateAt(seconds: number): S
  build(state: S, frame: Frame): readonly Mesh[]
  /** Lights may move with the room; called after `stateAt`, before `build`. */
  lightsFor?(state: S): DrawOptions
  /**
   * Fit the shot to the panel: the room builds something around the menu and
   * wants it to land exactly there. Called on every build with the panel's
   * measured rect; the answer replaces `cameraAt`/`forLayout` and the lens
   * shift for every frame until the next build. When the panel cannot be
   * measured the room is asked nothing and the clock's camera applies.
   */
  anchor?(panel: PanelRect): AnchoredCamera
}

/**
 * How far across the frame the shadow at the menu's edge reaches, and how
 * dark it gets at the very edge. A quarter of the width is roughly what the
 * panel covers; the fade runs a little past it so there is no visible end.
 */
const EDGE_REACH = 0.42

function edgeFactors(width: number, strength: number): Float32Array | undefined {
  if (strength <= 0) return undefined
  const factors = new Float32Array(width)
  for (let x = 0; x < width; x++) {
    const t = Math.min(1, x / (width * EDGE_REACH))
    const eased = t * t * (3 - 2 * t)
    factors[x] = 1 - strength * (1 - eased)
  }
  return factors
}

/**
 * The panel's rows as one rect in grid pixels, or nothing if there are none.
 * The rows are measured in CSS px; the grid is `block` device pixels to a
 * coarse pixel, so a CSS px is `dpr / block` of one.
 */
export function panelRectOf(
  keepOut: readonly Box[],
  grid: PixelGrid,
  dpr: number,
): PanelRect | null {
  if (keepOut.length === 0) return null
  let left = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  let top = Number.POSITIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  for (const box of keepOut) {
    left = Math.min(left, box.x)
    right = Math.max(right, box.x + box.width)
    top = Math.min(top, box.y)
    bottom = Math.max(bottom, box.y + box.height)
  }
  const scale = dpr / grid.block
  const width = (right - left) * scale
  const height = (bottom - top) * scale
  if (!(width >= 1) || !(height >= 1)) return null
  return {
    cx: ((left + right) / 2) * scale,
    cy: ((top + bottom) / 2) * scale,
    width,
    height,
    cols: grid.cols,
    rows: grid.rows,
  }
}

function anchorTo<S extends BackdropState>(
  backdrop: Backdrop<S>,
  keepOut: readonly Box[],
  grid: PixelGrid,
  dpr: number,
): AnchoredCamera | null {
  const panel = panelRectOf(keepOut, grid, dpr)
  return panel && backdrop.anchor ? backdrop.anchor(panel) : null
}

export function create<S extends BackdropState>(
  backdrop: Backdrop<S>,
  options: GateEffectOptions = {},
): GateEffect {
  const mode = options.mode ?? DEFAULT_PALETTE_MODE
  const grainTile = buildGrain()

  let context: GateEffectContext | null = null
  let state: "idle" | "ready" | "failed" = "idle"
  let canvas: HTMLCanvasElement | null = null
  let ctx2d: CanvasRenderingContext2D | null = null
  let image: ImageData | null = null
  let target: Target | null = null
  let preset: QualityPreset = PRESETS.desktop
  let grid: PixelGrid = { cols: 1, rows: 1, block: 1 }
  let framing: Framing | null = null
  let anchored: AnchoredCamera | null = null
  let fade: Float32Array | undefined
  let dpr = 1
  let lut: SnapLut | null = null
  let ground: Rgb255 = [0, 0, 0]
  let groundCss = "rgb(0 0 0)"
  let monoTones: readonly [Rgb255, Rgb255, Rgb255] = [
    toRgb255(MONO_FALLBACK.bg),
    toRgb255(MONO_FALLBACK.dot),
    toRgb255(MONO_FALLBACK.glow),
  ]
  let phaseOffsetMs = 0
  let lastPhase = 0
  let lastRenderElapsed = Number.NEGATIVE_INFINITY
  let frames = 0

  function render(seconds: number) {
    if (
      state !== "ready" ||
      !context ||
      !canvas ||
      !ctx2d ||
      !image ||
      !target ||
      !framing ||
      !lut
    ) {
      return
    }
    // A room anchored to the panel has already fixed its shot; any other
    // follows its clock, with the lens shifted clear of the menu.
    const pose =
      anchored?.pose ?? backdrop.forLayout(backdrop.cameraAt(seconds), framing.reachWeight)
    const frame = resolveFrame(
      {
        eye: pose.eye,
        target: pose.target,
        fov: anchored?.fov ?? backdrop.fov,
        shiftX: anchored?.shiftX ?? framing.shiftX,
        shiftY: anchored?.shiftY ?? framing.bandScale * framing.ndcTop * 0.34,
      },
      grid.cols,
      grid.rows,
    )
    const roomState = backdrop.stateAt(seconds)
    clearTarget(target, ground)
    draw(
      target,
      backdrop.build(roomState, frame),
      frame,
      backdrop.lightsFor?.(roomState) ?? backdrop.draw,
    )

    image.data.set(target.color)
    if (fade) fadeColumns(image.data, grid.cols, fade)
    if (mode === "color") {
      snapColor(image.data, grid.cols, lut, { tile: grainTile, frame: roomState.grainFrame })
    } else {
      snapMono(image.data, grid.cols, monoTones)
    }
    ctx2d.putImageData(image, 0, 0)

    const { ctx, width, height } = context
    ctx.fillStyle = groundCss
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(canvas, 0, 0, (grid.cols * grid.block) / dpr, (grid.rows * grid.block) / dpr)
    if (options.debug) {
      frames += 1
      ctx.canvas.dataset.gateFrame = String(frames)
    }
  }

  /** The offscreen grid canvas and its buffers; false means "draw nothing, ever". */
  function setup(): boolean {
    if (!canvas || !ctx2d) {
      const made = document.createElement("canvas")
      const context2d = made.getContext("2d", { willReadFrequently: true, alpha: false })
      if (!context2d) return false
      canvas = made
      ctx2d = context2d
    }
    canvas.width = grid.cols
    canvas.height = grid.rows
    image = ctx2d.createImageData(grid.cols, grid.rows)
    target = createTarget(grid.cols, grid.rows)
    return true
  }

  return {
    build(next) {
      context = next
      preset = PRESETS[next.breakpoint]
      dpr = next.ctx.canvas.width / Math.max(1, next.width)
      grid = resolveGrid({
        deviceWidth: next.ctx.canvas.width,
        deviceHeight: next.ctx.canvas.height,
        preset,
      })
      framing = resolveFraming({
        width: next.width,
        height: next.height,
        keepOut: next.keepOut,
        breakpoint: next.breakpoint,
      })
      // The shadow only belongs where the panel is actually at the edge.
      fade = framing.layout === "side" ? edgeFactors(grid.cols, backdrop.edgeShade) : undefined
      anchored = backdrop.anchor ? anchorTo(backdrop, next.keepOut, grid, dpr) : null
      const bg = toRgb255(readTokenRgb(next.scratch, next.palette.bg, MONO_FALLBACK.bg))
      const dot = toRgb255(readTokenRgb(next.scratch, next.palette.dot, MONO_FALLBACK.dot))
      const glow = toRgb255(readTokenRgb(next.scratch, next.palette.glow, MONO_FALLBACK.glow))
      ground = bg
      groundCss = rgbToCss(bg)
      monoTones = [bg, dot, glow]
      lut = buildSnapLut([bg, ...backdrop.tones.map((name) => hexToRgb255(SWATCHES[name]))])
      // The surface restarts its clock on every rebuild; carry the loop across.
      phaseOffsetMs = lastPhase * LOOP_MS
      lastRenderElapsed = Number.NEGATIVE_INFINITY
      if (state === "failed") return
      state = setup() ? "ready" : "failed"
    },

    paint(elapsed) {
      if (state !== "ready") return
      if (elapsed - lastRenderElapsed < 1000 / preset.fps - 2) return
      lastRenderElapsed = elapsed
      const phase =
        options.freezeAtSec === undefined
          ? phaseAt(elapsed, phaseOffsetMs)
          : phaseAt(options.freezeAtSec * 1000, 0)
      lastPhase = phase
      render(phase * LOOP_SECONDS)
    },

    finish() {
      if (state !== "ready") return
      render(phaseAt((options.freezeAtSec ?? backdrop.still) * 1000, 0) * LOOP_SECONDS)
    },

    dispose() {
      if (canvas) {
        canvas.width = 1
        canvas.height = 1
      }
      canvas = null
      ctx2d = null
      image = null
      target = null
      context = null
      framing = null
      anchored = null
      fade = undefined
      lut = null
      state = "idle"
    },
  }
}
