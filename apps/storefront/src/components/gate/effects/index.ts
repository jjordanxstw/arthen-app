/**
 * The gate effect registry.
 *
 * One entry, and it is empty on purpose — the background animation has not
 * been designed yet. The registry shape is kept rather than collapsed into a
 * bare import so adding the next effect stays a one-line change, and so the
 * lazy `import()` keeps whatever it grows into off the first load.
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
    id: "backdrop",
    label: "Backdrop",
    labelTh: "ฉากหลัง",
    load: () => import("./backdrop"),
  },
]

export const DEFAULT_GATE_EFFECT = "backdrop"

/**
 * Falls back to the first entry, which is also the only entry — so a stale id
 * left in a returning visitor's storage resolves to the backdrop rather than
 * to nothing, and no migration is needed.
 */
export function findEffect(id: string | null | undefined): GateEffectEntry {
  const found = id ? GATE_EFFECTS.find((entry) => entry.id === id) : undefined
  return found ?? (GATE_EFFECTS[0] as GateEffectEntry)
}
