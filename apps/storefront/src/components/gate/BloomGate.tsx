"use client"

import { useEffect, useRef, useState } from "react"
import { DEFAULT_GATE_EFFECT, findEffect } from "./effects"

/**
 * The gate host.
 *
 * It does two small things and nothing else: it holds the guard that keeps the
 * gate off the LCP path (never SSR'd, armed only after idle, never mounted
 * under saveData), and it hands the registered effect to the surface.
 * Everything about how a gate behaves lives in `surface.ts`; everything about
 * what it draws lives in `effects/backdrop.ts`, which is empty for now.
 */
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
      const entry = findEffect(DEFAULT_GATE_EFFECT)
      const [{ mountGateSurface }, module] = await Promise.all([import("./surface"), entry.load()])
      if (disposed) return
      cleanup = mountGateSurface(section, canvas, module.create(), { density })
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
