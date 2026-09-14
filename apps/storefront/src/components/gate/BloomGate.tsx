"use client"

import { useEffect, useRef, useState } from "react"
import { DEFAULT_GATE_EFFECT, findEffect } from "./effects"
import type { GateEffectOptions } from "./effects/types"

/**
 * The gate host.
 *
 * It does two small things and nothing else: it holds the guard that keeps the
 * gate off the LCP path (never SSR'd, armed only after idle, never mounted
 * under saveData), and it hands the registered effect to the surface.
 * Everything about how a gate behaves lives in `surface.ts`; everything about
 * what it draws lives behind `effects/backdrop.ts`.
 */

/**
 * Outside production the URL can pick the room, the palette and the second of
 * the loop, so any of them can be compared frame by frame:
 *
 *   ?scene=temple|atelier|studio|bar  which backdrop mounts
 *   ?gate=mono|color   the quantisation
 *   &t=<seconds>       hold the 28-second loop at this second
 *
 * Anything under `gate` also stamps a frame counter on the canvas
 * (`data-gate-frame`) so a screenshot can wait for a real frame. In production
 * this is dead code and the registry's default applies.
 */
function readDevGateOptions(): GateEffectOptions | undefined {
  if (process.env.NODE_ENV === "production") return undefined
  const params = new URLSearchParams(window.location.search)
  const gate = params.get("gate")
  if (gate === null) return undefined
  const mode: GateEffectOptions["mode"] = gate === "color" || gate === "mono" ? gate : undefined
  const seconds = Number(params.get("t"))
  return {
    mode,
    freezeAtSec: params.has("t") && Number.isFinite(seconds) ? seconds : undefined,
    debug: true,
  }
}

/** Which backdrop the URL asks for, outside production. */
function readDevScene(): string | undefined {
  if (process.env.NODE_ENV === "production") return undefined
  return new URLSearchParams(window.location.search).get("scene") ?? undefined
}

export function BloomGate({
  effect,
  density,
}: {
  effect: "bloom" | "none"
  density: "auto" | "low" | "high"
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [armed, setArmed] = useState(false)

  // Guard chain, then arm after the browser goes idle.
  useEffect(() => {
    if (effect !== "bloom") return
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (connection?.saveData) return

    let cancelled = false
    const arm = () => {
      if (cancelled) return
      setArmed(true)
    }
    // timeout guarantees arming even when the browser never reports idle.
    const hasIdle = typeof window.requestIdleCallback === "function"
    const handle = hasIdle
      ? window.requestIdleCallback(arm, { timeout: 2000 })
      : window.setTimeout(arm, 1500)
    return () => {
      cancelled = true
      if (hasIdle && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(handle)
      } else {
        window.clearTimeout(handle)
      }
    }
  }, [effect])

  // Mount the effect onto the surface.
  useEffect(() => {
    if (!armed) return
    const canvas = canvasRef.current
    const section = rootRef.current?.closest(".sf-gate")
    if (!canvas || !(section instanceof HTMLElement)) return

    let disposed = false
    let cleanup: (() => void) | undefined

    const boot = async () => {
      const entry = findEffect(readDevScene() ?? DEFAULT_GATE_EFFECT)
      // The server stamped the default; a `?scene=` override re-dresses the
      // panel for the room that actually mounts.
      if (entry.id !== DEFAULT_GATE_EFFECT) section.dataset.gateRoom = entry.id
      const [{ mountGateSurface }, module] = await Promise.all([import("./surface"), entry.load()])
      if (disposed) return
      cleanup = mountGateSurface(section, canvas, module.create(readDevGateOptions()), { density })
    }

    void boot()
    return () => {
      disposed = true
      cleanup?.()
    }
  }, [armed, density])

  if (!armed) return null
  return (
    <div ref={rootRef} className="sf-gate-field" aria-hidden="true">
      <canvas ref={canvasRef} className="sf-gate-canvas" />
    </div>
  )
}
