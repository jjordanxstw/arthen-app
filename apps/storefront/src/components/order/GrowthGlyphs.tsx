/**
 * The order's life as a plant's: pixel glyphs drawn on a 12x12 grid in
 * currentColor, so the timeline carries state through ink alone — no green,
 * no hue, exactly like the rest of the archive. The artwork lives as string
 * grids because that is how you review pixel art in a diff.
 *
 *   placed    a seed on the ground
 *   paid      the seed takes root
 *   production a sprout
 *   packed    a bud
 *   shipped   the plant in transit — motion dashes
 *   delivered the bloom, open
 */
const ART: Record<string, readonly string[]> = {
  placed: [
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    ".....##.....",
    ".....##.....",
    "...######...",
    "............",
    "............",
  ],
  paid: [
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    ".....##.....",
    ".....##.....",
    "...######...",
    "....#..#....",
    "...#....#...",
  ],
  production: [
    "............",
    "............",
    "............",
    "............",
    "............",
    ".....#......",
    "...###......",
    ".....###....",
    ".....#......",
    "...######...",
    "............",
    "............",
  ],
  packed: [
    "............",
    "............",
    "............",
    ".....##.....",
    ".....##.....",
    ".....#......",
    "...###......",
    ".....###....",
    ".....#......",
    "...######...",
    "............",
    "............",
  ],
  shipped: [
    "............",
    "............",
    ".......##...",
    ".......##...",
    ".......#....",
    "..##...#....",
    ".......#....",
    ".##....#....",
    ".......#....",
    ".....######.",
    "............",
    "............",
  ],
  delivered: [
    "............",
    "....####....",
    "...#....#...",
    "...#.##.#...",
    "...#.##.#...",
    "...#....#...",
    "....####....",
    ".....#......",
    ".....#......",
    "...######...",
    "............",
    "............",
  ],
}

export function GrowthGlyph({ step, size = 28 }: { step: string; size?: number }) {
  const art = ART[step] ?? ART.placed
  return (
    <svg
      viewBox="0 0 12 12"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      fill="currentColor"
    >
      {art?.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "#" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: the grid coordinate IS the pixel's identity — the art never reorders
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
          ) : null,
        ),
      )}
    </svg>
  )
}
