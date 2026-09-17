import { MOTIF } from "@/components/shared/BorderMotif"

/**
 * The order's life as a rose's: pixel emblems drawn on a 16x16 grid in
 * currentColor, so the timeline carries state through ink alone — no green,
 * no hue, exactly like the rest of the archive. The artwork lives as string
 * grids because that is how you review pixel art in a diff.
 *
 * Each stands in a frame (see .sf-timeline-marker), and the frame's floor is
 * the ground — so nothing here draws one, and every stage sits on the same
 * bottom row. The hand is the border chart's: strokes two stitches wide, and
 * the last stage is the chart's own rose, cut from it rather than redrawn.
 *
 *   placed     a seed
 *   paid       the seed takes root
 *   production a sprout, already thorned
 *   packed     a bud, closed
 *   shipped    the bud in transit — motion dashes
 *   delivered  the rose, open
 */
// biome-ignore format: the grids ARE the artwork — one row of cells per line
const ART: Record<string, readonly string[]> = {
  placed: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    ".......##.......",
    "......####......",
    "......####......",
    ".......##.......",
    "................",
    "................",
  ],
  paid: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    ".......##.......",
    "......####......",
    "......####......",
    ".......##.......",
    "................",
    ".....#....#.....",
    "....#......#....",
    "...#........#...",
    "................",
  ],
  production: [
    "................",
    "................",
    "................",
    "................",
    "................",
    ".......##.......",
    ".....#.##.#.....",
    "......####......",
    ".......##.......",
    ".....#.##.#.....",
    "......####......",
    ".......##.......",
    ".......##.......",
    ".......##.......",
    "................",
    "................",
  ],
  packed: [
    "................",
    "................",
    "................",
    ".......##.......",
    "......####......",
    ".....######.....",
    ".....######.....",
    "......####......",
    ".......##.......",
    ".....#.##.#.....",
    "......####......",
    ".......##.......",
    ".......##.......",
    ".......##.......",
    "................",
    "................",
  ],
  shipped: [
    "................",
    "................",
    "................",
    ".........##.....",
    "........####....",
    ".......######...",
    ".......######...",
    "........####....",
    ".........##.....",
    "..###..#.##.#...",
    "........####....",
    ".###.....##.....",
    ".........##.....",
    ".........##.....",
    "................",
    "................",
  ],
  // The rose as the border chart stitches it: rows 1–16, columns 41–56.
  delivered: MOTIF.slice(1, 17).map((row) => row.slice(41, 57)),
}

const GRID = 16

export function GrowthGlyph({ step, size = 32 }: { step: string; size?: number }) {
  const art = ART[step] ?? ART.placed
  return (
    <svg
      viewBox={`0 0 ${GRID} ${GRID}`}
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      fill="currentColor"
    >
      {art?.flatMap((row, y) =>
        [...row].map((cell, x) =>
          // `#` in the hand-drawn stages, `X` in the chart the rose is cut from
          cell === "#" || cell === "X" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: the grid coordinate IS the pixel's identity — the art never reorders
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
          ) : null,
        ),
      )}
    </svg>
  )
}
