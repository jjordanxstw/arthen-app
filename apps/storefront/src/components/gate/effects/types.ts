/**
 * The contract between the gate surface and whatever is drawing on it.
 *
 * The surface owns everything that is the same for every effect — the two
 * canvases, the DPR transform, the pausable clock, the guard chain, the
 * resize handling and the pointer routing. An effect owns only its own
 * mechanism. That split is what lets eight of them share one gate and be
 * swapped live without any of them re-implementing a watchdog.
 */

import type { BloomPalette } from "../bloom/renderer"
import type { Box } from "../bloom/stipple"

export type GateBreakpoint = "desktop" | "tablet" | "mobile"

export interface GateEffectContext {
  /** The visible canvas, already scaled so drawing is in CSS px. */
  ctx: CanvasRenderingContext2D
  /** The off-screen layer settled marks are burned into, and its context. */
  layer: HTMLCanvasElement
  layerCtx: CanvasRenderingContext2D
  /** A shared off-screen scratch context for rasterising. */
  scratch: CanvasRenderingContext2D
  width: number
  height: number
  palette: BloomPalette
  /** The panel's rows, gate-relative — what the effect must stay legible behind. */
  keepOut: Box[]
  breakpoint: GateBreakpoint
  /** prefers-reduced-motion: draw one finished frame, never a loop. */
  still: boolean
  /** Ask for one repaint when the loop is not running (still mode). */
  requestPaint(): void
}

export interface GateEffect {
  /** (Re)build for a new size, palette or panel layout. Called before any paint. */
  build(context: GateEffectContext): void
  /** Advance simulation. `elapsed` is the pausable gate clock. */
  step?(dtMs: number, nowMs: number, elapsed: number): void
  paint(elapsed: number, nowMs: number): void
  /** One complete static frame — reduced motion, or the watchdog giving up. */
  finish?(): void
  pointerMove?(x: number, y: number): void
  pointerLeave?(): void
  /** Return true if the click was consumed. */
  click?(x: number, y: number): boolean
  /** CSS cursor for the section right now — the only affordance an effect gets. */
  cursor?(): string
  dispose?(): void
}

export type GateEffectFactory = () => GateEffect
