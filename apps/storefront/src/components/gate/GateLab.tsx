"use client"

import { GATE_EFFECTS } from "./effects"

/**
 * The switcher — a plain native select pinned to the corner of the gate.
 *
 * It exists so the candidate gates can be compared on the real page rather
 * than in a screenshot, and it is deliberately a real `<select>`: a phone
 * gets its native picker and there is no custom dropdown to get wrong at the
 * one place the site can least afford a broken control.
 *
 * It is not shipped to visitors. The host renders it only in development or
 * when `?lab=1` is present, so a deploy preview can still be driven.
 */
export function GateLab({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <label className="sf-gate-lab">
      <span className="ui-visually-hidden">Gate effect</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {GATE_EFFECTS.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.label} · {entry.labelTh}
          </option>
        ))}
      </select>
    </label>
  )
}
