"use client"

import { useEffect, useRef, useState } from "react"
import { copy } from "@/copy"
// Type-only: erased at build, so the physics stays in its lazy chunk.
import type { StitchBinding } from "./cloth/motif"
import type { ClothPalette } from "./cloth/renderer"

/**
 * Client island for the interactive cloth. Owns every guard from the spec:
 * never SSR'd or part of the LCP (the panel paints first; physics modules
 * load via dynamic import after requestIdleCallback), never mounts under
 * prefers-reduced-motion or saveData, and on slow mobile hardware tears
 * itself down to the static SVG grid after a 2s FPS audit. The cloth is
 * rebuilt fresh on every page load. The loop stops when the tab is hidden,
 * the gate leaves the viewport, or the cloth settles — a pointer wakes it.
 */
export function ClothGate({
  effect,
  density,
}: {
  effect: "cloth" | "none"
  density: "auto" | "low" | "high"
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const resetRef = useRef<(() => void) | null>(null)
  const [armed, setArmed] = useState(false)
  const [showReset, setShowReset] = useState(false)

  // Guard chain, then arm after the browser goes idle.
  useEffect(() => {
    if (effect !== "cloth") return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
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

  // Physics lifecycle — only once armed.
  useEffect(() => {
    if (!armed) return
    const canvas = canvasRef.current
    const section = rootRef.current?.closest(".sf-gate")
    if (!canvas || !section) return

    let disposed = false
    let cleanup: (() => void) | undefined

    const boot = async () => {
      const [
        { clothConfig, resolveBreakpoint },
        { ClothEngine },
        renderer,
        { attachPointer },
        motif,
      ] = await Promise.all([
        import("./cloth/config"),
        import("./cloth/engine"),
        import("./cloth/renderer"),
        import("./cloth/input"),
        import("./cloth/motif"),
      ])
      if (disposed) return

      const ctx = canvas.getContext("2d")
      if (!ctx) return
      section.setAttribute("data-cloth-live", "")

      const coarse = window.matchMedia("(pointer: coarse)").matches
      let engine: InstanceType<typeof ClothEngine>
      let stitches: StitchBinding
      let palette: ClothPalette
      let width = 0
      let height = 0

      const build = () => {
        width = section.clientWidth
        height = section.clientHeight
        const dpr = Math.min(window.devicePixelRatio || 1, clothConfig.dprCap)
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        const bp = resolveBreakpoint(density, window.innerWidth)
        const [cols, rows] = clothConfig.grids[bp]
        const sheetHeight = height * 0.92
        engine = new ClothEngine(cols, rows, width, sheetHeight, {
          gravity: clothConfig.gravity,
          damping: clothConfig.damping,
          iterations: coarse ? clothConfig.iterations.mobile : clothConfig.iterations.desktop,
          tearThreshold: clothConfig.tearThreshold,
          dragRadius: clothConfig.dragRadius,
          dragForce: clothConfig.dragForce,
          softPinWeight: clothConfig.softPinWeight,
          maxDisplacement: clothConfig.maxDisplacement,
        })
        // Stitches bind to the weave, so they are rebuilt with it.
        stitches = motif.buildStitches(clothConfig.motif, cols, rows, width, sheetHeight)
        palette = renderer.readPalette(canvas)
      }
      let stitchStart = performance.now()
      build()
      resetRef.current = () => {
        build()
        stitchStart = performance.now()
        wake()
      }

      // ── loop control ────────────────────────────────────────────────
      let raf = 0
      let running = false
      let visible = true
      let inView = true
      let settledSince = 0
      let dead = false
      // Mobile watchdog: first fpsWindowMs only.
      const bootTime = performance.now()
      let frames = 0
      let watchdogArmed = coarse

      const frame = (now: number) => {
        raf = 0
        if (!running) return
        engine.applyWind(now / 1000, clothConfig.wind.strength, clothConfig.wind.gust)
        engine.step()
        const phase = motif.stitchPhaseAt(now - stitchStart, stitches.count, clothConfig.stitchIn)
        renderer.drawCloth(ctx, engine, width, height, palette, stitches, phase.reveal)
        if (phase.sewing) renderer.drawNeedle(ctx, stitches, phase.reveal, palette)

        if (watchdogArmed) {
          frames += 1
          const elapsed = now - bootTime
          if (elapsed >= clothConfig.fpsWindowMs) {
            watchdogArmed = false
            const fps = (frames / elapsed) * 1000
            if (fps < clothConfig.fpsFloor) {
              teardown()
              return
            }
          }
        }

        if (engine.isSettled(clothConfig.settleEpsilon)) {
          if (settledSince === 0) settledSince = now
          else if (now - settledSince > clothConfig.settleMs) {
            running = false
            return
          }
        } else {
          settledSince = 0
        }
        raf = requestAnimationFrame(frame)
      }
      const start = () => {
        if (dead || running || !visible || !inView) return
        running = true
        settledSince = 0
        if (!raf) raf = requestAnimationFrame(frame)
      }
      const stop = () => {
        running = false
        if (raf) {
          cancelAnimationFrame(raf)
          raf = 0
        }
      }
      const wake = () => start()
      const teardown = () => {
        dead = true
        stop()
        section.removeAttribute("data-cloth-live")
        canvas.remove()
      }

      const detachInput = attachPointer(canvas, {
        onDrag: (x, y, dx, dy) => engine.drag(x, y, dx, dy),
        onWake: wake,
      })

      const onVisibility = () => {
        visible = document.visibilityState === "visible"
        if (visible) start()
        else stop()
      }
      document.addEventListener("visibilitychange", onVisibility)

      const io = new IntersectionObserver((entries) => {
        inView = entries[0]?.isIntersecting ?? true
        if (inView) start()
        else stop()
      })
      io.observe(section)

      let resizeTimer = 0
      const onResize = () => {
        window.clearTimeout(resizeTimer)
        resizeTimer = window.setTimeout(() => {
          if (dead) return
          build()
          wake()
        }, clothConfig.resizeDebounceMs)
      }
      window.addEventListener("resize", onResize, { passive: true })

      const resetPoll = window.setInterval(() => {
        if (!dead) setShowReset(engine.tornRatio() > clothConfig.resetAtTornRatio)
      }, 1000)

      start()

      cleanup = () => {
        stop()
        detachInput()
        document.removeEventListener("visibilitychange", onVisibility)
        io.disconnect()
        window.removeEventListener("resize", onResize)
        window.clearTimeout(resizeTimer)
        window.clearInterval(resetPoll)
        section.removeAttribute("data-cloth-live")
        resetRef.current = null
      }
    }

    void boot()
    return () => {
      disposed = true
      cleanup?.()
    }
  }, [armed, density])

  if (!armed) return null
  return (
    <div ref={rootRef} className="sf-gate-cloth" aria-hidden="true">
      <canvas ref={canvasRef} className="sf-gate-canvas" />
      {showReset ? (
        <button
          type="button"
          className="ui-button ui-button--ghost ui-button--sm sf-gate-reset"
          onClick={() => resetRef.current?.()}
        >
          {copy.gate.reset}
        </button>
      ) : null}
    </div>
  )
}
