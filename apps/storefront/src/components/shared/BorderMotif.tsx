/**
 * The shop's scrollwork, as cross-stitch charts.
 *
 * MOTIF is the border: 63 × 18 stitches — a broad scrolled curl, a thin stem,
 * an eight-petalled rose with its leaves — transcribed stitch for stitch from
 * the chart it is modelled on. Its stem leaves each edge on the same two rows
 * (8–9) it enters the next, which is what makes a chart a border rather than
 * a picture: set end to end, the line never breaks. And because a mirror
 * keeps those rows and a flip about the middle of eighteen rows swaps 8 with
 * 9, any of its turns chains onto any other.
 *
 * STEM is the same line before anything has grown on it: one stitch wide,
 * thorned, one closed bud at its crest. The order timeline runs it where the
 * order has not yet been, and the border where it has.
 *
 * The caption bar wears the border (chrome/FlowerRule); the order timeline
 * runs both (order/PixelFlowers); the delivered marker is the rose cut from
 * it (order/GrowthGlyphs). All from these grids, so all visibly one hand.
 * `X` is ink, `.` is ground.
 */
// biome-ignore format: the grid IS the artwork — one row of stitches per line
export const MOTIF = [
  ".............................................X.................",
  "..X....................X.....................XXX.......X.......",
  "XXX..XXXXXXX..........XX.XXXXXX..............XXXX....XXX..XXXXX",
  "XXX.X.....XXXX........XXXXXXXXXX.........X....XX....XXXX.X.....",
  "XXX..........XX......XX......XXXX........XXX.....XX..XXX.......",
  "XX.............X....XX.........X.........XXXX.XXX.XX.XX........",
  "..XXX...........X...XX....XX....X.........XX.X..XX.X...XXX.....",
  "X.XX.............X..X....XX.....X...........X.XX.XX.XX.XX......",
  "X......XXXXXXXXX..X.X....XX.....X.....X.....X.XX.XX.XX.......XX",
  "X.....XXXXXX...XXX..XX....XX...X......XXX.X.XX..XX.XXX.....XXXX",
  "........XX.......XXX.X.XX..XXXX.......XXXX.X.XXXXX.XX........XX",
  ".......XX..........XXX.XX..............XXX.XX.XXX.XX........XX.",
  ".......XX.............XX..................X.XXX.XXXX........XX.",
  ".......XX...X.......XXXXX................XX.....XXX.........XX.",
  ".......XXX.XX.......XX.XX.X............XX.XX................XXX",
  "........XXXX.............XXX.......XXXX...XXX................XX",
  "..........................XXXXXXXXXXX.....XXX..................",
  "...........................................XXX.................",
] as const

// biome-ignore format: the grid IS the artwork — one row of stitches per line
export const STEM = [
  "...............................................................",
  "...............................................................",
  "...............................X...............................",
  "..............................XXX..............................",
  "...............................X...............................",
  "...............................X...............................",
  ".......................X.....XXXXXX............................",
  "........................XXXXX......XXXX........................",
  ".....X................XXX............X.XXX....X................",
  "XXXX..X...........XXXX................X...XXXX.X............XXX",
  "....XXXX......XXXX............................XXXX......XXXX...",
  "........XXXXXX.X..................................XXXXXX.X.....",
  "................X.........................................X....",
  "...............................................................",
  "...............................................................",
  "...............................................................",
  "...............................................................",
  "...............................................................",
] as const

export const MOTIF_COLS = MOTIF[0].length
export const MOTIF_ROWS = MOTIF.length

/** The three ways a chart is set: as drawn, mirrored, turned over. */
export type Turn = 0 | 1 | 2

/** The transform that sets a chart in its `turn`, still occupying 0…COLS. */
export function turnTransform(turn: Turn): string | undefined {
  if (turn === 1) return `translate(${MOTIF_COLS}, 0) scale(-1, 1)`
  if (turn === 2) return `translate(0, ${MOTIF_ROWS}) scale(1, -1)`
  return undefined
}

/**
 * A chart as a reusable shape: render this once inside an svg's `<defs>` and
 * plant it anywhere with `<use href="#id">`. Ids are document-wide, so each
 * host gives it a name of its own.
 */
export function ChartShape({ id, grid }: { id: string; grid: readonly string[] }) {
  return (
    <g id={id}>
      {grid.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "X" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: the stitch coordinate IS the pixel identity — the chart never reorders
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
          ) : null,
        ),
      )}
    </g>
  )
}
