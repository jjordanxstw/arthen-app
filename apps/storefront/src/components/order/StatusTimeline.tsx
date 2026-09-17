import type { OrderStatusDto, StatusStamp } from "@arthen/contracts"
import { ChartShape, MOTIF, STEM } from "@/components/shared/BorderMotif"
import { copy } from "@/copy"
import { formatDateTime } from "@/lib/format"
import { GrowthGlyph } from "./GrowthGlyphs"
import { FlowerTrail, TIMELINE_MOTIF_ID, TIMELINE_STEM_ID } from "./PixelFlowers"

const STEPS: { key: string; label: string; reachedBy: OrderStatusDto[] }[] = [
  {
    key: "placed",
    label: copy.order.steps.placed,
    reachedBy: [
      "pending_payment",
      "payment_submitted",
      "confirmed",
      "in_production",
      "packing",
      "shipped",
      "delivered",
    ],
  },
  {
    key: "paid",
    label: copy.order.steps.paid,
    reachedBy: ["confirmed", "in_production", "packing", "shipped", "delivered"],
  },
  {
    key: "production",
    label: copy.order.steps.production,
    reachedBy: ["in_production", "packing", "shipped", "delivered"],
  },
  { key: "packed", label: copy.order.steps.packed, reachedBy: ["packing", "shipped", "delivered"] },
  { key: "shipped", label: copy.order.steps.shipped, reachedBy: ["shipped", "delivered"] },
  { key: "delivered", label: copy.order.steps.delivered, reachedBy: ["delivered"] },
]

/** Visual progress timeline (spec §11.3): the order growing from seed to
 *  bloom, state carried by ink alone. Stocked orders skip production.
 *
 *  Between one marker and the next runs a line of pixel flowers — open behind
 *  the stage the order has reached, still in bud ahead of it — so the run of
 *  the line says how far along the order is before any label is read. See
 *  PixelFlowers. */
/**
 * When a stage was reached: the latest stamp for the status that opens it
 * (`reachedBy[0]`). Latest, not first — a slip rejected and resubmitted
 * enters "placed" twice, and the date that matters is the one that stuck.
 */
function reachedAt(step: (typeof STEPS)[number], history: StatusStamp[]): string | null {
  const opens = step.reachedBy[0]
  for (let i = history.length - 1; i >= 0; i--) {
    const stamp = history[i]
    if (stamp && stamp.status === opens) return stamp.at
  }
  return null
}

export function StatusTimeline({
  status,
  sellingMode,
  history = [],
}: {
  status: OrderStatusDto
  sellingMode: "preorder" | "stocked"
  /** Every stage reached so far, oldest first — what dates the markers. */
  history?: StatusStamp[]
}) {
  const steps = sellingMode === "stocked" ? STEPS.filter((s) => s.key !== "production") : STEPS
  const lastReached = steps.reduce(
    (last, step, index) => (step.reachedBy.includes(status) ? index : last),
    -1,
  )
  return (
    <>
      {/* The charts every stretch plants, drawn once. A zero-size svg rather
          than `display: none`: a hidden svg's defs are not rendered, and a
          <use> of them draws nothing. */}
      <svg className="sf-defs" aria-hidden="true" focusable="false">
        <defs>
          <ChartShape id={TIMELINE_MOTIF_ID} grid={MOTIF} />
          <ChartShape id={TIMELINE_STEM_ID} grid={STEM} />
        </defs>
      </svg>
      <ol className="sf-timeline" data-hook="status-timeline">
        {steps.map((step, index) => (
          <li
            className="sf-timeline-step"
            key={step.key}
            data-reached={index <= lastReached || undefined}
            data-current={index === lastReached || undefined}
          >
            {/* The stretch of line arriving at this marker — so the first step,
              which nothing arrives at, has none. */}
            {index > 0 ? <FlowerTrail at={index - 1} open={index <= lastReached} /> : null}
            <span className="sf-timeline-marker" aria-hidden="true">
              <GrowthGlyph step={step.key} />
            </span>
            <span className="sf-timeline-label">
              {step.label}
              {index <= lastReached
                ? (() => {
                    const at = reachedAt(step, history)
                    return at ? (
                      <time className="sf-timeline-when" dateTime={at}>
                        {formatDateTime(at)}
                      </time>
                    ) : null
                  })()
                : null}
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}
