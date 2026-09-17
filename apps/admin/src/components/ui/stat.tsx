import type { ReactNode } from "react"
import { cn } from "./cn"

/**
 * KPI tile: a label, one big number, and optionally the context around it.
 *
 * `meta` sits on the number's line — a change against the previous period, or
 * the denominator behind a percentage. `children` is the plot underneath, which
 * in practice is a sparkline: the number is the fact, the shape is the trend.
 */
export function StatCard({
  label,
  value,
  action,
  icon,
  meta,
  children,
  tone = "neutral",
}: {
  label: ReactNode
  value: ReactNode
  action?: ReactNode
  icon?: ReactNode
  meta?: ReactNode
  children?: ReactNode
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
      <p className="stat__value num">
        {value}
        {meta ? <span className="stat__meta">{meta}</span> : null}
      </p>
      {children ? <div className="stat__plot">{children}</div> : null}
      {action ? <div className="stat__action">{action}</div> : null}
    </div>
  )
}
