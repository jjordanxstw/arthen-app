"use client"

import { useEffect, useRef } from "react"

const GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789/\\|-_·"

/**
 * One-shot text scramble on mount (~vanilla, no deps). Renders the real text
 * on the server and under prefers-reduced-motion; otherwise resolves
 * character by character over ~0.7s.
 */
export function ScrambleText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || text.length === 0) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    let frame = 0
    const totalFrames = Math.min(24, text.length * 3)
    const interval = window.setInterval(() => {
      frame += 1
      const settled = Math.floor((frame / totalFrames) * text.length)
      let out = text.slice(0, settled)
      for (let i = settled; i < text.length; i += 1) {
        const char = text[i]
        out += char === " " ? " " : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
      }
      el.textContent = out
      if (frame >= totalFrames) {
        el.textContent = text
        window.clearInterval(interval)
      }
    }, 30)
    return () => window.clearInterval(interval)
  }, [text])

  return <span ref={ref}>{text}</span>
}
