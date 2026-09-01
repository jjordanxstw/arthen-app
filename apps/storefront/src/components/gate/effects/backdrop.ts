/**
 * The backdrop — the gate's one effect slot, deliberately empty.
 *
 * The surface still does all of its work around this file: it sizes the two
 * canvases, holds the pausable clock, runs the FPS watchdog, reads the panel's
 * keep-out boxes and routes pointer events. It just has nothing to call into
 * yet, so the gate paints as bare black behind the menu.
 *
 * To put the background animation in, fill the methods below. The full set the
 * surface will call — `build`, `step`, `paint`, `finish`, `pointerMove`,
 * `pointerLeave`, `click`, `cursor`, `dispose` — is written down in
 * `./types.ts`, along with everything `GateEffectContext` hands you (both
 * contexts, the palette read off the `--bloom-*` tokens, the width and height
 * in CSS px, the keep-out boxes, the breakpoint, and whether reduced motion is
 * asking for a single still frame).
 *
 * `build` runs before any paint and again on every resize, palette change or
 * panel reflow, so state that depends on the size belongs there, not here.
 */

import type { GateEffect, GateEffectContext } from "./types"

export function create(): GateEffect {
  // Held for whoever fills this in: the surface hands it over on every build.
  let context: GateEffectContext | null = null

  return {
    build(next) {
      context = next
    },

    paint() {
      // Nothing to draw yet. The surface has already cleared the frame, so the
      // gate is the pure black its section background paints anyway.
      void context
    },
  }
}
