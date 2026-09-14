"use client"

import { usePathname } from "next/navigation"

/**
 * Static film grain over the whole viewport — a tiled noise texture at token
 * opacity. Deliberately does not animate (animated grain is a paint tax on
 * every frame; still grain reads the same and costs one composite layer).
 * Kept off the money pages: nothing decorative belongs over a payment form
 * or a QR code someone is trying to scan.
 */
const DENYLIST = [/^\/checkout(?:\/|$)/, /^\/pay(?:\/|$)/]

export function GrainOverlay() {
  const pathname = usePathname()
  if (DENYLIST.some((route) => route.test(pathname))) return null
  return <div className="sf-grain" aria-hidden="true" />
}
