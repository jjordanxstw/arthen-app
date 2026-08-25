"use client"

import type { ReactNode } from "react"
import { useEffect, useRef } from "react"

/**
 * Marquee track whose playback rate follows scroll velocity, decaying back
 * to 1 via rAF. Under prefers-reduced-motion the CSS animation is off and
 * getAnimations() is empty, so this bails to a static strip.
 */
export function MarqueeTrack({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const animation = el.getAnimations()[0]
    if (!animation) return

    let lastY = window.scrollY
    let lastTime = performance.now()
    let target = 1
    let raf = 0

    const tick = () => {
      raf = requestAnimationFrame(() => {
        const rate = animation.playbackRate + (target - animation.playbackRate) * 0.12
        animation.playbackRate = rate
        target = Math.max(1, target * 0.94)
        if (Math.abs(rate - 1) > 0.02 || target > 1.02) tick()
        else {
          animation.playbackRate = 1
          raf = 0
        }
      })
    }
    const onScroll = () => {
      const now = performance.now()
      const dy = Math.abs(window.scrollY - lastY)
      const dt = Math.max(now - lastTime, 1)
      lastY = window.scrollY
      lastTime = now
      target = Math.min(1 + (dy / dt) * 4, 6)
      if (!raf) tick()
    }

    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      if (raf) cancelAnimationFrame(raf)
      animation.playbackRate = 1
    }
  }, [])

  return (
    <div ref={ref} className="sf-marquee-track">
      {children}
    </div>
  )
}
