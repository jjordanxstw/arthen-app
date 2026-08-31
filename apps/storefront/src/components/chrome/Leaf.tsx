"use client"

import { usePathname } from "next/navigation"
import { type ReactNode, useEffect, useRef } from "react"
import { PageTransition } from "@/components/PageTransition"
import { isCover } from "@/lib/rooms"

/**
 * The leaf of the bound volume.
 *
 * Every room but the cover is a page in a book: the masthead, the room rule
 * and the colophon are the binding and hold perfectly still, and a click on
 * the nav changes only what sits between them. `data-bound` is the switch —
 * app.css uses it to stop the document scrolling and hand the overflow to
 * this element instead, so a long policy reads as a fuller page rather than
 * a longer website.
 *
 * The cover (`/`) opts out: it owns the gate and its own vertical sequence.
 * The volume is also off below 1024px, where a locked viewport would hide
 * content behind a scroller with no visible edge — that rule lives in CSS.
 */
export function Leaf({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const bound = !isCover(pathname)
  const ref = useRef<HTMLElement>(null)
  const shown = useRef(pathname)

  // The document no longer scrolls, so Next's scroll restoration has nothing
  // to reset. A turned page has to start at the top of the new leaf — but
  // only a turn: on first paint the browser is already where it should be.
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    ref.current?.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <main id="main" className="sf-main" data-bound={bound || undefined} ref={ref}>
      <PageTransition>{children}</PageTransition>
    </main>
  )
}
