/**
 * Where the flowers stand.
 *
 * The viewport is cut into plots of roughly `plotSize`, one flower to a plot,
 * each nudged off centre and tilted so nothing lines up. Species are dealt
 * from a shuffled bag rather than picked at random, so on a small screen all
 * three still show up and on a large one they repeat evenly — that is the
 * "reuse the same flowers if there is room left" rule, made deterministic.
 *
 * The returned array is already in reveal order: the garden draws itself
 * plots[0] first, and one flower is finished before the next begins.
 *
 * Pure TypeScript — no DOM, no canvas.
 */

import type { bloomConfig } from "./config"
import { seededRandom } from "./species"

export interface Plot {
  /** Centre of the flower's bounding box, screen px. */
  x: number
  y: number
  /** Longest side of the flower's bounding box, screen px. */
  size: number
  /** Rotation about its own centre, radians. */
  tilt: number
  /** Index into SPECIES. */
  species: number
  /** Drives every random choice inside the flower. */
  seed: number
}

type Config = typeof bloomConfig

/**
 * Rows and columns for a viewport: as close to `plot` px per cell as the
 * count caps allow, trimming or growing whichever axis has the coarser cells
 * so the grid stays roughly square.
 */
export function plotGrid(
  width: number,
  height: number,
  plot: number,
  min: number,
  max: number,
): [number, number] {
  let cols = Math.max(1, Math.round(width / plot))
  let rows = Math.max(1, Math.round(height / plot))
  while (cols * rows > max && cols + rows > 2) {
    if (cols / Math.max(rows, 1) >= width / Math.max(height, 1)) cols -= 1
    else rows -= 1
    cols = Math.max(1, cols)
    rows = Math.max(1, rows)
  }
  while (cols * rows < min) {
    if (width / cols >= height / rows) cols += 1
    else rows += 1
  }
  return [cols, rows]
}

/** Fisher-Yates over a bag holding each species an equal number of times. */
function dealSpecies(count: number, kinds: number, rand: () => number): number[] {
  const bag: number[] = []
  for (let k = 0; bag.length < count; k += 1) bag.push(k % kinds)
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    const swap = bag[i] as number
    bag[i] = bag[j] as number
    bag[j] = swap
  }
  return bag
}

/** Sort key per order mode, in normalised 0–1 viewport space. */
function orderKey(mode: Config["order"], nx: number, ny: number, rand: number): number {
  if (mode === "random") return rand
  if (mode === "diagonal") return nx + ny
  if (mode === "spiral") {
    const dx = nx - 0.5
    const dy = ny - 0.5
    const angle = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)
    // Rings first, then around each ring — a spiral out of the panel.
    return Math.hypot(dx, dy) * 4 + angle
  }
  return 1 - ny // ground: the bottom of the screen grows first
}

/**
 * Farthest-first: after the opening flower, each next one is whichever plot
 * sits furthest from everything drawn so far, nudged by a little noise.
 *
 * A sort key cannot express this — the garden has to fill in jumps, and a
 * plain shuffle is not enough, because a shuffle happily lands two
 * neighbours back to back. This is what keeps the reveal from reading as
 * rows without ever looking merely random.
 */
function scatterOrder(plots: Plot[], rand: () => number): Plot[] {
  const n = plots.length
  if (n < 3) return plots
  const taken = new Uint8Array(n)
  /** Distance from each plot to the nearest one already drawn. */
  const nearest = new Float64Array(n).fill(Number.POSITIVE_INFINITY)
  const order: Plot[] = []
  let head = Math.floor(rand() * n) % n

  for (let step = 0; step < n; step += 1) {
    const chosen = plots[head] as Plot
    order.push(chosen)
    taken[head] = 1
    let best = -1
    let bestScore = -1
    for (let k = 0; k < n; k += 1) {
      if (taken[k] === 1) continue
      const plot = plots[k] as Plot
      const d = Math.hypot(plot.x - chosen.x, plot.y - chosen.y)
      if (d < (nearest[k] as number)) nearest[k] = d
      const score = (nearest[k] as number) * (0.82 + rand() * 0.36)
      if (score > bestScore) {
        bestScore = score
        best = k
      }
    }
    if (best < 0) break
    head = best
  }
  return order
}

export function planGarden(
  width: number,
  height: number,
  plotSize: number,
  config: Config,
  kinds: number,
  seed = 0x5eed,
): Plot[] {
  if (width <= 0 || height <= 0 || kinds <= 0) return []
  const rand = seededRandom(seed)
  const [cols, rows] = plotGrid(
    width,
    height,
    plotSize,
    config.bloomCount.min,
    config.bloomCount.max,
  )
  const cellW = width / cols
  const cellH = height / rows
  const base = Math.min(cellW, cellH)
  const [lo, hi] = config.bloomScale
  const species = dealSpecies(cols * rows, kinds, rand)

  const laid: { plot: Plot; key: number }[] = []
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const index = j * cols + i
      const x = (i + 0.5) * cellW + (rand() - 0.5) * cellW * config.plotJitter
      const y = (j + 0.5) * cellH + (rand() - 0.5) * cellH * config.plotJitter
      const plot: Plot = {
        x,
        y,
        size: base * (lo + rand() * (hi - lo)),
        tilt: (rand() - 0.5) * 2 * config.tilt,
        species: species[index] as number,
        seed: (seed ^ (index * 0x9e3779b1)) >>> 0,
      }
      laid.push({ plot, key: orderKey(config.order, x / width, y / height, rand()) })
    }
  }

  if (config.order === "scatter")
    return scatterOrder(
      laid.map((e) => e.plot),
      rand,
    )
  laid.sort((a, b) => a.key - b.key)
  return laid.map((entry) => entry.plot)
}
