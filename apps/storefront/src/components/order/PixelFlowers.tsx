import { MOTIF_COLS, MOTIF_ROWS, type Turn, turnTransform } from "@/components/shared/BorderMotif"

/**
 * The line between one stage of an order and the next, drawn as scrollwork.
 *
 * A timeline normally runs a rule between its markers. This one runs the
 * shop's cross-stitch charts instead (shared/BorderMotif): behind the stage
 * the order has reached, the BORDER — curl, stem, rose — in full ink; ahead
 * of it, the bare STEM, one stitch wide and thorned, in the faint one. So the
 * road walked is heavier than the road ahead in shape as well as in ink, and
 * neither crowds the markers, which are where the order actually is.
 *
 * Each stretch is set in a different turn — as drawn, mirrored, turned over,
 * then round again — so five stretches are not the same curl five times,
 * while every one is plainly the same drawing.
 *
 * A stretch shows two charts end to end, cut into eighteen windows: each an
 * svg whose viewBox looks at one seventh-of-a-chart of the SAME drawing, set
 * flush side by side. The eye sees one line; the spark sees eighteen pieces
 * to light in turn, which is what lets the travelling light in app.css cross
 * a continuous drawing exactly as it crossed a row of separate flowers. Where
 * a stretch is narrower the stylesheet folds the second chart away, and on a
 * phone all but the first five windows.
 *
 * The charts are defined once, in the timeline's `<defs>`; every window
 * plants one with `<use>`.
 */

/** Where StatusTimeline defines the charts once for every window on the page. */
export const TIMELINE_MOTIF_ID = "sf-timeline-motif"
export const TIMELINE_STEM_ID = "sf-timeline-stem"

/** Nine windows a chart: 63 stitches divide by nine into seven, and no other
 *  count between five and fifteen divides them at all. */
const WINDOWS_PER_CHART = 9
const WINDOW_CELLS = MOTIF_COLS / WINDOWS_PER_CHART
/** Two charts a stretch, so a desk-width stretch is filled rather than dotted. */
const CHARTS = 2
const WINDOWS = WINDOWS_PER_CHART * CHARTS

/**
 * One stretch of the line, from the marker before it to the marker at its end.
 *
 * `at` is this stretch's place in the line, counted from the first marker. It
 * picks the turn the chart is set in, and it orders the wipe that draws the
 * line open, which runs stretch by stretch from the day the order was placed
 * to where it stands now.
 *
 * `open` says whether the order has passed this stretch: the border behind
 * it, the bare stem ahead.
 *
 * Each window carries `--i`, its place along the whole line. That is what the
 * travelling light is ordered by: one window lights and hands the light to
 * the next, on and on to the end of the line and round again — the road the
 * order still has to walk. See the spark rules in app.css.
 */
export function FlowerTrail({ at, open }: { at: number; open: boolean }) {
  const chart = open ? TIMELINE_MOTIF_ID : TIMELINE_STEM_ID
  return (
    <span
      className="sf-timeline-trail"
      data-open={open || undefined}
      // The stretches the order has passed are the ones that draw themselves
      // in; RevealObserver arms the wipe when the timeline comes into view,
      // and without it the line is simply there. A stretch still ahead has
      // nothing to draw.
      data-reveal={open || undefined}
      style={{ "--s": at } as React.CSSProperties}
      aria-hidden="true"
    >
      {Array.from({ length: WINDOWS }, (_, i) => {
        const copy = Math.floor(i / WINDOWS_PER_CHART)
        const window = i % WINDOWS_PER_CHART
        // Each copy takes the next turn, and each stretch starts one turn on,
        // so neighbours never show the same face.
        const turn = ((at + copy) % 3) as Turn
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: position on the line IS the window's identity
            key={i}
            className="sf-timeline-petal"
            style={{ "--i": at * WINDOWS + i } as React.CSSProperties}
          >
            <svg
              viewBox={`${window * WINDOW_CELLS} 0 ${WINDOW_CELLS} ${MOTIF_ROWS}`}
              aria-hidden="true"
              focusable="false"
              shapeRendering="crispEdges"
              // The travelling light animates THIS element's fill, so the
              // artwork needs a name of its own. Animating `color` on the
              // wrapper and letting currentColor follow does not work:
              // Chromium updates the computed value and never repaints the
              // paint attribute — the line looks dead.
              className="sf-petal-art"
              fill="currentColor"
            >
              <use href={`#${chart}`} transform={turnTransform(turn)} />
            </svg>
          </span>
        )
      })}
    </span>
  )
}
