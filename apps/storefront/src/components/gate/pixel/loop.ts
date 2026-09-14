/**
 * The clock every backdrop runs on, and the two things it is made of: a
 * periodic spline for the camera, and a handful of periodic signals for
 * everything else.
 *
 * The whole gate is one 28-second loop that has to close on itself exactly.
 * Nothing anywhere is random and nothing accumulates: every value is a pure
 * function of the second within the loop. That is what makes the seam
 * invisible, lets a paused tab resume without a jump, lets a rebuild carry the
 * phase across, and makes `?t=` render the same frame every time.
 */

export const LOOP_SECONDS = 28
export const LOOP_MS = LOOP_SECONDS * 1000

const TAU = Math.PI * 2

/** Position in the loop, 0 ≤ phase < 1, from the surface's pausable clock. */
export function phaseAt(elapsedMs: number, offsetMs: number): number {
  const turns = (elapsedMs + offsetMs) / LOOP_MS
  return turns - Math.floor(turns)
}

/** The second within the loop, for any second at all. */
export const wrap = (seconds: number) => seconds - Math.floor(seconds / LOOP_SECONDS) * LOOP_SECONDS

/** A sine of the given period. Periods must divide the loop or the seam shows. */
export const wave = (seconds: number, period: number, phase = 0) =>
  Math.sin((TAU * seconds) / period + phase)

/** Smoothstep, clamped. */
export const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

/**
 * A one-off event in the loop: rises over `rise`, holds, falls over `fall`.
 * Evaluated on both sides of the seam, so an event near 28 s finishes at 0 s.
 */
export function pulse(
  seconds: number,
  at: number,
  rise: number,
  hold: number,
  fall: number,
): number {
  const t = wrap(seconds)
  let best = 0
  for (const since of [t - at, t + LOOP_SECONDS - at]) {
    if (since < 0) continue
    if (since < rise) best = Math.max(best, smooth(since / rise))
    else if (since < rise + hold) best = 1
    else if (since < rise + hold + fall)
      best = Math.max(best, 1 - smooth((since - rise - hold) / fall))
  }
  return best
}

/** The strongest of a set of scheduled pulses. */
export function scheduled(
  seconds: number,
  times: readonly number[],
  rise: number,
  hold: number,
  fall: number,
): number {
  let best = 0
  for (const at of times) best = Math.max(best, pulse(seconds, at, rise, hold, fall))
  return best
}

// ── the spline ──────────────────────────────────────────────────────────

export interface PathKey {
  readonly t: number
  readonly values: readonly number[]
}

const TENSION = 0.8
const TANGENT_LIMIT = 3

function at<T>(list: readonly T[], index: number): T {
  const item = list[index]
  if (item === undefined) throw new Error(`loop: no element ${index}`)
  return item
}

/**
 * A time-parameterised cubic Hermite through the keys with Catmull-Rom
 * tangents, evaluated periodically: key N is key 0 one loop later, so the seam
 * at 28 s is just another segment and the loop is C1 by construction.
 *
 * Velocities are zeroed at a local extremum and limited to three times the
 * slower neighbouring chord, so no component overshoots the keys either side
 * of it. One velocity per key is what keeps the join between segments smooth.
 *
 * The keys are read once; the returned function allocates one array per call
 * and nothing else.
 */
export function makePath(keys: readonly PathKey[]): (seconds: number) => number[] {
  const count = keys.length
  const first = keys[0]
  if (count < 2 || !first) throw new Error("loop: a path needs at least two keys")
  const dims = first.values.length

  const unwrap = (index: number) => {
    const turns = Math.floor(index / count)
    return { wrapped: index - turns * count, turns }
  }
  const knot = (index: number) => {
    const { wrapped, turns } = unwrap(index)
    return at(keys, wrapped).t + turns * LOOP_SECONDS
  }
  const point = (index: number) => at(keys, unwrap(index).wrapped).values

  const velocities = keys.map((_, index) => {
    const p0 = point(index - 1)
    const p1 = point(index)
    const p2 = point(index + 1)
    const dt0 = knot(index) - knot(index - 1)
    const dt1 = knot(index + 1) - knot(index)
    const out: number[] = []
    for (let d = 0; d < dims; d++) {
      const before = (at(p1, d) - at(p0, d)) / dt0
      const after = (at(p2, d) - at(p1, d)) / dt1
      if (before * after <= 0) {
        out.push(0)
        continue
      }
      const raw = (TENSION * (at(p2, d) - at(p0, d))) / (dt0 + dt1)
      const limit = TANGENT_LIMIT * Math.min(Math.abs(before), Math.abs(after))
      out.push(Math.max(-limit, Math.min(limit, raw)))
    }
    return out
  })

  return (seconds: number): number[] => {
    const tt = wrap(seconds)
    let i1 = 0
    for (let i = 0; i < count; i++) {
      if (at(keys, i).t <= tt) i1 = i
    }
    const t1 = knot(i1)
    const span = knot(i1 + 1) - t1
    const u = (tt - t1) / span
    const p1 = point(i1)
    const p2 = point(i1 + 1)
    const v1 = at(velocities, i1)
    const v2 = at(velocities, unwrap(i1 + 1).wrapped)

    const u2 = u * u
    const u3 = u2 * u
    const h00 = 2 * u3 - 3 * u2 + 1
    const h10 = u3 - 2 * u2 + u
    const h01 = -2 * u3 + 3 * u2
    const h11 = u3 - u2

    const out: number[] = []
    for (let d = 0; d < dims; d++) {
      out.push(h00 * at(p1, d) + h10 * at(v1, d) * span + h01 * at(p2, d) + h11 * at(v2, d) * span)
    }
    return out
  }
}
