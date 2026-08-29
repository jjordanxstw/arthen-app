"use client"

import { useEffect, useRef } from "react"
import { prefersReducedMotion } from "@/components/fx/motion-guards"
import { scrambleStep } from "@/components/fx/useScramble"
import { copy } from "@/copy"

/**
 * The archive's command line: a bare prompt on a hairline, nothing else.
 * The placeholder resolves out of noise once on mount; desktop pointers get
 * the caret immediately. Submitting is the surrounding <Form>'s job.
 */
export function SearchTerminal({ defaultValue }: { defaultValue: string }) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && input.value === "") {
      input.focus({ preventScroll: true })
    }
    if (prefersReducedMotion()) return

    const target = copy.search.placeholder
    let frame = 0
    const totalFrames = Math.min(24, target.length * 3)
    const interval = window.setInterval(() => {
      frame += 1
      input.placeholder = scrambleStep(target, frame, totalFrames)
      if (frame >= totalFrames) {
        input.placeholder = target
        window.clearInterval(interval)
      }
    }, 30)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <div className="sf-terminal-row">
      <span className="sf-terminal-prompt" aria-hidden="true">
        {">"}
      </span>
      <label className="ui-visually-hidden" htmlFor="search-q">
        {copy.search.title}
      </label>
      <input
        ref={inputRef}
        id="search-q"
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={copy.search.placeholder}
        autoComplete="off"
        className="sf-terminal-input"
      />
      <button type="submit" className="sf-terminal-run">
        {copy.search.button}
      </button>
    </div>
  )
}
