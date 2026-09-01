"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { findEffect } from "./effects"
import { GateLab } from "./GateLab"

const STORAGE_KEY = "arthen.gate"

/**
 * The gate host.
 *
 * It does three small things and nothing else: it holds the guard that keeps
 * the gate off the LCP path (never SSR'd, armed only after idle, never
 * mounted under saveData), it decides WHICH effect is on the gate, and it
 * hands that effect to the surface. Everything about how a gate behaves
 * lives in `surface.ts`; everything about what it draws lives in one file
 * under `effects/`.
 *
 * Effect selection, in order: `?gate=<id>` for a shareable link, then the
 * last choice in localStorage, then the section default. The switcher is
 * rendered only in development or behind `?lab=1`, so visitors never see it.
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
  const [effectId, setEffectId] = useState<string | null>(null)
  const [labVisible, setLabVisible] = useState(false)

  // Guard chain, then arm after the browser goes idle.
  useEffect(() => {
    if (effect !== "bloom") return
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (connection?.saveData) return

    const params = new URLSearchParams(window.location.search)
    let stored: string | null = null
    try {
      stored = window.localStorage.getItem(STORAGE_KEY)
    } catch {
      // A private window can refuse storage; the default is a fine answer.
    }
    setEffectId(findEffect(params.get("gate") ?? stored).id)
    setLabVisible(process.env.NODE_ENV !== "production" || params.get("lab") === "1")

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

  // Mount the selected effect onto the surface. Re-runs on a swap.
  useEffect(() => {
    if (!armed || !effectId) return
    const canvas = canvasRef.current
    const section = rootRef.current?.closest(".sf-gate")
    if (!canvas || !(section instanceof HTMLElement)) return

    let disposed = false
    let cleanup: (() => void) | undefined

    const boot = async () => {
      const entry = findEffect(effectId)
      const [{ mountGateSurface }, module] = await Promise.all([import("./surface"), entry.load()])
      if (disposed) return
      cleanup = mountGateSurface(section, canvas, module.create(), { density })
    }

    void boot()
    return () => {
      disposed = true
      cleanup?.()
    }
  }, [armed, effectId, density])

  const onChange = useCallback((id: string) => {
    setEffectId(id)
    try {
      window.localStorage.setItem(STORAGE_KEY, id)
    } catch {
      // Storage is a convenience here, never a requirement.
    }
  }, [])

  if (!armed || !effectId) return null
  return (
    <>
      <div ref={rootRef} className="sf-gate-field" aria-hidden="true">
        <canvas ref={canvasRef} className="sf-gate-canvas" />
      </div>
      {labVisible ? <GateLab value={effectId} onChange={onChange} /> : null}
    </>
  )
}
