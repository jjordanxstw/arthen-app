import { cache } from "react"
import { copy } from "@/copy"
import { fetchCollections } from "./api"

/**
 * The museum's floor plan. The storefront is presented as an institution —
 * galleries you walk into, rooms you visit, an atelier behind the work —
 * and this is the one place that map is written down. The header shows a
 * slice of it; the directory overlay shows all of it.
 *
 * Galleries come from live collection data so a new drop appears in the
 * directory the moment the owner publishes it. Everything else is fixed
 * because it is architecture, not content: these are the rooms the building
 * has, and each one is a route that exists.
 */

export interface DirectoryEntry {
  label: string
  href: string
  /** A wall-label second line — a collection's own description, or a hint. */
  note: string | null
}

export interface DirectoryWing {
  key: string
  title: string
  /** Galleries carry room numbers; the service rooms do not. */
  numbered: boolean
  entries: DirectoryEntry[]
}

export interface NavRoom {
  label: string
  href: string
}

/**
 * The header's room row: whatever the owner put in Settings → Navigation,
 * followed by the rooms the building always has. Deduped by href and capped
 * so the row never wraps — the rest live in the directory.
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

export const getDirectory = cache(async (): Promise<DirectoryWing[]> => {
  let galleries: DirectoryEntry[] = []
  try {
    const { items } = await fetchCollections()
    galleries = items.map((collection) => ({
      label: collection.name,
      href: `/collections/${collection.slug}`,
      note: collection.description,
    }))
  } catch (error) {
    // The directory is chrome: a catalogue outage must not take the menu
    // down with it. The permanent rooms below still get the visitor around.
    console.error("directory: collections unavailable", error)
  }

  return [
    {
      key: "galleries",
      title: copy.museum.galleries,
      numbered: true,
      entries: [
        { label: copy.collections.all, href: "/collections/all", note: copy.museum.allWorksNote },
        ...galleries,
      ],
    },
    {
      key: "rooms",
      title: copy.museum.rooms,
      numbered: false,
      entries: [
        { label: copy.nav.lookbook, href: "/lookbook", note: copy.museum.lookbookNote },
        { label: copy.museum.indexRoom, href: "/search", note: copy.museum.indexNote },
        { label: copy.museum.waitlistRoom, href: "/waitlist", note: copy.museum.waitlistNote },
      ],
    },
    {
      key: "atelier",
      title: copy.museum.atelier,
      numbered: false,
      entries: [
        { label: copy.footer.about, href: "/pages/about", note: null },
        { label: copy.footer.preorderPolicy, href: "/pages/pre-order-policy", note: null },
      ],
    },
    {
      key: "visitor",
      title: copy.museum.visitor,
      numbered: false,
      entries: [
        { label: copy.footer.orderTracking, href: "/order", note: null },
        { label: copy.footer.shippingPolicy, href: "/pages/shipping-policy", note: null },
        { label: copy.footer.returnsPolicy, href: "/pages/returns-policy", note: null },
        { label: copy.footer.privacy, href: "/pages/privacy-policy", note: null },
        { label: copy.footer.terms, href: "/pages/terms-of-service", note: null },
      ],
    },
  ]
})
