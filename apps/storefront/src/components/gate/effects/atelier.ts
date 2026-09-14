/**
 * The clothier's atelier — one of the gate's backdrops.
 *
 * A fitting room at night, lit by candles. The menu is inside the glass of a
 * tall cheval mirror the room draws around it; beside the mirror a dress form
 * in bone muslin, a cutting table with the tools of the trade, a garment on a
 * rail, and rain on a tall arched window that lightning fills twice a loop.
 * The camera never moves: the room is worked out from where the menu is.
 *
 * Everything around this file — the pixel grid, the palette snap, the grain,
 * the throttle, the freeze harness — belongs to `../pixel/backdrop.ts` and is
 * shared with every other backdrop.
 */

import { create as createBackdrop } from "../pixel/backdrop"
import { ATELIER } from "../pixel/backdrops/atelier"
import type { GateEffectFactory } from "./types"

export const create: GateEffectFactory = (options) => createBackdrop(ATELIER, options)
