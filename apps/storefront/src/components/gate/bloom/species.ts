/**
 * The flowers — grown from numbers rather than traced by hand.
 *
 * A species is a function of a seeded RNG that returns closed polygons in art
 * units, each carrying the tone it should be inked with. Two rules make the
 * whole thing work:
 *
 *   1. Array order IS growth order. The reveal lays parts down in sequence —
 *      push a stem before its leaves, a core before its petals, and the plant
 *      draws itself the way it grew.
 *   2. Inside a part, dots are laid outward from `anchor`. A petal therefore
 *      unfurls from where it joins the head, never from its tip.
 *
 * Tone is what the halftone screen turns into dot size: 1 inks a near-solid
 * cluster, 0.1 a scattering of specks. Petal bases are dark, tips dissolve.
 *
 * Pure TypeScript — no DOM, no canvas. The same seed always yields the same
 * flower, so rebuilding after a resize reproduces the garden exactly.
 */

const TAU = Math.PI * 2

export interface BloomPart {
  /** Closed outline as flat x,y pairs, art units. */
  readonly poly: readonly number[]
  /** Ink at the anchor end (0 bare … 1 solid). */
  readonly from: number
  /** Ink at the tip end. */
  readonly to: number
  /** Growth origin — this part's dots are laid outward from here. */
  readonly anchor: readonly [number, number]
  /** Far end of the tone ramp. */
  readonly tip: readonly [number, number]
  /** Ramp the tone radially out of the anchor instead of anchor → tip. */
  readonly radial?: boolean
}

export interface Bloom {
  /** [minX, minY, maxX, maxY] over every part. */
  readonly box: readonly [number, number, number, number]
  readonly parts: readonly BloomPart[]
}

export type Species = (rand: () => number) => Bloom

/** Deterministic RNG — a plot's seed is the whole identity of its flower. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── geometry primitives ─────────────────────────────────────────────

/**
 * A centreline leaving (x, y) at `angle`, drifting sideways as it goes.
 * bend is the sideways travel at the far end as a multiple of length, so
 * 0 is a straight shoot and 0.5 a strong arc.
 */
function stalk(
  x: number,
  y: number,
  angle: number,
  length: number,
  bend: number,
  steps: number,
): number[] {
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const line: number[] = []
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps
    const drift = bend * length * t * t
    line.push(x + dx * length * t - dy * drift, y + dy * length * t + dx * drift)
  }
  return line
}

/** Widens a centreline into a closed outline, `half` giving the half-width. */
function ribbon(line: number[], half: (t: number) => number): number[] {
  const n = line.length / 2
  const left: number[] = []
  const right: number[] = []
  for (let k = 0; k < n; k += 1) {
    const x = line[k * 2] as number
    const y = line[k * 2 + 1] as number
    const back = Math.max(k - 1, 0)
    const fore = Math.min(k + 1, n - 1)
    let tx = (line[fore * 2] as number) - (line[back * 2] as number)
    let ty = (line[fore * 2 + 1] as number) - (line[back * 2 + 1] as number)
    const len = Math.hypot(tx, ty) || 1
    tx /= len
    ty /= len
    const h = half(n === 1 ? 0 : k / (n - 1))
    left.push(x - ty * h, y + tx * h)
    right.push(x + ty * h, y - tx * h)
  }
  const out = left
  for (let k = n - 1; k >= 0; k -= 1) out.push(right[k * 2] as number, right[k * 2 + 1] as number)
  return out
}

/**
 * Petal profile: zero at both ends, fattest at p/(p+q), normalised to 1.
 * profile(0.6, 0.9) is a leaf; profile(0.45, 1.6) tapers to a needle.
 */
function profile(p: number, q: number): (t: number) => number {
  const peak = p / (p + q)
  const norm = peak ** p * (1 - peak) ** q
  return (t) => (t ** p * (1 - t) ** q) / norm
}

const LEAF = profile(0.62, 0.95)
/** Paddle: pinched at the base, broad and blunt at the tip — a real petal. */
const PETAL = profile(1.0, 0.5)
const BROAD = profile(0.8, 0.6)
const SPIKE = profile(0.5, 1.35)
const WISP = profile(0.35, 0.7)

/** One tapered limb — petal, leaf, tendril — plus where its tip landed. */
function limb(
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  bend: number,
  shape: (t: number) => number,
): { poly: number[]; tip: [number, number] } {
  const line = stalk(x, y, angle, length, bend, 14)
  const n = line.length
  return {
    poly: ribbon(line, (t) => width * shape(t)),
    tip: [line[n - 2] as number, line[n - 1] as number],
  }
}

/** A wobbling circle — blossom cores and buds. */
function disc(
  cx: number,
  cy: number,
  r: number,
  wobble: number,
  rand: () => number,
  steps: number,
): number[] {
  const poly: number[] = []
  for (let s = 0; s < steps; s += 1) {
    const a = (s / steps) * TAU
    const rr = r * (1 + (rand() - 0.5) * wobble)
    poly.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
  return poly
}

/** Point at fraction t along a centreline, for hanging leaves off a stem. */
function along(line: number[], t: number): [number, number] {
  const n = line.length / 2
  const k = Math.min(n - 1, Math.max(0, Math.round(t * (n - 1))))
  return [line[k * 2] as number, line[k * 2 + 1] as number]
}

function bbox(parts: BloomPart[]): [number, number, number, number] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const part of parts) {
    for (let k = 0; k < part.poly.length; k += 2) {
      const x = part.poly[k] as number
      const y = part.poly[k + 1] as number
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  return [minX, minY, maxX, maxY]
}

// ── shared flower pieces ────────────────────────────────────────────

interface RingSpec {
  /** Petal length as a multiple of the head radius, min…max. */
  reach: [number, number]
  /** Petal half-width as a fraction of the head radius. */
  fat: number
  shape: (t: number) => number
  /** Ink at the base and at the tip. */
  tone: [number, number]
  /** Sideways curl. */
  bend: number
  /** Stretches petals pointing sideways — what spreads a bloom wide. */
  spread?: number
  /**
   * Draws every petal twice: a dim full-width rim, then a bright inner
   * stripe at this fraction of the width. Without it a ring of petals
   * halftones into one flat disc — the rim is what keeps them apart.
   */
  rib?: number
}

/** The dark heart a bloom opens out of. Always pushed before its petals. */
function core(parts: BloomPart[], cx: number, cy: number, r: number, rand: () => number): void {
  parts.push({
    poly: disc(cx, cy, r, 0.2, rand, 22),
    from: 1,
    to: 0.5,
    anchor: [cx, cy],
    tip: [cx + r, cy],
    radial: true,
  })
}

/** One ring of petals, laid down the way a hand would circle the head. */
function ring(
  parts: BloomPart[],
  cx: number,
  cy: number,
  radius: number,
  petals: number,
  spin: number,
  spec: RingSpec,
  rand: () => number,
): void {
  for (let i = 0; i < petals; i += 1) {
    const a = spin + (i / petals) * TAU + (rand() - 0.5) * 0.16
    const bx = cx + Math.cos(a) * radius * 0.22
    const by = cy + Math.sin(a) * radius * 0.22
    const stretch = 1 + (spec.spread ?? 0) * Math.abs(Math.cos(a))
    const len = radius * (spec.reach[0] + rand() * (spec.reach[1] - spec.reach[0])) * stretch
    const curl = (rand() - 0.5) * spec.bend
    const lay = (width: number, from: number, to: number) => {
      const { poly, tip } = limb(bx, by, a, len, radius * spec.fat * width, curl, spec.shape)
      parts.push({ poly, from, to, anchor: [bx, by], tip })
    }
    if (spec.rib) {
      lay(1, spec.tone[0] * 0.4, spec.tone[1] * 0.4)
      lay(spec.rib, spec.tone[0], spec.tone[1])
    } else {
      lay(1, spec.tone[0], spec.tone[1])
    }
  }
}

// ── the three species ───────────────────────────────────────────────

/**
 * A cosmos sprig: a short stem under one open head of long, clearly separated
 * petals, with a bud and two leaves. The gaps between petals are the point —
 * a halftone screen only reads petals if there is black between them.
 */
const sprig: Species = (rand) => {
  const parts: BloomPart[] = []
  const up = -Math.PI / 2 + (rand() - 0.5) * 0.36
  const stem = stalk(0, 0, up, 86 + rand() * 20, (rand() - 0.5) * 0.4, 22)
  const crest = along(stem, 1)
  parts.push({
    poly: ribbon(stem, (t) => 2.2 - 1.2 * t),
    from: 0.9,
    to: 0.6,
    anchor: [0, 0],
    tip: crest,
  })

  // Leaves first — they sit lower on the stem than anything that blooms.
  for (const [at, side, len] of [
    [0.28, 1, 30],
    [0.52, -1, 25],
  ] as const) {
    const [lx, ly] = along(stem, at)
    const { poly, tip } = limb(
      lx,
      ly,
      up + side * (1.05 + rand() * 0.25),
      len * (0.85 + rand() * 0.3),
      6.5,
      -side * 0.45,
      LEAF,
    )
    parts.push({ poly, from: 0.92, to: 0.4, anchor: [lx, ly], tip })
  }

  // A bud on a short twig, still closed.
  const [cx, cy] = along(stem, 0.72)
  const twig = stalk(cx, cy, up + (0.55 + rand() * 0.3), 22 + rand() * 9, -0.3, 10)
  const [dx, dy] = along(twig, 1)
  parts.push({
    poly: ribbon(twig, (t) => 1.5 - 0.6 * t),
    from: 0.78,
    to: 0.55,
    anchor: [cx, cy],
    tip: [dx, dy],
  })
  parts.push({
    poly: ribbon(stalk(dx, dy, up + 0.35, 15, 0.1, 10), (t) => 5.5 * BROAD(t)),
    from: 0.9,
    to: 0.3,
    anchor: [dx, dy],
    tip: [dx, dy - 15],
  })

  // The crown bloom last — the plant finishes where the eye should land.
  const [hx, hy] = crest
  const headR = 34 + rand() * 6
  core(parts, hx, hy, headR * 0.15, rand)
  // Short filaments pack the centre so the halftone goes dense there.
  ring(
    parts,
    hx,
    hy,
    headR,
    14,
    rand() * TAU,
    {
      reach: [0.26, 0.42],
      fat: 0.05,
      shape: LEAF,
      tone: [1, 0.55],
      bend: 0.4,
    },
    rand,
  )
  ring(
    parts,
    hx,
    hy,
    headR,
    8,
    rand() * TAU,
    {
      reach: [1.28, 1.5],
      fat: 0.3,
      shape: PETAL,
      tone: [1, 0.38],
      bend: 0.22,
      rib: 0.58,
    },
    rand,
  )

  return { box: bbox(parts), parts }
}

/**
 * A wide flare: a stubby stem under a bloom stretched sideways, finished with
 * long stamens thrown clear of the petals. The spread and the trailing wisps
 * are what make it read as motion rather than botany.
 */
const flare: Species = (rand) => {
  const parts: BloomPart[] = []
  const up = -Math.PI / 2 + (rand() - 0.5) * 0.3
  const stem = stalk(0, 0, up, 46 + rand() * 14, (rand() - 0.5) * 0.35, 14)
  const crest = along(stem, 1)
  parts.push({
    poly: ribbon(stem, (t) => 2.3 - 1.1 * t),
    from: 0.9,
    to: 0.62,
    anchor: [0, 0],
    tip: crest,
  })

  const [lx, ly] = along(stem, 0.4)
  const leaf = limb(lx, ly, up + 1.3, 28 + rand() * 10, 7.5, -0.5, LEAF)
  parts.push({ poly: leaf.poly, from: 0.92, to: 0.38, anchor: [lx, ly], tip: leaf.tip })

  const [hx, hy] = crest
  const headR = 34 + rand() * 7
  core(parts, hx, hy, headR * 0.14, rand)
  ring(
    parts,
    hx,
    hy,
    headR,
    11,
    rand() * TAU,
    {
      reach: [0.28, 0.46],
      fat: 0.055,
      shape: LEAF,
      tone: [1, 0.55],
      bend: 0.4,
    },
    rand,
  )
  ring(
    parts,
    hx,
    hy,
    headR,
    5,
    rand() * TAU,
    {
      reach: [1.3, 1.5],
      fat: 0.46,
      shape: BROAD,
      tone: [1, 0.34],
      bend: 0.2,
      spread: 0.4,
      rib: 0.62,
    },
    rand,
  )

  // Stamens thrown outward — faint, so they halftone down to loose specks.
  const spin = rand() * TAU
  const stamens = 9 + Math.floor(rand() * 4)
  for (let i = 0; i < stamens; i += 1) {
    const a = spin + (i / stamens) * TAU + (rand() - 0.5) * 0.3
    const len = headR * (1.9 + rand() * 1.1) * (1 + 0.4 * Math.abs(Math.cos(a)))
    const { poly, tip } = limb(hx, hy, a, len, headR * 0.035, (rand() - 0.5) * 1.2, WISP)
    parts.push({ poly, from: 0.62, to: 0.08, anchor: [hx, hy], tip })
  }

  return { box: bbox(parts), parts }
}

/**
 * A chrysanthemum crown: three rings of narrowing petals over a heavy core,
 * with a few long arcs escaping the mass. The densest of the three — it is
 * the one that pulls the halftone to near-solid at the centre.
 */
const crown: Species = (rand) => {
  const parts: BloomPart[] = []
  const up = -Math.PI / 2 + (rand() - 0.5) * 0.28
  const stem = stalk(0, 0, up, 58 + rand() * 16, (rand() - 0.5) * 0.36, 16)
  const crest = along(stem, 1)
  parts.push({
    poly: ribbon(stem, (t) => 2.4 - 1.2 * t),
    from: 0.9,
    to: 0.6,
    anchor: [0, 0],
    tip: crest,
  })

  const [lx, ly] = along(stem, 0.34)
  const leaf = limb(lx, ly, up - 1.2, 26 + rand() * 9, 7, 0.45, LEAF)
  parts.push({ poly: leaf.poly, from: 0.92, to: 0.38, anchor: [lx, ly], tip: leaf.tip })

  const [hx, hy] = crest
  const headR = 36 + rand() * 7
  const spin = rand() * TAU
  core(parts, hx, hy, headR * 0.16, rand)
  ring(
    parts,
    hx,
    hy,
    headR,
    10,
    spin,
    {
      reach: [0.55, 0.8],
      fat: 0.16,
      shape: LEAF,
      tone: [1, 0.62],
      bend: 0.35,
    },
    rand,
  )
  ring(
    parts,
    hx,
    hy,
    headR,
    12,
    spin + 0.22,
    {
      reach: [0.95, 1.15],
      fat: 0.21,
      shape: PETAL,
      tone: [1, 0.5],
      bend: 0.3,
      rib: 0.55,
    },
    rand,
  )
  // The outer ring keeps a pointed tip — it is what separates a chrysanthemum
  // silhouette from the sprig's round-petalled daisy.
  ring(
    parts,
    hx,
    hy,
    headR,
    15,
    spin + 0.44,
    {
      reach: [1.4, 1.75],
      fat: 0.22,
      shape: SPIKE,
      tone: [0.96, 0.3],
      bend: 0.42,
      rib: 0.55,
    },
    rand,
  )

  const arcs = 7 + Math.floor(rand() * 3)
  for (let i = 0; i < arcs; i += 1) {
    const a = spin + (i / arcs) * TAU + (rand() - 0.5) * 0.4
    const len = headR * (2.0 + rand() * 1.2)
    const { poly, tip } = limb(hx, hy, a, len, headR * 0.04, (rand() - 0.5) * 1.4, WISP)
    parts.push({ poly, from: 0.58, to: 0.07, anchor: [hx, hy], tip })
  }

  return { box: bbox(parts), parts }
}

/** Cycled by the garden; add one here and the layout picks it up. */
export const SPECIES: readonly Species[] = [sprig, flare, crown]
