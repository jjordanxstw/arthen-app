/**
 * Garment pattern pieces — the shared asset three gates need.
 *
 * A marker nests them, a screen print uses them as separations, and the
 * wearing gate drapes the yoke and sleeves. Authoring them once is what makes
 * the last three effects affordable, so they live here rather than inside any
 * one of them.
 *
 * Everything is in local units where roughly one unit is one centimetre of
 * finished garment, centred on its own origin. A consumer scales; nobody here
 * knows about pixels. The pieces are deliberately plain closed polygons — the
 * notches and the grainline are what make them read as pattern pieces rather
 * than as abstract blobs at 120px, so they are data, not decoration.
 */

export interface Piece {
  /** What a marker or a callout prints. */
  readonly name: string
  /** Closed outline, flat x,y pairs, centred on the origin. */
  readonly poly: readonly number[]
  /** Half-extents of the outline. */
  readonly halfW: number
  readonly halfH: number
  /** Balance marks, flat x,y pairs — the things a cutter lines up. */
  readonly notches: readonly number[]
  /** The grainline arrow: x0,y0,x1,y1. Never rotated off the warp. */
  readonly grain: readonly [number, number, number, number]
}

/** Samples a quadratic bezier — the only curve any of these need. */
function curve(
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  bx: number,
  by: number,
  steps: number,
  out: number[],
  skipFirst = true,
) {
  for (let i = skipFirst ? 1 : 0; i <= steps; i += 1) {
    const t = i / steps
    const u = 1 - t
    out.push(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by)
  }
}

function bounds(poly: readonly number[]) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < poly.length; i += 2) {
    const x = poly[i] as number
    const y = poly[i + 1] as number
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return { halfW: (maxX - minX) / 2, halfH: (maxY - minY) / 2 }
}

function piece(
  name: string,
  poly: number[],
  notches: number[],
  grain: [number, number, number, number],
): Piece {
  const { halfW, halfH } = bounds(poly)
  return { name, poly, halfW, halfH, notches, grain }
}

/** The body front: shoulder slope, scooped neck, armhole, straight side seam. */
function front(): Piece {
  const p: number[] = []
  // Centre front, hem upward.
  p.push(0, 35)
  p.push(0, -30)
  // Neckline: scooped across to the shoulder point.
  curve(0, -30, 9, -31, 13, -25, 8, p)
  // Shoulder slope out to the shoulder tip.
  p.push(25, -21)
  // Armhole: a deep curve down to the underarm.
  curve(25, -21, 22, -8, 26, 0, 10, p)
  // Side seam, with a slight flare to the hem.
  p.push(27, 35)
  p.push(0, 35)
  return piece("FRONT", p, [26, 0, 13.5, 35, 19, -23], [4, -22, 4, 32])
}

/** The body back: the same silhouette with a shallower neck. */
function back(): Piece {
  const p: number[] = []
  p.push(0, 35)
  p.push(0, -27)
  curve(0, -27, 8, -27.5, 13, -24, 6, p)
  p.push(25, -21)
  curve(25, -21, 23, -9, 26, 0, 10, p)
  p.push(27, 35)
  p.push(0, 35)
  return piece("BACK", p, [26, 0, 13.5, 35], [4, -20, 4, 32])
}

/** A set-in sleeve: high cap, tapering to the cuff. */
function sleeve(): Piece {
  const p: number[] = []
  p.push(-20, 0)
  // The cap: up over the shoulder and back down.
  curve(-20, 0, -14, -17, 0, -19, 9, p)
  curve(0, -19, 14, -17, 20, 0, 9, p)
  // Underarm seams, tapering.
  p.push(14, 40)
  p.push(-14, 40)
  p.push(-20, 0)
  return piece("SLEEVE", p, [0, -19, -20, 0, 20, 0], [0, -15, 0, 36])
}

/** A yoke: wide, shallow, the piece a shirt hangs from. */
function yoke(): Piece {
  const p: number[] = []
  p.push(-27, -8)
  curve(-27, -8, -14, -12, 0, -12, 7, p)
  curve(0, -12, 14, -12, 27, -8, 7, p)
  p.push(25, 8)
  curve(25, 8, 12, 4, 0, 4, 7, p)
  curve(0, 4, -12, 4, -25, 8, 7, p)
  p.push(-27, -8)
  return piece("YOKE", p, [0, -12, 0, 4], [0, -9, 0, 6])
}

function cuff(): Piece {
  const p = [-11, -4.5, 11, -4.5, 11, 4.5, -11, 4.5, -11, -4.5]
  return piece("CUFF", p, [-6, 4.5, 6, 4.5], [-8, -3, 8, -3])
}

function collar(): Piece {
  const p: number[] = []
  p.push(-16, 4)
  curve(-16, 4, -8, -1, 0, -1.5, 8, p)
  curve(0, -1.5, 8, -1, 16, 4, 8, p)
  p.push(14, 8)
  curve(14, 8, 7, 4.5, 0, 4, 8, p)
  curve(0, 4, -7, 4.5, -14, 8, 8, p)
  p.push(-16, 4)
  return piece("COLLAR", p, [0, -1.5], [-10, 6, 10, 6])
}

function pocket(): Piece {
  const p = [-7.5, -8, 7.5, -8, 7.5, 5, 0, 9, -7.5, 5, -7.5, -8]
  return piece("POCKET", p, [0, -8], [0, -6, 0, 6])
}

/**
 * One cut order, largest first — which is both what a real nester does and
 * what makes the animation readable: the big decisions land before the small
 * ones fill the gaps.
 */
export function cutOrder(): Piece[] {
  return [front(), back(), sleeve(), sleeve(), yoke(), collar(), cuff(), cuff(), pocket()]
}

/** The small parts alone, for a phone where three pieces have to fit side by side. */
export function smallOrder(): Piece[] {
  return [yoke(), collar(), cuff(), pocket(), cuff()]
}

export const PIECES = { front, back, sleeve, yoke, cuff, collar, pocket }
