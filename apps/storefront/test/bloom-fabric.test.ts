import { describe, expect, it } from "vitest"
import { bloomConfig } from "../src/components/gate/bloom/config"
import { buildFabric } from "../src/components/gate/bloom/fabric"
import { createNeedle } from "../src/components/gate/bloom/needle"

const TUNING = bloomConfig.fabric
const PITCH = 74

const make = (w = 900, h = 600) => {
  const fabric = buildFabric(w, h, PITCH, TUNING, [])
  if (!fabric) throw new Error("fabric failed to build")
  return fabric
}

/** Runs the cloth for a while at a steady 60fps. */
const settle = (fabric: ReturnType<typeof make>, frames: number, from = 0) => {
  let now = from
  for (let i = 0; i < frames; i += 1) {
    now += 16.7
    fabric.step(16.7, now, 0, 0, false)
  }
  return now
}

describe("fabric", () => {
  it("stretches a lattice across the box and pins its frame", () => {
    const fabric = make()
    expect(fabric.nodeCount).toBe(fabric.cols * fabric.rows)
    expect(fabric.cols).toBeGreaterThan(2)
    expect(fabric.rows).toBeGreaterThan(2)
    // The corners are the frame: they must still be exactly on it after a while.
    settle(fabric, 90)
    expect(fabric.x[0]).toBeCloseTo(0, 5)
    expect(fabric.y[0]).toBeCloseTo(0, 5)
    expect(fabric.x[fabric.nodeCount - 1]).toBeCloseTo(900, 5)
    expect(fabric.y[fabric.nodeCount - 1]).toBeCloseTo(600, 5)
  })

  it("breathes without ever wandering far from its rest shape", () => {
    // The clamp is what lets a settled flower stay burned into the layer
    // canvas: past a few px the embroidery stops belonging to the cloth.
    const fabric = make()
    const restX = Float32Array.from(fabric.x)
    const restY = Float32Array.from(fabric.y)
    settle(fabric, 400)
    let worst = 0
    for (let n = 0; n < fabric.nodeCount; n += 1) {
      const drift = Math.hypot(
        (fabric.x[n] as number) - (restX[n] as number),
        (fabric.y[n] as number) - (restY[n] as number),
      )
      if (drift > worst) worst = drift
    }
    expect(worst).toBeGreaterThan(0)
    expect(worst).toBeLessThanOrEqual(TUNING.maxDriftPx + 1e-3)
  })

  it("cuts every thread under the point, and only those", () => {
    const fabric = make()
    const middle = Math.floor(fabric.rows / 2) * fabric.cols + Math.floor(fabric.cols / 2)
    const before = fabric.openCuts()
    const killed = fabric.cutAt(fabric.x[middle] as number, fabric.y[middle] as number, 1000)
    expect(killed).toBeGreaterThan(0)
    expect(fabric.openCuts()).toBe(before + killed)
  })

  it("walls a node off when everything around it is cut, then lets it back in", () => {
    const fabric = make()
    const target = Math.floor(fabric.rows / 2) * fabric.cols + Math.floor(fabric.cols / 2)
    expect(fabric.route(0, target)).not.toBeNull()

    // Snip each of the four threads at its own midpoint, so only they die.
    for (const neighbour of [target - 1, target + 1, target - fabric.cols, target + fabric.cols]) {
      const mx = ((fabric.x[target] as number) + (fabric.x[neighbour] as number)) / 2
      const my = ((fabric.y[target] as number) + (fabric.y[neighbour] as number)) / 2
      fabric.cutAt(mx, my, 1000)
    }
    expect(fabric.route(0, target)).toBeNull()

    // Long enough later, the weave has mended and the way is open again.
    let mended = 0
    for (let i = 0; i < 12; i += 1) mended += fabric.heal(1000 + TUNING.healAfterMs + 1, false)
    expect(mended).toBeGreaterThan(0)
    expect(fabric.route(0, target)).not.toBeNull()
  })

  it("a forced mend opens exactly one thread at a time", () => {
    const fabric = make()
    const middle = Math.floor(fabric.rows / 2) * fabric.cols + Math.floor(fabric.cols / 2)
    fabric.cutAt(fabric.x[middle] as number, fabric.y[middle] as number, 0)
    const open = fabric.openCuts()
    expect(open).toBeGreaterThan(1)
    expect(fabric.heal(1, true)).toBe(1)
    expect(fabric.openCuts()).toBe(open - 1)
  })

  it("finds the nearest node to a plot, inside the lattice", () => {
    const fabric = make()
    for (const [x, y] of [
      [0, 0],
      [899, 599],
      [450, 300],
      [-40, 900],
    ] as const) {
      const node = fabric.nearestNode(x, y)
      expect(node).toBeGreaterThanOrEqual(0)
      expect(node).toBeLessThan(fabric.nodeCount)
    }
  })
})

describe("needle", () => {
  const walk = (
    needle: ReturnType<typeof createNeedle>,
    fabric: ReturnType<typeof make>,
    frames: number,
  ) => {
    let now = 0
    for (let i = 0; i < frames; i += 1) {
      now += 16.7
      fabric.step(16.7, now, 0, 0, false)
      needle.update(16.7, now, fabric)
    }
  }

  it("walks to the plot it was given and starts the flower there", () => {
    const fabric = make()
    const arrived: number[] = []
    const needle = createNeedle(bloomConfig.needle, (node) => arrived.push(node))
    const target = Math.floor(fabric.rows / 2) * fabric.cols + Math.floor(fabric.cols / 2)
    needle.setQueue([target])
    walk(needle, fabric, 600)
    expect(arrived).toContain(target)
    expect(needle.stranded()).toBe(false)
  })

  it("gives up on a plot it cannot reach, and says so", () => {
    const fabric = make()
    const target = Math.floor(fabric.rows / 2) * fabric.cols + Math.floor(fabric.cols / 2)
    for (const neighbour of [target - 1, target + 1, target - fabric.cols, target + fabric.cols]) {
      const mx = ((fabric.x[target] as number) + (fabric.x[neighbour] as number)) / 2
      const my = ((fabric.y[target] as number) + (fabric.y[neighbour] as number)) / 2
      fabric.cutAt(mx, my, 0)
    }
    const arrived: number[] = []
    const needle = createNeedle(bloomConfig.needle, (node) => arrived.push(node))
    needle.setQueue([target])
    walk(needle, fabric, 200)
    expect(arrived).toHaveLength(0)
    expect(needle.stranded()).toBe(true)
    // …and the plot is not forgotten: it is still owed once a way opens.
    expect(needle.waiting()).toBe(1)
  })
})
