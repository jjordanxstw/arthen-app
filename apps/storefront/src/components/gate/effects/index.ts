/**
 * The gate effect registry.
 *
 * One room the gate opens on, a lazy `import()` so it is only downloaded once
 * the gate arms. The registry stays a list so another room is one entry and
 * two files, and `DEFAULT_GATE_EFFECT` is one line, deliberately: the admin's
 * gate control is an on/off switch (`bloom | none`), and teaching it to name a
 * room would mean widening a schema in `packages/contracts` that seeded rows
 * already depend on.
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
