/**
 * The scene's colours, and the passes that keep every pixel on them.
 *
 * The renderer never mixes colours: a material is a *ramp* of these tones and
 * the light picks a step along it, so what comes out of the rasteriser is
 * already pixel art. This file is therefore the whole art direction — the
 * warm oak of the table top, the brown of the bottles, the felt of the pool
 * table, the six bright inks the arcade screen is allowed.
 *
 * Every room the gate can open on draws from it: the bar's warm oak and dark
 * panelling, the bedroom's cold window blues and bedlinen, the atelier's stone
 * and bone and candle amber. Sharing one table keeps the scenes looking like
 * the same place at the same hour, and keeps the snap to a single lookup.
 *
 *   color — the default: the swatches below, on the ground read off `--bloom-bg`.
 *   mono  — three tones and nothing else, all read off the gate tokens: the
 *           ground (`--bloom-bg`), the ink (`--bloom-dot`) and pure white for
 *           highlights (`--bloom-glow`). Everything between is ordered dither.
 */

export type PaletteMode = "mono" | "color"

export const DEFAULT_PALETTE_MODE: PaletteMode = "color"

/** Linear-ish sRGB components, 0..1. */
export type Rgb = readonly [number, number, number]

/** sRGB bytes, 0..255. */
export type Rgb255 = readonly [number, number, number]

/**
 * Every tone in the picture. Grouped by the ramp each belongs to; a ramp climbs
 * from its darkest to its lightest and a material walks it under the light.
 */
export const SWATCHES = {
  // shadow and unpainted things: the floor's dark tiles, the cabinet, iron
  d0: "#08080b",
  d1: "#101116",
  d2: "#191a20",
  d3: "#23242b",
  d4: "#2f3038",
  d5: "#3e4048",
  // the table: warm oak under a lamp
  w0: "#241810",
  w1: "#372617",
  w2: "#4d3520",
  w3: "#66462a",
  w4: "#835a36",
  w5: "#a17045",
  w6: "#bd8a58",
  w7: "#d6a672",
  // the walls: dark red-brown panelling
  r0: "#160f11",
  r1: "#211619",
  r2: "#2e1f22",
  r3: "#3d292b",
  r4: "#4e3634",
  // bottle glass, beer, and the lamp above the table
  a0: "#2a1507",
  a1: "#43220a",
  a2: "#633111",
  a3: "#874819",
  a4: "#ad6824",
  a5: "#d59237",
  a6: "#efbe6c",
  a7: "#fbe3ae",
  // paper, porcelain, cigarettes, the floor's pale tiles
  c0: "#494740",
  c1: "#69655a",
  c2: "#8b8677",
  c3: "#a9a396",
  c4: "#c5bfb2",
  c5: "#dfdad0",
  c6: "#f4f1ea",
  // the pool table's felt
  f0: "#0c2317",
  f1: "#13361e",
  f2: "#1c4b28",
  f3: "#296234",
  f4: "#397c42",
  // the six inks the arcade screen is allowed
  s0: "#1b2f8c",
  s1: "#2f6ceb",
  s2: "#3fd2ee",
  s3: "#d94aa8",
  s4: "#e63f2b",
  s5: "#f3c930",
  // the lit end of a cigarette
  e0: "#78290c",
  e1: "#cc5417",
  e2: "#ff9838",
  // night through a window, and anything the cold light lands on
  b0: "#0a1420",
  b1: "#132133",
  b2: "#1d3049",
  b3: "#2a4467",
  b4: "#3d6089",
  b5: "#5e86b3",
  b6: "#92b6d8",
  // bedlinen, out of the lamp's reach
  l0: "#2a2730",
  l1: "#3b3743",
  l2: "#514c59",
  l3: "#6b6572",
  l4: "#8b8490",
  l5: "#aca4b0",
  // painted plaster
  v0: "#17141a",
  v1: "#211d26",
  v2: "#2d2833",
  v3: "#38333f",
  v4: "#4d4654",
  // the atelier's stone: flagstones, lime-washed walls, pewter and old silver
  g0: "#181a1d",
  g1: "#1c1d21",
  g2: "#27282d",
  g3: "#34363b",
  g4: "#45474d",
  g5: "#5a5c62",
  g6: "#73757b",
  g7: "#8e9096",
  // the atelier's wood: walnut gone almost black, a mirror's frame and a rail
  n0: "#15120f",
  n1: "#201b16",
  n2: "#2c251e",
  n3: "#3a3128",
  n4: "#4a3f34",
  n5: "#5c5043",
  // moonlight: the temple's sky, its fog, and marble where the moon does not reach
  m0: "#0e1219",
  m1: "#171c25",
  m2: "#222933",
  m3: "#303843",
  m4: "#414b58",
  m5: "#59646f",
  m6: "#7b8794",
  m7: "#a4b0bc",
  // blood on the temple's marble: the one hue in that picture
  x0: "#200407",
  x1: "#3a0810",
  x2: "#5c0f18",
  x3: "#82161f",
} as const

export type Swatch = keyof typeof SWATCHES

export const SWATCH_NAMES = Object.keys(SWATCHES) as readonly Swatch[]

/**
 * The tones whose names begin with one of these letters.
 *
 * Each room snaps against only the ramps it actually paints with. Sharing one
 * table across both rooms keeps them looking like the same hour of the same
 * night, but sharing one *lookup* would let a bar pixel land on a bedroom blue
 * that happens to sit a shade nearer — so the lookup is per room, built from
 * the ramps that room uses, and a test checks nothing is left out.
 */
export function tonesNamed(prefixes: readonly string[]): readonly Swatch[] {
  return SWATCH_NAMES.filter((name) => prefixes.some((p) => name.startsWith(p)))
}

export function hexToRgb255(hex: string): Rgb255 {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbToCss(rgb: Rgb255): string {
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`
}

// ── the snap pass ───────────────────────────────────────────────────────

/** Bits per channel the lookup table keys on. Six keeps every swatch in its own cell. */
export const LUT_BITS = 6
const LUT_SHIFT = 8 - LUT_BITS
const LUT_SIZE = 1 << (LUT_BITS * 3)
const UNSET = 255

export interface SnapLut {
  /** Cell → palette index, `255` until a pixel first lands in the cell. */
  readonly table: Uint8Array
  readonly r: Uint8Array
  readonly g: Uint8Array
  readonly b: Uint8Array
  readonly count: number
}

export function lutIndex(r: number, g: number, b: number): number {
  return ((r >> LUT_SHIFT) << (LUT_BITS * 2)) | ((g >> LUT_SHIFT) << LUT_BITS) | (b >> LUT_SHIFT)
}

/**
 * A table from quantised colour to nearest palette entry. Cells are filled
 * lazily as pixels land in them; each palette colour's own cell is seeded so
 * a pixel that is already a palette colour stays exactly what it is.
 */
export function buildSnapLut(entries: readonly Rgb255[]): SnapLut {
  const unique: Rgb255[] = []
  const seen = new Set<number>()
  for (const [r, g, b] of entries) {
    const key = (r << 16) | (g << 8) | b
    if (seen.has(key)) continue
    seen.add(key)
    unique.push([r, g, b])
  }
  if (unique.length > 254) throw new Error("palette: too many colours")
  const count = unique.length
  const table = new Uint8Array(LUT_SIZE).fill(UNSET)
  const r = new Uint8Array(count)
  const g = new Uint8Array(count)
  const b = new Uint8Array(count)
  unique.forEach((rgb, index) => {
    r[index] = rgb[0]
    g[index] = rgb[1]
    b[index] = rgb[2]
    table[lutIndex(rgb[0], rgb[1], rgb[2])] = index
  })
  return { table, r, g, b, count }
}

function nearest(lut: SnapLut, r: number, g: number, b: number): number {
  let best = 0
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < lut.count; i++) {
    const dr = r - (lut.r[i] ?? 0)
    const dg = g - (lut.g[i] ?? 0)
    const db = b - (lut.b[i] ?? 0)
    const distance = dr * dr + dg * dg + db * db
    if (distance < bestDistance) {
      bestDistance = distance
      best = i
    }
  }
  return best
}

/** 4×4 ordered dither thresholds, 0..15. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const

// ── grain ───────────────────────────────────────────────────────────────

/** The grain tile is a power of two so the wrap is a mask. */
const GRAIN_TILE = 64
const GRAIN_MASK = GRAIN_TILE - 1
const GRAIN_SHIFT = 6

/**
 * How hard the film grain bites, in sRGB steps either side of the true value.
 * It is applied before the snap, so on a flat area it does not lighten
 * anything — it makes pixels fall on one side or the other of the boundary
 * between two palette steps, which is exactly how grain looks in the
 * references. Zero turns it off.
 */
export const GRAIN_AMOUNT = 8

/** `GRAIN_TILE²` signed offsets, built once. */
export function buildGrain(amount = GRAIN_AMOUNT): Int8Array {
  const tile = new Int8Array(GRAIN_TILE * GRAIN_TILE)
  for (let i = 0; i < tile.length; i++) {
    // A cheap decorrelated hash of the cell index; the tile only has to look
    // like noise, not to be cryptographic.
    const h = Math.imul(i ^ 0x27d4eb2d, 0x165667b1)
    const u = ((h ^ (h >>> 15)) >>> 0) / 4294967296
    tile[i] = Math.round((u * 2 - 1) * amount)
  }
  return tile
}

export interface Grain {
  readonly tile: Int8Array
  /** Which frame's grain to show; any integer. */
  readonly frame: number
}

const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)

/**
 * Every pixel becomes the nearest palette colour, in place. With `grain`, each
 * pixel is nudged first by the tile, offset by the frame so the grain crawls.
 */
export function snapColor(
  data: Uint8ClampedArray,
  width: number,
  lut: SnapLut,
  grain?: Grain,
): void {
  const table = lut.table
  const tile = grain?.tile
  const colShift = grain ? (grain.frame * 37) | 0 : 0
  const rowShift = grain ? (grain.frame * 17) | 0 : 0
  const pixels = data.length / 4
  for (let p = 0; p < pixels; p++) {
    const i = p * 4
    let r = data[i] ?? 0
    let g = data[i + 1] ?? 0
    let b = data[i + 2] ?? 0
    if (tile) {
      const x = p % width
      const y = (p - x) / width
      const n = tile[(((y + rowShift) & GRAIN_MASK) << GRAIN_SHIFT) | ((x + colShift) & GRAIN_MASK)]
      const d = n ?? 0
      r = clampByte(r + d)
      g = clampByte(g + d)
      b = clampByte(b + d)
    }
    const cell = lutIndex(r, g, b)
    let index = table[cell] ?? UNSET
    if (index === UNSET) {
      index = nearest(lut, r, g, b)
      table[cell] = index
    }
    data[i] = lut.r[index] ?? 0
    data[i + 1] = lut.g[index] ?? 0
    data[i + 2] = lut.b[index] ?? 0
    data[i + 3] = 255
  }
}

/**
 * Push one edge of the frame into shadow, before the palette snap.
 *
 * The menu sits over the first quarter of a wide frame, and the scene behind
 * it has to give way. Doing it here rather than in the geometry means the room
 * is lit as a room and then shaded like a photograph, and because the multiply
 * is resolved by the same ordered dither as everything else, the falloff comes
 * out as a stipple across two palette steps rather than as a band.
 *
 * `factors` is one multiplier per column, 1 leaving the column alone.
 */
export function fadeColumns(data: Uint8ClampedArray, width: number, factors: Float32Array): void {
  const pixels = data.length / 4
  for (let p = 0; p < pixels; p++) {
    const x = p % width
    const factor = factors[x] ?? 1
    if (factor >= 1) continue
    const y = (p - x) / width
    const threshold = ((BAYER[(y & 3) * 4 + (x & 3)] ?? 0) + 0.5) / 16
    const i = p * 4
    data[i] = Math.floor((data[i] ?? 0) * factor + threshold)
    data[i + 1] = Math.floor((data[i + 1] ?? 0) * factor + threshold)
    data[i + 2] = Math.floor((data[i + 2] ?? 0) * factor + threshold)
  }
}

/**
 * Three tones by luminance under an ordered dither: the ground, the ink and
 * the glow. In place; `width` is the row length in pixels.
 */
export function snapMono(
  data: Uint8ClampedArray,
  width: number,
  tones: readonly [Rgb255, Rgb255, Rgb255],
): void {
  const pixels = data.length / 4
  for (let p = 0; p < pixels; p++) {
    const i = p * 4
    const x = p % width
    const y = (p - x) / width
    const luminance =
      (0.2126 * (data[i] ?? 0) + 0.7152 * (data[i + 1] ?? 0) + 0.0722 * (data[i + 2] ?? 0)) / 255
    const threshold = ((BAYER[(y & 3) * 4 + (x & 3)] ?? 0) + 0.5) / 16
    const level = Math.min(2, Math.floor(luminance * 2.6 + threshold))
    const tone = tones[level] ?? tones[0]
    data[i] = tone[0]
    data[i + 1] = tone[1]
    data[i + 2] = tone[2]
    data[i + 3] = 255
  }
}

// ── token colours ───────────────────────────────────────────────────────

/** What the tokens resolve to today, for a browser that cannot tell us. */
export const MONO_FALLBACK: { readonly bg: Rgb; readonly dot: Rgb; readonly glow: Rgb } = {
  bg: [0, 0, 0],
  dot: [0.905, 0.905, 0.905],
  glow: [1, 1, 1],
}

/** A colour no token will ever be; if it survives, the string was rejected. */
const SENTINEL = "#010203"

/**
 * The tokens arrive as their raw text — `oklch(0.93 0 0)` — and the snap pass
 * wants numbers. Rather than parse oklch, let the canvas do it: fill one
 * pixel and read it back. The scratch context is the surface's own
 * `willReadFrequently` one, made for exactly this.
 */
export function readTokenRgb(scratch: CanvasRenderingContext2D, css: string, fallback: Rgb): Rgb {
  try {
    scratch.canvas.width = 1
    scratch.canvas.height = 1
    scratch.fillStyle = SENTINEL
    scratch.fillStyle = css
    scratch.fillRect(0, 0, 1, 1)
    const data = scratch.getImageData(0, 0, 1, 1).data
    const r = data[0]
    const g = data[1]
    const b = data[2]
    if (r === undefined || g === undefined || b === undefined) return fallback
    if (r === 1 && g === 2 && b === 3) return fallback
    return [r / 255, g / 255, b / 255]
  } catch {
    return fallback
  }
}

export function toRgb255(rgb: Rgb): Rgb255 {
  return [Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255)]
}
