#!/usr/bin/env node
import { writeFileSync } from "node:fs"
import { join } from "node:path"
/**
 * Generates the plate grain: the dense, still noise the mark's slab in the
 * chrome is printed on.
 *
 * The site's other texture (`grain-96.png`) is white specks on transparency —
 * drawn to lighten a black page, and invisible on a white plate. This one is
 * the ground the wordmark was photographed on: ink specks AND bright ones on
 * the same transparency, dense enough to read as a photographed surface at the
 * size of a slab rather than as a faint dust over a whole page.
 *
 * Deterministic: one seed, the same bytes every run, so the committed asset
 * can be regenerated and diffed. Output:
 *   apps/storefront/public/textures/grain-plate-128.png
 */
import { deflateSync } from "node:zlib"

const SIZE = 128
const SEED = 0x41525448 // "ARTH"

/** How much of the tile is speckled, and how hard each kind of speck bites. */
const INK_SHARE = 0.5
const INK_ALPHA = [16, 132]
const LIT_SHARE = 0.22
const LIT_ALPHA = [16, 108]

/** mulberry32 — small, fast, and the same everywhere. */
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const random = rng(SEED)
/** Raw scanlines: one filter byte (0 = none) then RGBA per pixel. */
const raw = Buffer.alloc(SIZE * (1 + SIZE * 4))
let at = 0
for (let y = 0; y < SIZE; y++) {
  raw[at++] = 0
  for (let x = 0; x < SIZE; x++) {
    const roll = random()
    let tone = 0
    let alpha = 0
    if (roll < INK_SHARE) {
      const [lo, hi] = INK_ALPHA
      alpha = Math.round(lo + random() * (hi - lo))
    } else if (roll < INK_SHARE + LIT_SHARE) {
      const [lo, hi] = LIT_ALPHA
      tone = 255
      alpha = Math.round(lo + random() * (hi - lo))
    }
    raw[at++] = tone
    raw[at++] = tone
    raw[at++] = tone
    raw[at++] = alpha
  }
}

// ── the smallest PNG that can carry that ────────────────────────────
const CRC_TABLE = Int32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
function crc32(buf) {
  let c = -1
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
function chunk(type, data) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, "ascii")
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, tail])
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(SIZE, 0)
ihdr.writeUInt32BE(SIZE, 4)
ihdr[8] = 8 // bit depth
ihdr[9] = 6 // colour type: RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
])

const out = join(
  process.cwd(),
  "apps",
  "storefront",
  "public",
  "textures",
  `grain-plate-${SIZE}.png`,
)
writeFileSync(out, png)
console.log(`wrote ${out} (${png.length} bytes)`)
