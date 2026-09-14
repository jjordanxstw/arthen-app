import type { CSSProperties } from "react"
import { cn } from "./cn"

export interface SkeletonProps {
  /** CSS lengths so the placeholder matches the final dimensions exactly. */
  width?: string
  height?: string
  aspectRatio?: string
  round?: boolean
  className?: string
}

/** Loading placeholder. Skeletons match final dimensions — never spinners for content. */
export function Skeleton({ width, height, aspectRatio, round, className }: SkeletonProps) {
  const style: CSSProperties = { width, height, aspectRatio }
  return (
    <span
      className={cn("skeleton", round && "skeleton--round", className)}
      style={style}
      aria-hidden="true"
    />
  )
}

/** Placeholder for a list of card rows (sortable lists, review cards). */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="stack" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: purely decorative rows
        <Skeleton key={i} height="4.5rem" />
      ))}
    </div>
  )
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <span className={cn("skeleton-text", className)} aria-hidden="true">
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
