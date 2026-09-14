"use client"

import Link from "next/link"
import { useLayoutEffect, useRef, useState } from "react"

export interface GateLegalItem {
  href: string
  label: string
}

/**
 * The policy strip, wrapping wherever it naturally needs to rather than in a
 * fixed split. CSS alone can draw a separator after every link but has no way
 * to know which one ends up last on a wrapped line — only the browser's own
 * layout knows that — so this measures it after paint and marks those links
 * for their dot to be suppressed. The true last link never carries one; CSS
 * still owns that part.
 *
 * The dot itself is drawn absolutely positioned in the gap between links, so
 * showing or hiding one cannot change where a line breaks. That matters: if it
 * could, hiding a dot would reflow the strip, the observer below would fire
 * again, and the two would chase each other in a loop.
 */
export function LegalNav({
  items,
  ariaLabel,
}: {
  items: readonly GateLegalItem[]
  ariaLabel: string
}) {
  const navRef = useRef<HTMLElement>(null)
  const [rowEnds, setRowEnds] = useState<boolean[]>(() => items.map(() => false))

  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return

    const measure = () => {
      const links = Array.from(nav.querySelectorAll("a"))
      if (links.length === 0) return
      const tops = links.map((a) => a.offsetTop)
      // A link ends its line when the next one starts a new offsetTop — except
      // the very last link, which never draws a dot regardless.
      const next = links.map((_, i) => i < links.length - 1 && tops[i] !== tops[i + 1])
      setRowEnds((prev) =>
        prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next,
      )
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    return () => observer.disconnect()
  }, [])

  return (
    <nav className="sf-plate sf-plate--legal" aria-label={ariaLabel} ref={navRef}>
      {items.map((item, index) => (
        <Link
          key={item.href}
          href={item.href}
          className={rowEnds[index] ? "sf-plate-rowend" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
