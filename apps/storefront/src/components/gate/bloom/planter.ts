/**
 * Click-to-plant. The one pointer input the garden takes: a click on bare
 * ground grows a flower there, which holds for a while and then wilts away.
 *
 * Planted flowers are mini-fields riding beside the host's — they share its
 * lattice, claim table, layer canvas, palette and pausable clock, and never
 * touch its typed arrays. Rasterising happens off the frame, inside an idle
 * callback with a short timeout, so a tap on a slow device never lands a long
 * task inside rAF; the flower starts blooming a beat after the tap instead.
 *
 * Budget: at most `MAX_PLANTED` alive at once, one accepted click per
 * `DEBOUNCE_MS`, and only a click whose lattice neighbourhood is truly bare
 * plants at all — clicking a flower, the panel, or a link does nothing.
 */

import { BLOOM_ROLE_INKS, bloomConfig } from "./config"
import type { Plot } from "./garden"
import type { BloomPalette } from "./renderer"
import { drawLanding, drawLeaving, stamp, unstamp } from "./renderer"
import { SPECIES, seededRandom } from "./species"
import { type Box, buildSingle, type DotField, releaseCells } from "./stipple"

const PLANT = bloomConfig.plant
/** A single flower is watched going in, so it goes in slower than a garden. */
const PLANT_CONFIG = {
  ...bloomConfig,
  reveal: { ...bloomConfig.reveal, dotsPerSecond: PLANT.revealDotsPerSecond },
}

interface Planted {
  field: DotField
  /** The claim table the flower wrote itself into. */
  cells: Int32Array
  /** Host-clock ms when it started growing. */
  born: number
  /** How long it stands before unpicking itself, ms. */
  hold: number
  revealed: number
  settled: number
  erasing: number
  cut: number
  cleared: number
}

export interface PlanterAttachment {
  field: DotField
  view: { width: number; height: number }
  layerCtx: CanvasRenderingContext2D
  palette: BloomPalette
  keepOut?: Box[]
}

export interface Planter {
  /** Rebind after every host build — the old lattice and layer are gone. */
  attach(next: PlanterAttachment): void
  /**
   * Try to grow a flower at (x, y), host-relative px. Returns whether the
   * click was accepted; the flower itself lands after an idle beat. With
   * `instant` (reduced motion) it is stamped complete instead of animated.
   */
  tryPlant(x: number, y: number, instant?: boolean): boolean
  /**
   * Grow a flower the layout already planned — the needle's way in. Skips the
   * click debounce (the needle earned this spot by walking to it) but keeps
   * every other guard.
   */
  plant(plot: Plot, instant?: boolean, hold?: number): boolean
  /** Advance schedules and stamp/unstamp the layer. Call before paint. */
  settle(elapsed: number): void
  /** Draw the dots still moving. Call after paint, on the visible ctx. */
  draw(ctx: CanvasRenderingContext2D, elapsed: number): void
  count(): number
  /** Forget everything — the host replanted and owns a fresh claim table. */
  clearAll(): void
}

export function createPlanter(
  scratch: CanvasRenderingContext2D,
  getElapsed: () => number,
  /** Repaint hook for instant plants, when no loop is running to show them. */
  repaint?: () => void,
): Planter {
  const flowers: Planted[] = []
  let attached: PlanterAttachment | null = null
  /** Bumped by attach/clearAll so a pending idle build from before is void. */
  let generation = 0
  let pending = 0
  let lastAccept = 0
  let speciesCursor = Math.floor(Math.random() * SPECIES.length)

  const neighborhoodBare = (field: DotField, x: number, y: number): boolean => {
    const gx = Math.floor(x / field.spacing)
    const gy = Math.floor(y / field.spacing)
    const CLEAR_CELLS = PLANT.clearCells
    for (let dy = -CLEAR_CELLS; dy <= CLEAR_CELLS; dy += 1) {
      for (let dx = -CLEAR_CELLS; dx <= CLEAR_CELLS; dx += 1) {
        const cx = gx + dx
        const cy = gy + dy
        if (cx < 0 || cy < 0 || cx >= field.cols || cy >= field.rows) continue
        if ((field.cellIndex[cy * field.cols + cx] as number) !== -1) return false
      }
    }
    return true
  }

  const inKeepOut = (x: number, y: number, boxes?: Box[]): boolean => {
    if (!boxes) return false
    for (const box of boxes) {
      if (
        x >= box.x - bloomConfig.clearing.padPx &&
        x <= box.x + box.width + bloomConfig.clearing.padPx &&
        y >= box.y - bloomConfig.clearing.padPx &&
        y <= box.y + box.height + bloomConfig.clearing.padPx
      ) {
        return true
      }
    }
    return false
  }

  const makePlot = (x: number, y: number, view: { width: number; height: number }): Plot => {
    const seed = ((Math.round(x) * 0x9e37) ^ (Math.round(y) * 0x85eb) ^ Date.now()) >>> 0
    const rand = seededRandom(seed)
    const short = Math.min(view.width, view.height)
    // A band grows a flower most of its own height; a full section grows one
    // at garden scale. Clamped so a plant is never a speck and never a giant.
    const size = Math.min(280, Math.max(48, short < 320 ? short * 0.8 : short * 0.22))
    // Body inks dealt the way the garden deals them: one dominant, accents
    // drawn without replacement (see planGarden).
    const petal = BLOOM_ROLE_INKS.petal
    const lead = Math.floor(rand() * petal.length)
    const rest = petal.filter((_, i) => i !== lead)
    for (let i = rest.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1))
      const swap = rest[i] as number
      rest[i] = rest[j] as number
      rest[j] = swap
    }
    speciesCursor = (speciesCursor + 1) % SPECIES.length
    return {
      x,
      y,
      size,
      tilt: (rand() - 0.5) * 2 * bloomConfig.tilt,
      species: speciesCursor,
      inks: [petal[lead] as number, ...rest.slice(0, bloomConfig.mix.bodyInks - 1)],
      seed,
    }
  }

  const build = (plot: Plot, instant: boolean, hold: number) => {
    const site = attached
    if (!site) return
    const maker = SPECIES[plot.species % SPECIES.length]
    if (!maker) return
    const field = buildSingle(
      plot,
      maker,
      site.field,
      site.view,
      scratch,
      PLANT_CONFIG,
      site.keepOut,
    )
    if (!field) return
    const planted: Planted = {
      field,
      cells: site.field.cellIndex,
      born: getElapsed(),
      hold,
      revealed: 0,
      settled: 0,
      erasing: 0,
      cut: 0,
      cleared: 0,
    }
    if (instant) {
      // Reduced motion: the art responds, the motion does not. The flower is
      // stamped complete and stays — a wilt is motion too.
      stamp(site.layerCtx, field, 0, field.count, site.palette)
      planted.revealed = field.count
      planted.settled = field.count
      planted.born = Number.NEGATIVE_INFINITY
      flowers.push(planted)
      repaint?.()
      return
    }
    flowers.push(planted)
  }

  /**
   * Rasterising one flower is a few ms of `getImageData` — real work, but not
   * frame work. It goes to an idle callback with a short timeout so it never
   * lands inside rAF, and the generation stamp voids it if the garden was
   * rebuilt while it waited.
   */
  const queue = (plot: Plot, instant: boolean, hold: number): boolean => {
    const born = generation
    pending += 1
    const land = () => {
      pending -= 1
      if (born !== generation) return
      build(plot, instant, hold)
    }
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(land, { timeout: 120 })
    } else {
      window.setTimeout(land, 1)
    }
    return true
  }

  return {
    attach(next) {
      attached = next
      generation += 1
      flowers.length = 0
    },

    tryPlant(x, y, instant = false) {
      const site = attached
      if (!site) return false
      if (flowers.length + pending >= PLANT.maxAlive) return false
      const now = performance.now()
      if (now - lastAccept < PLANT.debounceMs) return false
      if (x < 0 || y < 0 || x >= site.view.width || y >= site.view.height) return false
      if (inKeepOut(x, y, site.keepOut)) return false
      if (!neighborhoodBare(site.field, x, y)) return false
      lastAccept = now
      return queue(makePlot(x, y, site.view), instant, PLANT.holdMs)
    },

    plant(plot, instant = false, hold = PLANT.needleHoldMs) {
      const site = attached
      if (!site) return false
      if (flowers.length + pending >= PLANT.maxAlive) return false
      if (!neighborhoodBare(site.field, plot.x, plot.y)) return false
      return queue(plot, instant, hold)
    },

    settle(elapsed) {
      const site = attached
      if (!site) return
      const popMs = Math.max(bloomConfig.reveal.popMs, 1)
      for (let i = flowers.length - 1; i >= 0; i -= 1) {
        const f = flowers[i] as Planted
        const field = f.field
        const local = elapsed - f.born
        while (f.revealed < field.count && (field.appearAt[f.revealed] as number) <= local) {
          f.revealed += 1
        }
        let landed = f.settled
        while (landed < f.revealed && local - (field.appearAt[landed] as number) >= popMs) {
          landed += 1
        }
        if (landed > f.settled) {
          stamp(site.layerCtx, field, f.settled, landed, site.palette)
          f.settled = landed
        }
        if (f.born === Number.NEGATIVE_INFINITY) continue

        const eraseStart = field.durationMs + popMs + f.hold
        if (f.settled >= field.count && local >= eraseStart) {
          const eraseElapsed = local - eraseStart
          while (
            f.erasing < field.count &&
            (field.vanishAt[field.count - 1 - f.erasing] as number) <= eraseElapsed
          ) {
            f.erasing += 1
          }
          unstamp(site.layerCtx, field, field.count - f.erasing, field.count - f.cut)
          f.cut = f.erasing
          while (
            f.cleared < f.erasing &&
            eraseElapsed - (field.vanishAt[field.count - 1 - f.cleared] as number) >= popMs
          ) {
            f.cleared += 1
          }
          if (f.cleared >= field.count) {
            releaseCells(field, f.cells)
            flowers.splice(i, 1)
          }
        }
      }
    },

    draw(ctx, elapsed) {
      const site = attached
      if (!site) return
      const popMs = Math.max(bloomConfig.reveal.popMs, 1)
      for (const f of flowers) {
        const field = f.field
        const local = elapsed - f.born
        if (f.revealed > f.settled) {
          drawLanding(ctx, field, local, f.settled, f.revealed, site.palette, popMs)
        }
        if (f.erasing > f.cleared) {
          const eraseElapsed = local - (field.durationMs + popMs + f.hold)
          drawLeaving(
            ctx,
            field,
            eraseElapsed,
            field.count - f.erasing,
            field.count - f.cleared,
            site.palette,
            popMs,
          )
        }
      }
    },

    count() {
      return flowers.length + pending
    },

    clearAll() {
      generation += 1
      flowers.length = 0
    },
  }
}
