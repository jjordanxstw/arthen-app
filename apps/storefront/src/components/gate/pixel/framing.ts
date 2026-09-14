/**
 * Where the room lands in the frame, worked out from the panel's measured
 * boxes rather than from the breakpoint.
 *
 * The camera path is fixed in the room's own space. What moves per layout is
 * a lens shift — an off-axis frustum, the way an architectural shift lens
 * keeps verticals straight — so the look-at target lands in the free part of
 * the frame without the perspective changing:
 *
 *   side    — the panel sits at one edge (desktop, tablet, landscape phone):
 *             shift the subject to the centre of the free width beside it.
 *   centred — the panel is centred (portrait phone): shift it up into the free
 *             band above the panel during the face shot and down into the band
 *             below during the embroidery shot, and pull each shot back by its
 *             key's `reach`, because those bands are small. In between the
 *             figure passes behind the panel's scrim, which is what the scrim
 *             is for.
 */

import type { Box, GateBreakpoint } from "../surface-config"

export interface Framing {
  readonly layout: "side" | "centred"
  /** NDC x the look-at target lands on. 0 is the frame centre, 1 the right edge. */
  readonly shiftX: number
  /** NDC y of the centre of the free band above the panel (centred layout). */
  readonly ndcTop: number
  /** NDC y of the centre of the free band below the panel — negative. */
  readonly ndcBottom: number
  /** 1 when the bands apply, 0 when the keyframe's band weight is ignored. */
  readonly bandScale: number
  /** How much of each key's `reach` applies: 1 on a centred layout, whose bands are small, else 0. */
  readonly reachWeight: number
}

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))

export function resolveFraming(input: {
  width: number
  height: number
  keepOut: readonly Box[]
  breakpoint: GateBreakpoint
}): Framing {
  const { width, height, keepOut } = input
  const portrait = height > width

  if (keepOut.length === 0 || width < 1 || height < 1) {
    return {
      layout: "side",
      shiftX: 0.2,
      ndcTop: 0,
      ndcBottom: 0,
      bandScale: 0,
      reachWeight: portrait ? 1 : 0,
    }
  }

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

  const centre = (left + right) / 2 / width
  if (Math.abs(centre - 0.5) <= 0.15) {
    return {
      layout: "centred",
      shiftX: 0,
      // NDC is y-up: a CSS y of `top / 2` (the band's centre) is 1 - top / height.
      ndcTop: 1 - top / height,
      ndcBottom: -bottom / height,
      bandScale: 1,
      reachWeight: 1,
    }
  }

  // The free width runs from the panel's right edge to the frame's edge; aim
  // at its centre, but never further than half-way to the edge, where an
  // off-axis frustum starts to stretch the room.
  const freeCentre = (right + width) / 2
  return {
    layout: "side",
    shiftX: clamp((2 * freeCentre) / width - 1, 0, 0.5),
    ndcTop: 0,
    ndcBottom: 0,
    bandScale: 0,
    reachWeight: 0,
  }
}
