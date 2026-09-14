import { Progress as RadixProgress } from "radix-ui"
import type { ReactNode } from "react"
import { cn } from "./cn"

export interface ProgressProps {
  value: number
  max?: number
  /** Accessible name when no visible label sits next to the bar. */
  label?: string
  tone?: "ink" | "success" | "warn" | "danger"
  className?: string
}

/** Single-hue magnitude bar. Identity comes from the label beside it, never from colour. */
export function Progress({ value, max = 100, label, tone = "ink", className }: ProgressProps) {
  const safeMax = max > 0 ? max : 1
  const clamped = Math.min(safeMax, Math.max(0, value))
  const percent = (clamped / safeMax) * 100
  return (
    <RadixProgress.Root
      className={cn("progress", `progress--${tone}`, className)}
      value={clamped}
      max={safeMax}
      aria-label={label}
    >
      <RadixProgress.Indicator className="progress__bar" style={{ width: `${percent}%` }} />
    </RadixProgress.Root>
  )
}

/** A labelled bar with the value written out — rows of these read as a chart. */
export function MeterRow({
  label,
  value,
  max,
  display,
  tone,
}: {
  label: ReactNode
  value: number
  max: number
  display: ReactNode
  tone?: ProgressProps["tone"]
}) {
  return (
    <div className="meter">
      <span className="meter__label">{label}</span>
      <Progress value={value} max={max} tone={tone} />
      <span className="meter__value num">{display}</span>
    </div>
  )
}
