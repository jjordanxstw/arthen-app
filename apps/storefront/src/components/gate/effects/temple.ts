/**
 * The fallen gate — one of the gate's backdrops.
 *
 * A ruined temple by moonlight. The menu is the dark inside a marble doorway
 * that still stands in a wall that has mostly come down; a fallen angel
 * kneels on the steps beside it, one wing spread, the other broken. Fog on
 * the floor, feathers coming down, clouds crossing the moon. The camera
 * never moves: the room is worked out from where the menu is.
 *
 * Everything around this file — the pixel grid, the palette snap, the grain,
 * the throttle, the freeze harness — belongs to `../pixel/backdrop.ts` and is
 * shared with every other backdrop.
 */

import { create as createBackdrop } from "../pixel/backdrop"
import { TEMPLE } from "../pixel/backdrops/temple"
import type { GateEffectFactory } from "./types"

export const create: GateEffectFactory = (options) => createBackdrop(TEMPLE, options)
