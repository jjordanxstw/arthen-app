import { copy } from "@/copy"

/**
 * The room row — the whole of the site's navigation, now that the directory
 * overlay is gone. This is the one place the floor plan is written down:
 * whatever the owner put in Settings → Navigation, followed by the rooms the
 * building always has.
 */

export interface NavRoom {
  label: string
  href: string
}

/**
 * The cover. It owns the gate and its own vertical sequence, so it is the one
 * route the bound volume leaves alone — every other route is a leaf. Both the
 * chrome and the leaf itself branch on this, so it is written once.
 */
export function isCover(pathname: string): boolean {
  return pathname === "/"
}

/**
 * Deduped by href and capped so the row never wraps — the owner's order and
 * the owner's labels always win.
 */
export function headerRooms(nav: NavRoom[], limit = 6): NavRoom[] {
  const permanent: NavRoom[] = [
    { label: copy.nav.lookbook, href: "/lookbook" },
    { label: copy.museum.waitlistRoom, href: "/waitlist" },
  ]
  const seen = new Set<string>()
  const rooms: NavRoom[] = []
  for (const room of [...nav, ...permanent]) {
    if (seen.has(room.href)) continue
    seen.add(room.href)
    rooms.push(room)
  }
  return rooms.slice(0, limit)
}

/**
 * Which room the visitor is standing in, or -1 when they are somewhere the
 * row does not list. A room owns its sub-paths, so a product page still
 * lights the gallery it hangs in — and the longest match wins, so
 * /collections/all marks "shop" rather than the "collections" index above it.
 */
export function currentRoom(rooms: NavRoom[], pathname: string): number {
  let match = -1
  let matched = 0
  rooms.forEach((room, index) => {
    if (pathname !== room.href && !pathname.startsWith(`${room.href}/`)) return
    if (room.href.length <= matched) return
    match = index
    matched = room.href.length
  })
  return match
}
