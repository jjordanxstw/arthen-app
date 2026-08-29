"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { hasSaveData, prefersReducedMotion, useIdleArmed } from "./motion-guards"

/**
 * Lenis smooth scroll, window/root mode ONLY — real window scrolling, so
 * sticky elements (buybox, marquee, header) and the skip link keep working.
 * Never on the money pages (checkout/pay must stay Lighthouse-clean, and a
 * persistent rAF loop has no business near a payment form), never under
 * reduced motion or saveData, and the library loads after idle so it stays
 * out of every route's initial chunk.
 *
 * Inner scroll containers (buybox, drawers, modals) opt out of wheel capture
 * with data-lenis-prevent.
 */
const DENYLIST = [/^\/checkout(?:\/|$)/, /^\/pay(?:\/|$)/]

export function SmoothScroll() {
  const pathname = usePathname()
  const armed = useIdleArmed()
  const denied = DENYLIST.some((route) => route.test(pathname))

  useEffect(() => {
    if (!armed || denied) return
    if (prefersReducedMotion() || hasSaveData()) return

    let disposed = false
    let lenis: { destroy: () => void } | undefined

    const boot = async () => {
      const { default: Lenis } = await import("lenis")
      if (disposed) return
      lenis = new Lenis({ lerp: 0.1, syncTouch: false, anchors: false, autoRaf: true })
    }
    void boot()

    return () => {
      disposed = true
      lenis?.destroy()
      lenis = undefined
    }
  }, [armed, denied])

  return null
}
