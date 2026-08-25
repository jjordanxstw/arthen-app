/**
 * Pure Verlet cloth: a point grid with distance constraints that can tear.
 * No React, no DOM, no Canvas — testable in plain Node. Structure-of-arrays
 * on typed arrays so the per-frame loops stay allocation-free.
 *
 * The `as number` casts satisfy noUncheckedIndexedAccess: every index here
 * is constructed in-bounds, and the hot loops must stay branch-free.
 */

export interface ClothParams {
  gravity: number
  damping: number
  iterations: number
  tearThreshold: number
  dragRadius: number
  dragForce: number
  softPinWeight: number
  maxDisplacement: number
}

export const PIN_NONE = 0
export const PIN_HARD = 1
export const PIN_SOFT = 2

export class ClothEngine {
  readonly cols: number
  readonly rows: number
  readonly pointCount: number
  readonly constraintCount: number

  /** x0,y0,x1,y1,… current positions. */
  readonly pos: Float32Array
  /** Previous positions (verlet velocity store). */
  readonly prev: Float32Array
  /** PIN_NONE | PIN_HARD (top row) | PIN_SOFT (bottom corners). */
  readonly pinned: Uint8Array
  /** a0,b0,a1,b1,… point indices per constraint. */
  readonly pairs: Int32Array
  readonly rest: Float32Array
  /** 1 = intact, 0 = torn. Torn constraints are never solved again. */
  readonly alive: Uint8Array
  /** Point index → the constraint leaving it rightward (-1 on the last column). */
  readonly cellH: Int32Array
  /** Point index → the constraint leaving it downward (-1 on the last row). */
  readonly cellV: Int32Array

  private readonly params: ClothParams
  private lastMaxDelta = Number.POSITIVE_INFINITY

  constructor(cols: number, rows: number, width: number, height: number, params: ClothParams) {
    this.cols = cols
    this.rows = rows
    this.params = params
    this.pointCount = cols * rows
    this.constraintCount = rows * (cols - 1) + cols * (rows - 1)

    this.pos = new Float32Array(this.pointCount * 2)
    this.prev = new Float32Array(this.pointCount * 2)
    this.pinned = new Uint8Array(this.pointCount)
    this.pairs = new Int32Array(this.constraintCount * 2)
    this.rest = new Float32Array(this.constraintCount)
    this.alive = new Uint8Array(this.constraintCount)
    this.cellH = new Int32Array(this.pointCount).fill(-1)
    this.cellV = new Int32Array(this.pointCount).fill(-1)

    const spacingX = width / (cols - 1)
    const spacingY = height / (rows - 1)

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c
        const x = c * spacingX
        const y = r * spacingY
        this.pos[i * 2] = x
        this.pos[i * 2 + 1] = y
        this.prev[i * 2] = x
        this.prev[i * 2 + 1] = y
        if (r === 0) this.pinned[i] = PIN_HARD
      }
    }
    // Bottom corners lightly pinned so the sheet holds tension.
    this.pinned[(rows - 1) * cols] = PIN_SOFT
    this.pinned[rows * cols - 1] = PIN_SOFT

    let k = 0
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c
        if (c < cols - 1) {
          this.pairs[k * 2] = i
          this.pairs[k * 2 + 1] = i + 1
          this.rest[k] = spacingX
          this.alive[k] = 1
          this.cellH[i] = k
          k += 1
        }
        if (r < rows - 1) {
          this.pairs[k * 2] = i
          this.pairs[k * 2 + 1] = i + cols
          this.rest[k] = spacingY
          this.alive[k] = 1
          this.cellV[i] = k
          k += 1
        }
      }
    }
  }

  /** One frame: integrate, then solve constraints (tearing overstretched ones). */
  step(): void {
    const { gravity, damping, iterations, tearThreshold, maxDisplacement, softPinWeight } =
      this.params
    const { pos, prev, pinned, pairs, rest, alive } = this

    for (let i = 0; i < this.pointCount; i += 1) {
      if (pinned[i] === PIN_HARD) continue
      const ix = i * 2
      const iy = ix + 1
      const px = pos[ix] as number
      const py = pos[iy] as number
      let vx = (px - (prev[ix] as number)) * damping
      let vy = (py - (prev[iy] as number)) * damping
      // Explosion guard: no point moves further than maxDisplacement per step.
      if (vx > maxDisplacement) vx = maxDisplacement
      else if (vx < -maxDisplacement) vx = -maxDisplacement
      if (vy > maxDisplacement) vy = maxDisplacement
      else if (vy < -maxDisplacement) vy = -maxDisplacement
      prev[ix] = px
      prev[iy] = py
      pos[ix] = px + vx
      pos[iy] = py + vy + gravity
    }

    for (let pass = 0; pass < iterations; pass += 1) {
      for (let k = 0; k < this.constraintCount; k += 1) {
        if (alive[k] === 0) continue
        const a = pairs[k * 2] as number
        const b = pairs[k * 2 + 1] as number
        const ax = a * 2
        const ay = ax + 1
        const bx = b * 2
        const by = bx + 1
        const dx = (pos[bx] as number) - (pos[ax] as number)
        const dy = (pos[by] as number) - (pos[ay] as number)
        const dist = Math.max(Math.hypot(dx, dy), 1e-6)
        const restLength = rest[k] as number
        if (dist > restLength * tearThreshold) {
          alive[k] = 0
          continue
        }
        const diff = (restLength - dist) / dist
        const offX = dx * diff * 0.5
        const offY = dy * diff * 0.5
        const aw = pinned[a] === PIN_HARD ? 0 : pinned[a] === PIN_SOFT ? softPinWeight : 1
        const bw = pinned[b] === PIN_HARD ? 0 : pinned[b] === PIN_SOFT ? softPinWeight : 1
        pos[ax] = (pos[ax] as number) - offX * aw
        pos[ay] = (pos[ay] as number) - offY * aw
        pos[bx] = (pos[bx] as number) + offX * bw
        pos[by] = (pos[by] as number) + offY * bw
      }
    }

    // Settle metric: net movement across the whole step (post-solve), so the
    // gravity impulse the solver cancels each frame does not read as motion.
    let maxDelta = 0
    for (let i = 0; i < this.pointCount; i += 1) {
      if (pinned[i] === PIN_HARD) continue
      const ix = i * 2
      const iy = ix + 1
      const moved =
        Math.abs((pos[ix] as number) - (prev[ix] as number)) +
        Math.abs((pos[iy] as number) - (prev[iy] as number))
      if (moved > maxDelta) maxDelta = moved
    }
    this.lastMaxDelta = maxDelta
  }

  /**
   * Breeze: a smooth force field that varies across the sheet and through
   * time, plus intermittent gusts, applied as small velocity impulses before
   * a step. Two low-frequency sine bands beating against each other read as
   * wind without any randomness (deterministic, allocation-free).
   */
  applyWind(timeSec: number, strength: number, gust: number): void {
    if (strength === 0 && gust === 0) return
    const { pos, pinned } = this
    // Gust envelope: two incommensurate slow waves, clipped so gusts arrive
    // in bursts a few seconds apart instead of a steady push.
    const envelope = Math.max(0, Math.sin(timeSec * 0.31) + Math.sin(timeSec * 0.53) - 0.9)
    for (let i = 0; i < this.pointCount; i += 1) {
      if (pinned[i] !== PIN_NONE) continue
      const ix = i * 2
      const iy = ix + 1
      const x = pos[ix] as number
      const y = pos[iy] as number
      const sway = Math.sin(timeSec * 0.9 + y * 0.006 + x * 0.004)
      const ripple = Math.sin(timeSec * 1.7 + x * 0.011 - y * 0.004)
      pos[ix] =
        x + strength * (0.55 * sway + 0.35 * ripple) + gust * envelope * (0.6 + 0.4 * ripple)
      pos[iy] = y + strength * 0.25 * Math.sin(timeSec * 1.3 + x * 0.009)
    }
  }

  /** Pull every unpinned point within dragRadius along the movement vector. */
  drag(x: number, y: number, dx: number, dy: number): void {
    const { dragRadius, dragForce, maxDisplacement } = this.params
    const radiusSq = dragRadius * dragRadius
    const fx = Math.max(-maxDisplacement, Math.min(maxDisplacement, dx * dragForce))
    const fy = Math.max(-maxDisplacement, Math.min(maxDisplacement, dy * dragForce))
    for (let i = 0; i < this.pointCount; i += 1) {
      if (this.pinned[i] !== PIN_NONE) continue
      const ix = i * 2
      const iy = ix + 1
      const ddx = (this.pos[ix] as number) - x
      const ddy = (this.pos[iy] as number) - y
      const distSq = ddx * ddx + ddy * ddy
      if (distSq > radiusSq) continue
      const falloff = 1 - Math.sqrt(distSq) / dragRadius
      this.pos[ix] = (this.pos[ix] as number) + fx * falloff
      this.pos[iy] = (this.pos[iy] as number) + fy * falloff
    }
  }

  /** Largest single-point movement in the last step — the settle signal. */
  maxDelta(): number {
    return this.lastMaxDelta
  }

  isSettled(epsilon: number): boolean {
    return this.lastMaxDelta < epsilon
  }

  tornRatio(): number {
    let torn = 0
    for (let k = 0; k < this.constraintCount; k += 1) if (this.alive[k] === 0) torn += 1
    return torn / this.constraintCount
  }
}
