#!/usr/bin/env node
/**
 * Generates the committed placeholder media the seed references. Quiet,
 * editorial SVGs — correct aspect ratios, believable art direction — that the
 * designer later replaces with photography via the admin media library.
 * Output: apps/storefront/public/dev-media/** (also uploaded to R2 by
 * `node scripts/upload-media.mjs` for production).
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

const OUT = join(process.cwd(), "apps", "storefront", "public", "dev-media")

const bg = "#f4f1ea" // warm off-white
const bgSubtle = "#eae6dd"
const ink = "#31302b"
const muted = "#8d897f"
const cloth = "#e3ded3"
const clothDark = "#d6d0c3"

/** Wide-leg trouser, front view, drawn for a 400×500 box. */
const trousers = (variant = "front") => {
  const pleats =
    variant === "back"
      ? ""
      : `<path d="M182 96 L176 240 M218 96 L224 240" stroke="${muted}" stroke-width="1.5" fill="none"/>`
  const pockets =
    variant === "back"
      ? `<path d="M140 150 h44 M216 150 h44" stroke="${muted}" stroke-width="2" fill="none"/>`
      : `<path d="M132 108 L156 172 M268 108 L244 172" stroke="${muted}" stroke-width="2" fill="none"/>`
  return `
  <g>
    <path d="M128 78 L272 78 L280 118 L292 452 Q292 462 282 462 L222 462 Q214 462 213 452 L202 210 L198 210 L187 452 Q186 462 178 462 L118 462 Q108 462 108 452 L120 118 Z"
      fill="${cloth}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M128 78 L272 78 L275 96 L125 96 Z" fill="${clothDark}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>
    ${pleats}
    ${pockets}
    <path d="M112 430 h72 M216 430 h72" stroke="${muted}" stroke-width="1.5"/>
    <path d="M114 440 h70 M217 440 h70" stroke="${muted}" stroke-width="1"/>
  </g>`
}

const fabricPattern = `
  <defs>
    <pattern id="twill" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
      <rect width="14" height="14" fill="${cloth}"/>
      <rect width="7" height="14" fill="${clothDark}"/>
      <rect x="7" width="1.5" height="14" fill="${muted}" opacity="0.35"/>
    </pattern>
  </defs>`

const label = (x, y, text, size = 20) =>
  `<text x="${x}" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" letter-spacing="4" fill="${muted}">${text}</text>`

const wordmark = (x, y, size, color = ink) =>
  `<text x="${x}" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" font-weight="500" letter-spacing="${Math.round(size * 0.28)}" fill="${color}">ARTHEN</text>`

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`

// ── Product shots (1200×1500, 4:5) ──────────────────────────────────
const productShot = (n, kind) => {
  const base = `<rect width="1200" height="1500" fill="${bgSubtle}"/>
    <rect x="0" y="1260" width="1200" height="240" fill="${bg}"/>`
  let subject = ""
  if (kind === "fabric") {
    subject = `${fabricPattern}<rect x="120" y="180" width="960" height="1020" fill="url(#twill)" stroke="${ink}" stroke-width="3"/>`
  } else if (kind === "detail") {
    subject = `<g transform="translate(-260,-560) scale(3.1)">${trousers("front")}</g>`
  } else {
    const t =
      { front: "", back: "", side: "translate(70,0) scale(0.86,1)", worn: "rotate(-4 600 750)" }[
        kind
      ] ?? ""
    subject = `<g transform="translate(400,370) scale(1.55) ${t}">${trousers(kind === "back" ? "back" : "front")}</g>`
  }
  const captions = {
    front: "VARUNA PANTS — FRONT",
    back: "VARUNA PANTS — BACK",
    side: "VARUNA PANTS — SIDE",
    detail: "DETAIL — PLEAT + CLOSURE",
    fabric: "340GSM BRUSHED TWILL",
    worn: "VARUNA PANTS — WORN",
  }
  return svg(
    1200,
    1500,
    `${base}${subject}${label(80, 1400, captions[kind] ?? "VARUNA PANTS")}${label(80, 1436, `PLACEHOLDER ${String(n).padStart(2, "0")} / 06`, 15)}`,
  )
}

// ── Wide art-directed banners ───────────────────────────────────────
// No baked-in text: the hero section overlays its own heading + CTA.
const hero = svg(
  2400,
  1400,
  `<rect width="2400" height="1400" fill="${bg}"/>
   <rect x="1300" y="0" width="1100" height="1400" fill="${bgSubtle}"/>
   <circle cx="620" cy="480" r="300" fill="${bgSubtle}"/>
   <g transform="translate(1500,240) scale(1.9)">${trousers("front")}</g>
   <g transform="translate(430,200) scale(1.4)" opacity="0.55">${trousers("back")}</g>`,
)

const banner = svg(
  2400,
  1080,
  `<rect width="2400" height="1080" fill="${bgSubtle}"/>
   ${fabricPattern}
   <rect x="0" y="760" width="2400" height="320" fill="url(#twill)" opacity="0.5"/>
   <circle cx="1980" cy="330" r="240" fill="${bg}" stroke="${ink}" stroke-width="3"/>
   <g transform="translate(1830,120) scale(0.78)">${trousers("front")}</g>
   ${label(160, 520, "THE WORKSHOP — CHAROEN KRUNG", 34)}
   ${wordmark(160, 430, 88)}`,
)

const collectionHero = svg(
  2400,
  1080,
  `<rect width="2400" height="1080" fill="${bgSubtle}"/>
   <g transform="translate(430,80) scale(1.65)">${trousers("front")}</g>
   <g transform="translate(1280,120) scale(1.5)">${trousers("back")}</g>
   ${wordmark(160, 980, 64, muted)}
   ${label(1740, 976, "DROP 01", 40)}`,
)

const og = svg(
  1200,
  630,
  `<rect width="1200" height="630" fill="${bg}"/>
   <g transform="translate(780,70) scale(1.0)">${trousers("front")}</g>
   ${wordmark(90, 320, 96)}
   ${label(96, 400, "DROP 01 — PRE-ORDER OPEN", 28)}
   ${label(96, 448, "CONSIDERED STREETWEAR, MADE IN BANGKOK", 20)}`,
)

// ── Dev payment slips (portrait receipts) ───────────────────────────
const slip = (n, amount, time) =>
  svg(
    900,
    1400,
    `<rect width="900" height="1400" fill="#e9e6df"/>
     <rect x="60" y="60" width="780" height="1280" rx="18" fill="#ffffff"/>
     <circle cx="450" cy="240" r="70" fill="#e8f4ec" stroke="#3a7d54" stroke-width="5"/>
     <path d="M415 240 l25 26 l48 -52" stroke="#3a7d54" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
     <text x="450" y="390" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" fill="#2c2c2c" font-weight="bold">Transfer Successful</text>
     <text x="450" y="440" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" fill="#8a8a8a">${time}</text>
     <text x="450" y="560" text-anchor="middle" font-family="Arial, sans-serif" font-size="56" fill="#2c2c2c" font-weight="bold">${amount}</text>
     <line x1="120" y1="640" x2="780" y2="640" stroke="#e5e5e5" stroke-width="2"/>
     <text x="120" y="710" font-family="Arial, sans-serif" font-size="24" fill="#8a8a8a">From</text>
     <text x="780" y="710" text-anchor="end" font-family="Arial, sans-serif" font-size="24" fill="#2c2c2c">DEMO CUSTOMER ${n}</text>
     <text x="120" y="770" font-family="Arial, sans-serif" font-size="24" fill="#8a8a8a">To</text>
     <text x="780" y="770" text-anchor="end" font-family="Arial, sans-serif" font-size="24" fill="#2c2c2c">ARTHEN (PromptPay)</text>
     <text x="120" y="830" font-family="Arial, sans-serif" font-size="24" fill="#8a8a8a">Reference</text>
     <text x="780" y="830" text-anchor="end" font-family="Arial, sans-serif" font-size="24" fill="#2c2c2c">DEV-SEED-SLIP-0${n}</text>
     <text x="450" y="1280" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#b5b5b5">Placeholder slip for local development</text>`,
  )

const files = {
  "products/varuna-pants/01.svg": productShot(1, "front"),
  "products/varuna-pants/02.svg": productShot(2, "back"),
  "products/varuna-pants/03.svg": productShot(3, "side"),
  "products/varuna-pants/04.svg": productShot(4, "detail"),
  "products/varuna-pants/05.svg": productShot(5, "fabric"),
  "products/varuna-pants/06.svg": productShot(6, "worn"),
  "content/hero-01.svg": hero,
  "content/banner-01.svg": banner,
  "content/collection-drop-01.svg": collectionHero,
  "content/og.svg": og,
  "dev-seed/slip-01.svg": slip(1, "฿5,430.00", "Today, 14:32"),
  "dev-seed/slip-02.svg": slip(2, "฿2,740.00", "Yesterday, 19:05"),
}

for (const [rel, content] of Object.entries(files)) {
  const path = join(OUT, rel)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content.trim())
  console.log(`wrote ${rel}`)
}
console.log(`\n${Object.keys(files).length} placeholder assets → apps/storefront/public/dev-media/`)
