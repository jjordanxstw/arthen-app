import { describe, expect, it } from "vitest"
import { currentRoom, headerRooms } from "@/lib/rooms"

// The header's room row is owner data plus the rooms the building always
// has. These pin the contract: the owner's order wins, nothing is listed
// twice, and the row never grows past what fits on one line.

describe("headerRooms", () => {
  const nav = [
    { label: "Shop", href: "/collections/all" },
    { label: "Collections", href: "/collections" },
  ]

  it("keeps the owner's rooms first, in their order", () => {
    const rooms = headerRooms(nav)
    expect(rooms.slice(0, 2)).toEqual(nav)
  })

  it("appends the permanent rooms", () => {
    const hrefs = headerRooms(nav).map((room) => room.href)
    expect(hrefs).toContain("/lookbook")
    expect(hrefs).toContain("/waitlist")
  })

  it("never lists an href twice, and the owner's label wins", () => {
    const rooms = headerRooms([{ label: "The lookbook", href: "/lookbook" }])
    expect(rooms.filter((room) => room.href === "/lookbook")).toHaveLength(1)
    expect(rooms[0]).toEqual({ label: "The lookbook", href: "/lookbook" })
  })

  it("caps the row so it cannot wrap", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      label: `Room ${i}`,
      href: `/pages/room-${i}`,
    }))
    expect(headerRooms(many)).toHaveLength(6)
    expect(headerRooms(many, 3)).toHaveLength(3)
  })

  it("still returns the permanent rooms when the owner has set none", () => {
    expect(headerRooms([]).map((room) => room.href)).toEqual(["/lookbook", "/waitlist"])
  })
})

// Which room the row marks as open. Sub-paths belong to their room, and
// where two rooms both match, the deeper one wins.

describe("currentRoom", () => {
  const rooms = [
    { label: "Shop", href: "/collections/all" },
    { label: "Collections", href: "/collections" },
    { label: "Order tracking", href: "/order" },
  ]

  it("marks an exact match", () => {
    expect(currentRoom(rooms, "/order")).toBe(2)
  })

  it("gives a sub-path to its room", () => {
    expect(currentRoom(rooms, "/collections/drop-01")).toBe(1)
    expect(currentRoom(rooms, "/order/AR-1042")).toBe(2)
  })

  it("prefers the deeper room when two of them match", () => {
    expect(currentRoom(rooms, "/collections/all")).toBe(0)
  })

  it("marks nothing on a page the row does not list", () => {
    expect(currentRoom(rooms, "/")).toBe(-1)
    expect(currentRoom(rooms, "/products/veil-01")).toBe(-1)
  })

  it("does not let a prefix bleed across a word boundary", () => {
    expect(currentRoom(rooms, "/orders-archive")).toBe(-1)
  })
})
