/**
 * The gate effect registry.
 *
 * Every entry is lazily imported, so only the effect actually selected ever
 * enters a chunk — eight candidate gates cost the same first load as one.
 * Ids are stable and appear in `?gate=<id>`, so a particular gate can be
 * linked to and compared side by side.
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
    id: "bloom",
    label: "Garden",
    labelTh: "สวนดอกไม้",
    load: () => import("./bloom"),
  },
  {
    id: "register",
    label: "Register",
    labelTh: "ตรงพิมพ์",
    load: () => import("./register"),
  },
  {
    id: "separation",
    label: "Separation",
    labelTh: "สีแตก",
    load: () => import("./separation"),
  },
  {
    id: "crock",
    label: "Crock",
    labelTh: "สีตก",
    load: () => import("./crock"),
  },
  {
    id: "burn",
    label: "Burn Test",
    labelTh: "ทดสอบเส้นใย",
    load: () => import("./burn"),
  },
  {
    id: "tape",
    label: "The Tape",
    labelTh: "เทปเจาะรู",
    load: () => import("./tape"),
  },
  {
    id: "marker",
    label: "The Marker",
    labelTh: "ผังวางแบบ",
    load: () => import("./marker"),
  },
  {
    id: "pull",
    label: "One Pull",
    labelTh: "ปาดสี",
    load: () => import("./pull"),
  },
  {
    id: "wearing",
    label: "The Wearing",
    labelTh: "ทรงจำ",
    load: () => import("./wearing"),
  },
]

export const DEFAULT_GATE_EFFECT = "bloom"

export function findEffect(id: string | null | undefined): GateEffectEntry {
  const found = id ? GATE_EFFECTS.find((entry) => entry.id === id) : undefined
  return found ?? (GATE_EFFECTS[0] as GateEffectEntry)
}
