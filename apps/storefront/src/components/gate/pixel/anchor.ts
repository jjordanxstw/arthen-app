/**
 * The camera that lands a flat thing on the menu.
 *
 * The temple holds the menu inside something it draws — the dark of its
 * doorway: a rectangle of known width in a plane that faces the eye, solved
 * from the panel. Any room built the same way shares it: the panel plus a margin
 * says how many pixels wide the rectangle must be, which fixes how far off
 * the eye stands; aiming at the rectangle's centre puts it on the principal
 * point; and an off-axis lens shift moves that point to the panel's centre.
 * Because the plane is parallel to the picture the rectangle stays a
 * rectangle, and its height falls out of the panel's shape.
 */

import type { AnchoredCamera, PanelRect } from "./backdrop"
import type { Vec3 } from "./vec"

const DEG = Math.PI / 180

/** How much of the drawn thing shows round the panel, as a share of its width. */
export interface Margin {
  readonly x: number
  readonly y: number
}

/** The rectangle's size in metres once it has been fitted to a panel. */
export interface Fit {
  readonly width: number
  readonly height: number
}

/** The rectangle's height for a panel, given its fixed width and margin. */
export function fitHeight(panel: PanelRect, margin: Margin, width: number): number {
  const w = panel.width * (1 + 2 * margin.x)
  const h = panel.height + 2 * panel.width * margin.y
  return (width * h) / w
}

/**
 * Stand the eye off the rectangle along its normal, looking at its centre,
 * far enough that `fit.width` metres are the panel's width plus its margin.
 */
export function solveFacing(input: {
  readonly panel: PanelRect
  readonly fov: number
  readonly margin: Margin
  readonly width: number
  readonly centre: Vec3
  readonly normal: Vec3
}): AnchoredCamera {
  const { panel, fov, margin, width, centre, normal } = input
  const glassPx = panel.width * (1 + 2 * margin.x)
  const focal = panel.rows / 2 / Math.tan((fov / 2) * DEG)
  const distance = (width * focal) / glassPx
  return {
    pose: {
      eye: [
        centre[0] + normal[0] * distance,
        centre[1] + normal[1] * distance,
        centre[2] + normal[2] * distance,
      ],
      target: centre,
    },
    shiftX: (2 * panel.cx) / panel.cols - 1,
    shiftY: 1 - (2 * panel.cy) / panel.rows,
    fov,
  }
}
