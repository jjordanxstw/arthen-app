/**
 * The painter's bedroom — one of the gate's backdrops.
 *
 * A corner of a room at night: a bed running off into the dark on one side,
 * and on the other the corner somebody works in — an easel under a hanging
 * lamp, a desk with a palette and brushes, album covers on the wall, plants,
 * a record turning, and rain on the window. A brush paints the canvas on its
 * own, unheld, and floats down to the palette when it needs more colour.
 *
 * Everything around this file — the pixel grid, the palette snap, the grain,
 * the throttle, the freeze harness — belongs to `../pixel/backdrop.ts` and is
 * shared with every other backdrop.
 */

import { create as createBackdrop } from "../pixel/backdrop"
import { STUDIO } from "../pixel/backdrops/studio"
import type { GateEffectFactory } from "./types"

export const create: GateEffectFactory = (options) => createBackdrop(STUDIO, options)
