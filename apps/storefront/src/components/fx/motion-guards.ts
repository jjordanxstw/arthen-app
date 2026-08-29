"use client"

import { useEffect, useState } from "react"

/**
 * The one guard chain every effect on the site shares, extracted from the
 * gate's island so a new effect cannot invent weaker rules: no effect under
 * saveData, no motion under prefers-reduced-motion, and nothing heavy before
 * the browser has gone idle. The bloom engine keeps its own copy untouched.
 */

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function hasSaveData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return connection?.saveData === true
}

/**
 * True once the browser reports idle (with a timeout fallback, mirroring the
 * gate: some browsers never report idle). Effects gated on this stay out of
 * every route's initial chunk and off the LCP path.
 */
export function useIdleArmed(timeoutMs = 2000): boolean {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (hasSaveData()) return

    let cancelled = false
    const arm = () => {
      if (cancelled) return
      setArmed(true)
    }
    const hasIdle = typeof window.requestIdleCallback === "function"
    const handle = hasIdle
      ? window.requestIdleCallback(arm, { timeout: timeoutMs })
      : window.setTimeout(arm, Math.min(timeoutMs, 1500))
    return () => {
      cancelled = true
      if (hasIdle && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(handle)
      } else {
        window.clearTimeout(handle)
      }
    }
  }, [timeoutMs])

  return armed
}
