/**
 * The gate effect registry.
 *
 * Four rooms the gate can open on, each a lazy `import()` so only the one
 * that mounts is ever downloaded. Which one ships is `DEFAULT_GATE_EFFECT`
 * below — one line, deliberately, because the admin's gate control is an
 * on/off switch (`bloom | none`) and teaching it to name a room would mean
 * widening a schema in `packages/contracts` that seeded rows already depend
 * on. Outside production `?scene=` picks any of them, so all can be looked at
 * without touching this file.
 */

import type { GateEffectFactory } from "./types"

export interface GateEffectEntry {
  readonly id: string
  readonly label: string
  readonly labelTh: string
  readonly load: () => Promise<{ create: GateEffectFactory }>
}

export const GATE_EFFECTS: readonly GateEffectEntry[] = [
  {
    id: "temple",
    label: "The fallen gate",
    labelTh: "ประตูวิหารร้าง",
    load: () => import("./temple"),
  },
  {
    id: "atelier",
    label: "Clothier's atelier",
    labelTh: "ห้องตัดเสื้อ",
    load: () => import("./atelier"),
  },
  {
    id: "studio",
    label: "Painter's bedroom",
    labelTh: "ห้องนอนที่วาดรูป",
    load: () => import("./studio"),
  },
  {
    id: "bar",
    label: "Late bar",
    labelTh: "บาร์กลางคืน",
    load: () => import("./bar"),
  },
]

export const DEFAULT_GATE_EFFECT = "temple"

/**
 * Falls back to the first entry, so an id from anywhere — a stale URL, a
 * future stored preference — resolves to a room rather than to nothing.
 */
export function findEffect(id: string | null | undefined): GateEffectEntry {
  const found = id ? GATE_EFFECTS.find((entry) => entry.id === id) : undefined
  return found ?? (GATE_EFFECTS[0] as GateEffectEntry)
}
