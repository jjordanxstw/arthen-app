import type { HTMLAttributes } from "react"
import { cx } from "./button"

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: "neutral" | "success" | "danger" | "warn" | "inverse"
}

export function Badge({ tone = "neutral", className, children, ...rest }: BadgeProps) {
  return (
    <span className={cx("ui-badge", `ui-badge--${tone}`, className)} {...rest}>
      {children}
    </span>
  )
}
