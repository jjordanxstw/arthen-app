"use client"

import type { ReactNode } from "react"
import { useEffect, useRef } from "react"

/**
 * Faint radial highlight tracking the pointer across the product grid.
 * Writes two CSS custom properties inside requestAnimationFrame; the
 * gradient itself lives in app.css. Desktop-only, reduced-motion opt-out.
 */
export function GridHighlight({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    let x = 0
    let y = 0
    let raf = 0
    const paint = () => {
      raf = 0
      const rect = el.getBoundingClientRect()
      el.style.setProperty("--mx", `${x - rect.left}px`)
      el.style.setProperty("--my", `${y - rect.top}px`)
      el.setAttribute("data-live", "")
    }
    const onMove = (event: PointerEvent) => {
      x = event.clientX
      y = event.clientY
      if (!raf) raf = requestAnimationFrame(paint)
    }
    const onLeave = () => el.removeAttribute("data-live")

    el.addEventListener("pointermove", onMove, { passive: true })
    el.addEventListener("pointerleave", onLeave, { passive: true })
    return () => {
      el.removeEventListener("pointermove", onMove)
      el.removeEventListener("pointerleave", onLeave)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div ref={ref} className="sf-grid-highlight">
      {children}
    </div>
  )
}
