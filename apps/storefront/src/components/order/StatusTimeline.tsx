import type { OrderStatusDto } from "@arthen/contracts"
import { IconCheck } from "@arthen/ui"
import { copy } from "@/copy"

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

/** Visual progress timeline (spec §11.3). Stocked orders skip production. */
export function StatusTimeline({
  status,
  sellingMode,
}: {
  status: OrderStatusDto
  sellingMode: "preorder" | "stocked"
}) {
  const steps = sellingMode === "stocked" ? STEPS.filter((s) => s.key !== "production") : STEPS
  return (
    <ol className="sf-timeline" data-hook="status-timeline">
      {steps.map((step) => {
        const reached = step.reachedBy.includes(status)
        return (
          <li className="sf-timeline-step" key={step.key} data-reached={reached || undefined}>
            <span className="sf-timeline-marker" aria-hidden="true">
              {reached ? <IconCheck size={12} /> : null}
            </span>
            <span className="sf-timeline-label">{step.label}</span>
          </li>
        )
      })}
    </ol>
  )
}
