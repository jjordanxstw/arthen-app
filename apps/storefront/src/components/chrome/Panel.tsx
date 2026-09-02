"use client"

import { usePathname } from "next/navigation"
import type { ReactNode, RefObject } from "react"
import { useEffect, useRef } from "react"

/**
 * The chrome, continued downward.
 *
 * Both the filter and the menu open as one of these rather than as a drawer:
 * same ground as the band above them, no backdrop, nothing covered. They push
 * what is under them down instead of floating over it, so the wordmark and the
 * cart never leave and the visitor never loses their place.
 *
 * That is why this is not the `Drawer` primitive. A drawer is a dialog — it
 * traps focus, inerts the page behind it, and takes the top layer, all of
 * which are exactly wrong when the point is that the rest of the chrome stays
 * usable. This is the APG *disclosure* pattern: a labelled region, a trigger
 * that owns `aria-expanded` and `aria-controls`, and no more.
 */
export function Panel({
  id,
  open,
  onClose,
  variant,
  labelledBy,
  triggerRef,
  lockScroll = false,
  closeAbove,
  children,
}: {
  id: string
  open: boolean
  onClose: () => void
  variant: "filter" | "menu"
  labelledBy?: string
  /** Focus goes back here when the panel closes, disclosure-style. */
  triggerRef: RefObject<HTMLButtonElement | null>
  lockScroll?: boolean
  /** A media query that, once it starts matching, closes the panel. */
  closeAbove?: string
  children: ReactNode
}) {
  const panelRef = useRef<HTMLElement>(null)
  const pathname = usePathname()
  const lastPath = useRef(pathname)
  const wasOpen = useRef(open)

  // Open: take focus, so the next Tab lands in the panel and a screen reader
  // is told where it now is. Close: hand focus back to the trigger — but only
  // if nothing else has claimed it, so a click on some other control outside
  // is not immediately undone.
  useEffect(() => {
    if (open === wasOpen.current) return
    wasOpen.current = open
    if (open) {
      panelRef.current?.focus()
      return
    }
    if (document.activeElement === document.body) triggerRef.current?.focus()
  }, [open, triggerRef])

  // A press anywhere else dismisses it — the same gesture the Listbox popup
  // already answers to, so the two read as one system.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      onClose()
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [open, onClose, triggerRef])

  // Following a link out of the menu should not leave the menu standing open
  // over wherever it took you.
  useEffect(() => {
    if (pathname === lastPath.current) return
    lastPath.current = pathname
    if (open) onClose()
  }, [pathname, open, onClose])

  // An open phone menu must not survive a resize into the width where the room
  // row is drawn again — CSS would hide it, leaving aria-expanded lying.
  useEffect(() => {
    if (!open || !closeAbove) return
    const query = window.matchMedia(closeAbove)
    const onChange = () => {
      if (query.matches) onClose()
    }
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [open, closeAbove, onClose])

  useEffect(() => {
    if (!lockScroll || !open) return
    const root = document.documentElement
    root.dataset.panelLocked = "true"
    return () => {
      delete root.dataset.panelLocked
    }
  }, [lockScroll, open])

  // Escape closes — unless something inside already answered it. The Listbox
  // calls preventDefault() on its own Escape without stopping propagation, so
  // without this guard dismissing a dropdown would tear down the whole panel
  // and throw away the draft filters with it. React's own handlers run at the
  // root container, which is inside the document, so by the time this fires
  // defaultPrevented already tells the truth.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      event.preventDefault()
      onClose()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  return (
    // A section rather than a div, so the panel can carry the name its trigger
    // gives it. Always mounted, so the trigger's aria-controls always resolves
    // to a real element; only the contents come and go.
    <section
      id={id}
      ref={panelRef}
      className={`sf-panel sf-panel--${variant}`}
      hidden={!open}
      tabIndex={-1}
      aria-labelledby={labelledBy}
    >
      {open ? children : null}
    </section>
  )
}
