/**
 * The bar — one of the gate's backdrops.
 *
 * A table under a low lamp with two empty bottles, an ashtray with a cigarette
 * still going in it, a glass and a packet, and the room behind them in the
 * dark: a chequered floor, panelled walls, an arcade machine playing to nobody
 * and a pool table with the balls still on it. Real geometry in metres,
 * rendered in perspective by the software rasteriser in `../pixel/gfx/render.ts`
 * — flat-shaded facets picked straight off a fixed palette under an ordered
 * dither, which is what gives it the look of a late-nineties console render
 * squeezed onto a coarse pixel grid. The camera barely moves; the smoke, the
 * ember and the arcade's screen are what do.
 *
 * Everything around this file — the pixel grid, the palette snap, the grain,
 * the throttle, the freeze harness — belongs to `../pixel/backdrop.ts` and is
 * shared with every other backdrop.
 */

import { create as createBackdrop } from "../pixel/backdrop"
import { BAR } from "../pixel/backdrops/bar"
import type { GateEffectFactory } from "./types"

export const create: GateEffectFactory = (options) => createBackdrop(BAR, options)
