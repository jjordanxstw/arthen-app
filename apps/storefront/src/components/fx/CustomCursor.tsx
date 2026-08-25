"use client"

import { useEffect, useRef } from "react"

const INTERACTIVE = "a, button, label, input, select, textarea, summary, [role='button']"

/**
 * Thin-circle cursor on fine-pointer desktops; expands over interactive
 * elements. rAF-coalesced style writes, no React state on the move path.
 * Never mounts on touch or under prefers-reduced-motion.
 */
export function CustomCursor() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    document.documentElement.setAttribute("data-custom-cursor", "")
    let x = -100
    let y = -100
    let raf = 0

    const paint = () => {
      raf = 0
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
    }
    const onMove = (event: PointerEvent) => {
      x = event.clientX
      y = event.clientY
      el.removeAttribute("data-hidden")
      if (!raf) raf = requestAnimationFrame(paint)
    }
    const onOver = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target?.closest?.(INTERACTIVE)) el.setAttribute("data-expanded", "")
      else el.removeAttribute("data-expanded")
    }
    const onLeave = () => el.setAttribute("data-hidden", "")

    window.addEventListener("pointermove", onMove, { passive: true })
    window.addEventListener("pointerover", onOver, { passive: true })
    document.documentElement.addEventListener("pointerleave", onLeave, { passive: true })
    return () => {
      document.documentElement.removeAttribute("data-custom-cursor")
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerover", onOver)
      document.documentElement.removeEventListener("pointerleave", onLeave)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return <div ref={ref} className="sf-cursor" data-hidden="" aria-hidden="true" />
}
