"use client"

import { usePathname } from "next/navigation"
import { currentRoom, type NavRoom } from "@/lib/rooms"

/**
 * The page number, bottom of the leaf, where a book puts it. Decorative on
 * purpose — the room row already announces the open page to a screen reader
 * via aria-current, and repeating it here would only be noise. Nothing is
 * printed in the rooms the row does not list (the cover, a product page's
 * own gallery), because a folio you cannot count to is just a number.
 */
export function Folio({ rooms }: { rooms: NavRoom[] }) {
  const index = currentRoom(rooms, usePathname())
  if (index < 0) return null
  return (
    <p className="sf-folio" aria-hidden="true">
      {String(index + 1).padStart(2, "0")} / {String(rooms.length).padStart(2, "0")}
    </p>
  )
}
