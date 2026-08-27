"use client"

import type { ReactNode } from "react"
import { useEffect, useRef } from "react"

/**
 * Scroll-linked reveal for home sections: one IntersectionObserver, fade +
 * small rise handled by CSS. Sections are fully visible with no JS or under
 * prefers-reduced-motion — the wrapper only arms the effect when safe.
 */
export function RevealObserver({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const targets = el.querySelectorAll("[data-section]")
    if (targets.length === 0) return

    el.setAttribute("data-reveal-armed", "")
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-revealed", "")
            observer.unobserve(entry.target)
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    )
    for (const target of targets) observer.observe(target)
    return () => observer.disconnect()
  }, [])

  return <div ref={ref}>{children}</div>
}
