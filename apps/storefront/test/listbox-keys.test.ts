import { listboxKeydown, typeaheadIndex } from "@arthen/ui"
import { describe, expect, it } from "vitest"

// The Listbox popup is driven entirely by this pure key map (APG select-only
// combobox). These tests pin the whole contract so a styling pass can never
// quietly break keyboard access.

const OPTIONS = [
  { value: "", label: "All" },
  { value: "s", label: "S" },
  { value: "m", label: "M" },
  { value: "xl", label: "XL" },
]

describe("listboxKeydown — closed", () => {
  const closed = { open: false, activeIndex: 2 }

  it("opens on ArrowDown/ArrowUp/Enter/Space at the current option", () => {
    for (const key of ["ArrowDown", "ArrowUp", "Enter", " "]) {
      expect(listboxKeydown(closed, key, false, 4)).toEqual({
        open: true,
        activeIndex: 2,
        commit: false,
        handled: true,
      })
    }
  })

  it("opens at the first option on Home and the last on End", () => {
    expect(listboxKeydown(closed, "Home", false, 4).activeIndex).toBe(0)
    expect(listboxKeydown(closed, "End", false, 4).activeIndex).toBe(3)
  })

  it("ignores unrelated keys", () => {
    expect(listboxKeydown(closed, "Tab", false, 4)).toMatchObject({
      open: false,
      handled: false,
      commit: false,
    })
  })
})

describe("listboxKeydown — open", () => {
  const at = (activeIndex: number) => ({ open: true, activeIndex })

  it("moves with the arrows and clamps at both ends", () => {
    expect(listboxKeydown(at(1), "ArrowDown", false, 4).activeIndex).toBe(2)
    expect(listboxKeydown(at(3), "ArrowDown", false, 4).activeIndex).toBe(3)
    expect(listboxKeydown(at(1), "ArrowUp", false, 4).activeIndex).toBe(0)
    expect(listboxKeydown(at(0), "ArrowUp", false, 4).activeIndex).toBe(0)
  })

  it("jumps with Home and End", () => {
    expect(listboxKeydown(at(2), "Home", false, 4).activeIndex).toBe(0)
    expect(listboxKeydown(at(1), "End", false, 4).activeIndex).toBe(3)
  })

  it("commits and closes on Enter, Space, and Alt+Arrow", () => {
    for (const [key, alt] of [
      ["Enter", false],
      [" ", false],
      ["ArrowUp", true],
      ["ArrowDown", true],
    ] as const) {
      expect(listboxKeydown(at(2), key, alt, 4)).toEqual({
        open: false,
        activeIndex: 2,
        commit: true,
        handled: true,
      })
    }
  })

  it("closes without committing on Escape", () => {
    expect(listboxKeydown(at(2), "Escape", false, 4)).toEqual({
      open: false,
      activeIndex: 2,
      commit: false,
      handled: true,
    })
  })

  it("commits on Tab but leaves the event for the browser", () => {
    expect(listboxKeydown(at(1), "Tab", false, 4)).toEqual({
      open: false,
      activeIndex: 1,
      commit: true,
      handled: false,
    })
  })
})

describe("listboxKeydown — empty options", () => {
  it("does nothing", () => {
    expect(listboxKeydown({ open: false, activeIndex: 0 }, "ArrowDown", false, 0).handled).toBe(
      false,
    )
  })
})

describe("typeaheadIndex", () => {
  it("finds the next label starting with the buffer, searching forward", () => {
    expect(typeaheadIndex(OPTIONS, "x", 0)).toBe(3)
    expect(typeaheadIndex(OPTIONS, "z", 0)).toBe(-1)
  })

  it("matches case-insensitively and on multi-char prefixes", () => {
    expect(typeaheadIndex(OPTIONS, "xl", 0)).toBe(3)
    expect(typeaheadIndex(OPTIONS, "al", 3)).toBe(0)
  })

  it("wraps past the end", () => {
    expect(typeaheadIndex(OPTIONS, "s", 3)).toBe(1)
  })

  it("cycles through matches when one character repeats", () => {
    const sizes = [
      { value: "s", label: "S" },
      { value: "sm", label: "Small" },
      { value: "so", label: "Sold" },
    ]
    expect(typeaheadIndex(sizes, "s", 0)).toBe(1)
    expect(typeaheadIndex(sizes, "ss", 1)).toBe(2)
    expect(typeaheadIndex(sizes, "sss", 2)).toBe(0)
  })

  it("returns -1 for an empty buffer", () => {
    expect(typeaheadIndex(OPTIONS, "", 0)).toBe(-1)
  })
})
