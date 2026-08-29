"use client"

import { useEffect, useRef } from "react"
import { prefersReducedMotion } from "./motion-guards"

const GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789/\\|-_·"

/** One frame of the resolve: the first `frame/totalFrames` of the text
 *  settled, the rest still noise. Shared by every scrambling surface. */
export function scrambleStep(text: string, frame: number, totalFrames: number): string {
  const settled = Math.floor((frame / totalFrames) * text.length)
  let out = text.slice(0, settled)
  for (let i = settled; i < text.length; i += 1) {
    const char = text[i]
    out += char === " " ? " " : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
  }
  return out
}

export type ScrambleTrigger = "mount" | "inview" | "hover"

/**
 * The one text-scramble the whole site shares (~vanilla, no deps). Attach the
 * returned ref to an element whose textContent IS the final text — the real
 * words are server-rendered, so no-JS, crawlers, and reduced-motion all read
 * the finished copy; the effect only repaints it character by character.
 *
 * Triggers: "mount" resolves once on hydration, "inview" once when scrolled
 * into view, "hover" re-scrambles on every pointer entry or keyboard focus.
 */
export function useScramble<T extends HTMLElement>(
  text: string,
  trigger: ScrambleTrigger = "mount",
) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || text.length === 0) return
    if (prefersReducedMotion()) return

    let interval: number | undefined

    const run = () => {
      if (interval !== undefined) return
      let frame = 0
      const totalFrames = Math.min(24, text.length * 3)
      interval = window.setInterval(() => {
        frame += 1
        el.textContent = scrambleStep(text, frame, totalFrames)
        if (frame >= totalFrames) {
          el.textContent = text
          window.clearInterval(interval)
          interval = undefined
        }
      }, 30)
    }

    let cleanupTrigger: (() => void) | undefined

    if (trigger === "mount") {
      run()
    } else if (trigger === "inview") {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              run()
              observer.disconnect()
            }
          }
        },
        { rootMargin: "0px 0px -10% 0px" },
      )
      observer.observe(el)
      cleanupTrigger = () => observer.disconnect()
    } else {
      const enter = () => run()
      el.addEventListener("pointerenter", enter)
      el.addEventListener("focus", enter)
      cleanupTrigger = () => {
        el.removeEventListener("pointerenter", enter)
        el.removeEventListener("focus", enter)
      }
    }

    return () => {
      cleanupTrigger?.()
      if (interval !== undefined) window.clearInterval(interval)
      el.textContent = text
    }
  }, [text, trigger])

  return ref
}
