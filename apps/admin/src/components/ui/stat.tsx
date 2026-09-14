import type { ReactNode } from "react"
import { cn } from "./cn"

/** KPI tile: a label, one big number, and optionally a link to act on it. */
export function StatCard({
  label,
  value,
  action,
  icon,
  tone = "neutral",
}: {
  label: ReactNode
  value: ReactNode
  action?: ReactNode
  icon?: ReactNode
  tone?: "neutral" | "warn"
}) {
  return (
    <div className={cn("stat", tone === "warn" && "stat--warn")}>
      <div className="stat__head">
        <span className="stat__label">{label}</span>
        {icon ? (
          <span className="stat__icon" aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </div>
      <p className="stat__value num">{value}</p>
      {action ? <div className="stat__action">{action}</div> : null}
    </div>
  )
}
