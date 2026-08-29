/**
 * Where the flowers stand.
 *
 * A garden is always the same handful of flowers — `bloomCount` of them,
 * whatever the screen — planted in three passes:
 *
 *   1. cut the viewport into more candidate plots than there are flowers,
 *      each nudged off centre and tilted so nothing lines up;
 *   2. pick the flowers' plots farthest-first, so they end up as far from one
 *      another as that lattice allows;
 *   3. size them all against the closest pair, so none can touch.
 *
 * Choosing rather than filling is what lets the count stay fixed while the
 * placement still looks unplanned, and it is what makes step 3 generous: the
 * flowers are already as far apart as they can be before anything is measured.
 *
 * Species are dealt from a shuffled bag rather than picked at random, so on a
 * small screen all three still show up and on a large one they repeat evenly.
 *
 * The returned array is already in reveal order: the garden draws itself
 * plots[0] first, and one flower is finished before the next begins.
 *
 * Pure TypeScript — no DOM, no canvas.
 */

import { BLOOM_ROLE_INKS, type BloomBreakpoint as Breakpoint, type bloomConfig } from "./config"
import { seededRandom } from "./species"

/** A rectangle the garden grows around, in the same px space as the plots. */
export interface KeepOut {
  x: number
  y: number
  width: number
  height: number
}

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
  /**
   * The `palette.petal` inks this flower's body is dealt, as indices into
   * `BLOOM_INKS` — the mixer picks between them per dot.
   */
  inks: number[]
  /** Drives every random choice inside the flower. */
  seed: number
}

/**
 * The dials the layout reads, widened from `typeof bloomConfig` on purpose.
 * The config is `as const`, so pinning it would pin every value to the literal
 * it happens to hold today and no caller — a test, a future density control —
 * could hand this a different tuning.
 */
type Config = {
  readonly plotSize: Readonly<Record<Breakpoint, number>>
  readonly plotPool: number
  readonly bloomCap: Readonly<Record<Breakpoint, number>>
  readonly bloomScale: readonly [number, number]
  readonly plotJitter: number
  readonly tilt: number
  readonly bloomCount: { readonly min: number; readonly max: number }
  readonly packing: { readonly reach: number; readonly spread: number }
  readonly keepClear: readonly number[]
  readonly mix: { readonly bodyInks: number }
  readonly order: (typeof bloomConfig)["order"]
}

/**
 * Rows and columns for a viewport: the grid holding between `min` and `max`
 * cells whose cells come out squarest, and among those the one nearest `plot`
 * px across.
 *
 * Every shape in range is tried rather than rounded into. Rounding the two
 * axes independently and then trimming an over-full grid cannot honour a tight
 * count — 1440x900 wants five columns of three, and no amount of trimming a
 * 3x2 reaches it — and a grid that misses its count by one is a flower missing
 * from the garden.
 */
export function plotGrid(
  width: number,
  height: number,
  plot: number,
  min: number,
  max: number,
): [number, number] {
  if (width <= 0 || height <= 0) return [1, 1]
  const aspect = width / height
  let best: [number, number] = [1, Math.max(1, min)]
  let bestScore = Number.POSITIVE_INFINITY
  for (let cols = 1; cols <= max; cols += 1) {
    for (let rows = Math.max(1, Math.ceil(min / cols)); cols * rows <= max; rows += 1) {
      // Both in log space, so being half the ideal costs what twice it does.
      const squareness = Math.abs(Math.log(cols / rows / aspect))
      const pitch = Math.abs(Math.log(Math.sqrt((width / cols) * (height / rows)) / plot))
      // Square cells first: a lopsided grid pins the flowers' size to its
      // short axis however close its cells are to the asking size.
      const score = squareness * 2 + pitch
      if (score < bestScore) {
        bestScore = score
        best = [cols, rows]
      }
    }
  }
  return best
}

/**
 * Fisher-Yates over a bag holding each of `kinds` an equal number of times —
 * used for both species and body ink, dealt as two separate, independent bags
 * so neither is ever fixed to the other.
 */
function dealBag(count: number, kinds: number, rand: () => number): number[] {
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
 * Farthest-first: after the opening plot, each next one is whichever candidate
 * sits furthest from everything taken so far, nudged by a little noise, until
 * `count` of them are picked.
 *
 * This does two jobs at once, and they turn out to be the same job. Picking
 * the widest-spread plots is what buys the flowers their size, and taking them
 * in that order is what keeps the reveal from reading as rows — a sort key
 * cannot express it, because the garden has to fill in jumps, and a plain
 * shuffle is not enough, because a shuffle happily lands two neighbours back
 * to back.
 *
 * The noise is deliberately slight. It exists so the same lattice does not
 * give the same picks every cycle, not to loosen the spacing.
 */
function pickSpread(plots: Plot[], count: number, rand: () => number): Plot[] {
  const n = plots.length
  if (n === 0 || count <= 0) return []
  if (count >= n && n < 3) return [...plots]
  const taken = new Uint8Array(n)
  /** Distance from each plot to the nearest one already taken. */
  const nearest = new Float64Array(n).fill(Number.POSITIVE_INFINITY)
  const order: Plot[] = []
  let head = Math.floor(rand() * n) % n

  for (let step = 0; step < count && step < n; step += 1) {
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
      const score = (nearest[k] as number) * (0.9 + rand() * 0.2)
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

/** How far a point stands clear of every box — 0 while it is inside one. */
function standoff(x: number, y: number, boxes: readonly KeepOut[]): number {
  let nearest = Number.POSITIVE_INFINITY
  for (const box of boxes) {
    const dx = Math.max(box.x - x, 0, x - (box.x + box.width))
    const dy = Math.max(box.y - y, 0, y - (box.y + box.height))
    const d = Math.hypot(dx, dy)
    if (d < nearest) nearest = d
  }
  return nearest
}

/**
 * Plots far enough off the panel to grow a whole flower, falling back through
 * `keepClear` until enough of them survive.
 *
 * The garden is drawn behind a panel whose ink it also has to keep clear of,
 * and a flower planted under one is not a quiet flower — it is a handful of
 * surviving dots that reads as debris. Since the count is fixed, keeping the
 * panel clear at plant time is what makes it a count of flowers you can see.
 *
 * The fallback matters as much as the rule: on a small screen the panel is
 * most of the page, and a standoff that cannot be met has to give way rather
 * than empty the garden.
 */
function offPanel(pool: Plot[], boxes: readonly KeepOut[], room: number, config: Config): Plot[] {
  if (boxes.length === 0) return pool
  for (const clear of config.keepClear) {
    const free = pool.filter((plot) => standoff(plot.x, plot.y, boxes) >= room * clear)
    if (free.length >= config.bloomCount.max) return free
  }
  return pool
}

/**
 * The largest a flower can be when every flower is that size and none of them
 * touch — the closest pair in the garden, shared out between the two of them.
 *
 * One ceiling for all of them rather than a size each: clipping flowers one by
 * one to the room their neighbours left is what used to leave a runt standing
 * next to a full-grown flower, and a runt of an airy species reads as a smudge
 * rather than as a small flower. A single ceiling cannot produce one.
 */
function clearanceCeiling(plots: Plot[], config: Config): number {
  const { reach, spread } = config.packing
  let nearest = Number.POSITIVE_INFINITY
  for (let i = 0; i < plots.length; i += 1) {
    for (let j = i + 1; j < plots.length; j += 1) {
      const a = plots[i] as Plot
      const b = plots[j] as Plot
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (d < nearest) nearest = d
    }
  }
  return nearest / (2 * reach * spread)
}

export function planGarden(
  width: number,
  height: number,
  breakpoint: Breakpoint,
  config: Config,
  kinds: number,
  seed = 0x5eed,
  keepOut: readonly KeepOut[] = [],
): Plot[] {
  if (width <= 0 || height <= 0 || kinds <= 0) return []
  const rand = seededRandom(seed)
  const { max } = config.bloomCount
  const [cols, rows] = plotGrid(
    width,
    height,
    config.plotSize[breakpoint],
    max,
    Math.max(max, Math.round(max * config.plotPool)),
  )
  const cellW = width / cols
  const cellH = height / rows

  const pool: Plot[] = []
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const index = j * cols + i
      pool.push({
        x: (i + 0.5) * cellW + (rand() - 0.5) * cellW * config.plotJitter,
        y: (j + 0.5) * cellH + (rand() - 0.5) * cellH * config.plotJitter,
        // Filled in below, once the chosen plots know how much room they have.
        size: 0,
        tilt: (rand() - 0.5) * 2 * config.tilt,
        species: 0,
        inks: [],
        seed: (seed ^ (index * 0x9e3779b1)) >>> 0,
      })
    }
  }

  const room = Math.min(width, height) * config.bloomCap[breakpoint]
  const usable = offPanel(pool, keepOut, room, config)
  // How many flowers this cycle plants — re-rolled each time round, so a
  // garden is not only re-arranged between cycles but re-counted.
  const { min } = config.bloomCount
  const want = min + Math.floor(rand() * (max - min + 1))

  const chosen = pickSpread(usable, Math.min(want, usable.length), rand)
  const [lo, hi] = config.bloomScale
  const top = Math.min(
    // The screen's patience for a single flower…
    room,
    // …and the room its closest neighbour left it. Not the pool cell: the
    // chosen plots stand cells apart, so a cell is no longer anyone's share.
    clearanceCeiling(chosen, config),
  )
  const species = dealBag(chosen.length, kinds, rand)
  // Body inks, dealt from their own bag so no species is fixed to a colour
  // and a repeated species does not repeat its palette — see `palette` in
  // config.ts.
  //
  // Only the *dominant* ink comes from the shared bag, which is what spreads
  // the bouquet evenly across a garden. The accents are then drawn without
  // replacement from what is left, because a flower dealt the same ink twice
  // spends an accent slot on the colour it already is.
  const petal = BLOOM_ROLE_INKS.petal
  const per = Math.max(1, Math.min(config.mix.bodyInks, petal.length))
  const bag = dealBag(chosen.length, petal.length, rand)
  for (let k = 0; k < chosen.length; k += 1) {
    const plot = chosen[k] as Plot
    plot.size = top * (lo + rand() * (hi - lo))
    plot.species = species[k] as number
    const rest = petal.filter((_, i) => i !== bag[k])
    for (let i = rest.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1))
      const swap = rest[i] as number
      rest[i] = rest[j] as number
      rest[j] = swap
    }
    plot.inks = [petal[bag[k] as number] as number, ...rest.slice(0, per - 1)]
  }

  // pickSpread already left them in the order scatter wants.
  if (config.order === "scatter") return chosen
  const keys = new Map(
    chosen.map((plot) => [plot, orderKey(config.order, plot.x / width, plot.y / height, rand())]),
  )
  return chosen.sort((a, b) => (keys.get(a) ?? 0) - (keys.get(b) ?? 0))
}
