import type { HTMLAttributes } from "react"
import { cn } from "./cn"

export type BadgeTone = "neutral" | "success" | "danger" | "warn" | "info" | "inverse"

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
  /** Leading status dot — for state, not for counts. */
  dot?: boolean
}

export function Badge({ tone = "neutral", dot, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn("badge", `badge--${tone}`, className)} {...rest}>
      {dot ? <span className="badge__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
