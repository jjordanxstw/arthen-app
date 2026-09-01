import { describe, expect, it } from "vitest"
import { type DotField, releaseCells } from "../src/components/gate/bloom/stipple"

/**
 * The planted-flower contract: a mini-field writes its claims into the host's
 * `cellIndex`, and `releaseCells` hands exactly those cells back. The claim
 * values themselves are meaningless (only occupancy is ever read), so the
 * round-trip is the whole invariant.
 */

const SPACING = 4
const COLS = 10
const ROWS = 10

function miniField(cells: Array<[number, number]>, cellIndex: Int32Array): DotField {
  const count = cells.length
  const x = new Float32Array(count)
  const y = new Float32Array(count)
  for (let k = 0; k < count; k += 1) {
    const [gx, gy] = cells[k] as [number, number]
    x[k] = (gx + 0.5) * SPACING
    y[k] = (gy + 0.5) * SPACING
    cellIndex[gy * COLS + gx] = k
  }
  return {
    count,
    x,
    y,
    r: new Float32Array(count),
    appearAt: new Float32Array(count),
    cellIndex,
    cols: COLS,
    rows: ROWS,
    spacing: SPACING,
    flashAt: new Float32Array(count).fill(-1),
    flashMs: new Float32Array(count),
    slotDots: new Int32Array(0),
    slotStart: new Int32Array(2),
    slots: 1,
    maxFlashMs: 0,
    durationMs: 0,
    vanishAt: new Float32Array(count),
    eraseMs: 0,
    flowerFrom: Int32Array.from([0, count]),
    ink: new Uint8Array(count),
  }
}

describe("releaseCells", () => {
  it("frees exactly the cells the field claimed and no others", () => {
    const cellIndex = new Int32Array(COLS * ROWS).fill(-1)
    // A bystander claim from the host garden, on a cell the flower never took.
    cellIndex[0] = 7
    const field = miniField(
      [
        [2, 3],
        [5, 5],
        [9, 9],
      ],
      cellIndex,
    )

    releaseCells(field, cellIndex)

    expect(cellIndex[3 * COLS + 2]).toBe(-1)
    expect(cellIndex[5 * COLS + 5]).toBe(-1)
    expect(cellIndex[9 * COLS + 9]).toBe(-1)
    expect(cellIndex[0]).toBe(7)
  })

  it("survives dots whose cells fall outside the lattice after a resize", () => {
    const cellIndex = new Int32Array(COLS * ROWS).fill(-1)
    const field = miniField([[2, 2]], cellIndex)
    // Simulate a dot standing beyond a shrunken lattice.
    ;(field.x as Float32Array)[0] = COLS * SPACING * 3
    ;(field.y as Float32Array)[0] = ROWS * SPACING * 3
    expect(() => releaseCells(field, cellIndex)).not.toThrow()
  })
})
