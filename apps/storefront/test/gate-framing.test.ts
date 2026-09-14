import { describe, expect, it } from "vitest"
import { resolveFraming } from "@/components/gate/pixel/framing"

// The panel's measured boxes decide where the figure lands, not the
// breakpoint: beside a panel at the edge, above and below a centred one.

const leftPanel = [
  { x: 112, y: 380, width: 288, height: 48 },
  { x: 112, y: 440, width: 288, height: 200 },
]

describe("resolveFraming", () => {
  it("aims at the centre of the free width beside a left panel", () => {
    const framing = resolveFraming({
      width: 1440,
      height: 900,
      keepOut: leftPanel,
      breakpoint: "desktop",
    })
    expect(framing.layout).toBe("side")
    expect(framing.shiftX).toBeCloseTo(0.278, 2)
    expect(framing.bandScale).toBe(0)
    expect(framing.reachWeight).toBe(0)
  })

  it("never shifts past half-way to the edge", () => {
    const framing = resolveFraming({
      width: 768,
      height: 1024,
      keepOut: leftPanel,
      breakpoint: "tablet",
    })
    expect(framing.layout).toBe("side")
    expect(framing.shiftX).toBe(0.5)
  })

  it("uses the bands above and below a centred panel", () => {
    const column = [
      { x: 51, y: 190, width: 288, height: 48 },
      { x: 51, y: 250, width: 288, height: 340 },
    ]
    const framing = resolveFraming({
      width: 390,
      height: 844,
      keepOut: column,
      breakpoint: "mobile",
    })
    expect(framing.layout).toBe("centred")
    expect(framing.shiftX).toBe(0)
    expect(framing.ndcTop).toBeCloseTo(0.775, 3)
    expect(framing.ndcBottom).toBeCloseTo(-0.699, 3)
    expect(framing.bandScale).toBe(1)
    expect(framing.reachWeight).toBe(1)
  })

  it("treats a phone held sideways, panel at the edge, as a side layout", () => {
    const framing = resolveFraming({
      width: 844,
      height: 390,
      keepOut: leftPanel,
      breakpoint: "mobile",
    })
    expect(framing.layout).toBe("side")
    expect(framing.shiftX).toBeGreaterThan(0.4)
    expect(framing.shiftX).toBeLessThanOrEqual(0.5)
  })

  it("falls back to a gentle offset when the panel cannot be measured", () => {
    const framing = resolveFraming({ width: 1440, height: 900, keepOut: [], breakpoint: "desktop" })
    expect(framing.layout).toBe("side")
    expect(framing.shiftX).toBe(0.2)
    expect(framing.bandScale).toBe(0)
  })
})
