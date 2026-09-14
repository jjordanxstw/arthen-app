/**
 * Determinism, where a scene wants randomness.
 *
 * Every raindrop, every lit window, every cell of television static needs to
 * look arbitrary and be exactly the same on every machine, every reload and
 * every frame of a frozen `?t=` render. So there is no `Math.random()` here:
 * everything is a hash of its own index, and anything that changes over time
 * hashes the frame number too.
 *
 * The hash is the 32-bit integer finaliser two multiplies deep — cheap enough
 * to call a few thousand times a frame, and well enough mixed that neighbouring
 * indices land nowhere near each other.
 */

const MIX = 0x45d9f3b

function finalise(value: number): number {
  let h = value | 0
  h = Math.imul(h ^ (h >>> 16), MIX)
  h = Math.imul(h ^ (h >>> 16), MIX)
  return (h ^ (h >>> 16)) >>> 0
}

/** One integer → a float in [0, 1). */
export function hash(n: number): number {
  return finalise(n) / 4294967296
}

/** Two integers → a float in [0, 1). Independent in both arguments. */
export function hash2(a: number, b: number): number {
  return finalise((a | 0) ^ Math.imul(b | 0, 0x9e3779b1)) / 4294967296
}

/** Three integers → a float in [0, 1) — an index, a channel and a frame, say. */
export function hash3(a: number, b: number, c: number): number {
  return hash2(finalise((a | 0) ^ Math.imul(b | 0, 0x85ebca6b)), c)
}

/** `hash2` spread over a range. */
export function range(a: number, b: number, lo: number, hi: number): number {
  return lo + (hi - lo) * hash2(a, b)
}

/** True with probability `chance`. */
export function chance(a: number, b: number, probability: number): boolean {
  return hash2(a, b) < probability
}

/** One of the list, by hash. Never undefined for a non-empty list. */
export function pick<T>(items: readonly T[], a: number, b: number): T {
  const index = Math.min(items.length - 1, Math.floor(hash2(a, b) * items.length))
  const item = items[index]
  if (item === undefined) throw new Error("pick: empty list")
  return item
}
