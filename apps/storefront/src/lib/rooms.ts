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
 * Deduped by href and capped so the row never wraps — the owner's order and
 * the owner's labels always win.
 */
export function headerRooms(nav: NavRoom[], limit = 6): NavRoom[] {
  const permanent: NavRoom[] = [{ label: copy.nav.lookbook, href: "/lookbook" }]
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
 * The whole floor plan, uncapped. The limit above exists only so the row fits
 * on one line; the menu panel gives every room its own line and has no such
 * problem, and a room the owner added seventh should still be reachable.
 */
export const allRooms = (nav: NavRoom[]): NavRoom[] => headerRooms(nav, Number.POSITIVE_INFINITY)

/**
 * Which room the visitor is standing in, or -1 when they are somewhere the
 * row does not list. A room owns its sub-paths, so a product page still
 * lights the gallery it hangs in — and the longest match wins, so a deeper
 * room beats a shallower one that shares its prefix.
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
