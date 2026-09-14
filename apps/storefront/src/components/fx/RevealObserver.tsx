"use client"

import type { ReactNode } from "react"
import { useEffect, useRef } from "react"

/**
 * Scroll-linked reveal: one IntersectionObserver, fade + small rise handled
 * by CSS. Content is fully visible with no JS or under prefers-reduced-motion
 * — the wrapper only arms the effect when safe.
 *
 * Targets: [data-section] (home sections), [data-reveal] (any element on any
 * page), and [data-reveal-stagger] (a container whose direct children rise
 * one beat apart — the child delay comes from --reveal-index set here).
 */
export function RevealObserver({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const targets = el.querySelectorAll("[data-section], [data-reveal], [data-reveal-stagger]")
    if (targets.length === 0) return

    for (const target of targets) {
      if (target.hasAttribute("data-reveal-stagger")) {
        let index = 0
        for (const child of target.children) {
          // Capped so a long grid's tail never waits seconds to appear.
          ;(child as HTMLElement).style.setProperty("--reveal-index", String(Math.min(index, 10)))
          index += 1
        }
      }
    }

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
