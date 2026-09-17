import {
  ChartShape,
  MOTIF,
  MOTIF_COLS,
  MOTIF_ROWS,
  turnTransform,
} from "@/components/shared/BorderMotif"

/**
 * The caption bar's long empty white strip, planted.
 *
 * The shop's border motif (shared/BorderMotif) at one pixel a stitch, in three
 * turns — as drawn, mirrored, turned over — before the run begins again. Each
 * is the same drawing, so the strip reads as one hand; each faces a different
 * way, so the eye is not handed the same curl every 63 pixels. The seams hold
 * because every turn keeps the stem on rows 8–9 at both edges.
 *
 * One grey, the whole line. The shapes carry it; the caption bar is the one
 * white surface in the chrome and the wordmark is what it is for.
 *
 * Drawn once into `<defs>`, planted with `<use>`, tiled as a `<pattern>` —
 * the strip is whatever width the glass leaves it.
 */

const TURNS = 3
const TILE_CELLS = MOTIF_COLS * TURNS

export function FlowerRule({ patternId }: { patternId: string }) {
  const motifId = `${patternId}-motif`
  return (
    <svg
      className="sf-titlebar-rule"
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      fill="currentColor"
    >
      <defs>
        <ChartShape id={motifId} grid={MOTIF} />
        <pattern
          id={patternId}
          width={TILE_CELLS}
          height={MOTIF_ROWS}
          patternUnits="userSpaceOnUse"
        >
          {/* Each turn is set in its own slot along the tile; the turn's
              transform runs inside the slot's shift, so both stay simple. */}
          <use href={`#${motifId}`} />
          <g transform={`translate(${MOTIF_COLS}, 0)`}>
            <use href={`#${motifId}`} transform={turnTransform(1)} />
          </g>
          <g transform={`translate(${MOTIF_COLS * 2}, 0)`}>
            <use href={`#${motifId}`} transform={turnTransform(2)} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  )
}
