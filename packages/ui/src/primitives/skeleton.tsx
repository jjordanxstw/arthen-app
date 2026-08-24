import type { CSSProperties } from "react"
import { cx } from "./button"

export interface SkeletonProps {
  /** CSS width/height so skeletons match the final dimensions exactly. */
  width?: string
  height?: string
  aspectRatio?: string
  radius?: "none" | "sm" | "md" | "full"
  className?: string
}

/** Loading placeholder. Spec §11.5: skeletons match final dimensions, never spinners. */
export function Skeleton({ width, height, aspectRatio, radius = "sm", className }: SkeletonProps) {
  const style: CSSProperties = { width, height, aspectRatio }
  return (
    <span
      className={cx("ui-skeleton", `ui-skeleton--r-${radius}`, className)}
      style={style}
      aria-hidden="true"
    />
  )
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <span className={cx("ui-skeleton-text", className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          // biome-ignore lint/suspicious/noArrayIndexKey: purely decorative rows
          key={i}
          height="0.875em"
          width={i === lines - 1 ? "60%" : "100%"}
        />
      ))}
    </span>
  )
}
