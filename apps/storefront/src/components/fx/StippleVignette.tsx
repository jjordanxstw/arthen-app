"use client"

import { useEffect, useRef } from "react"
// Type-only: erased at build, so the engine stays in its lazy chunk.
import type { BloomPalette } from "../gate/bloom/renderer"
import type { DotField } from "../gate/bloom/stipple"
import { hasSaveData, prefersReducedMotion, useIdleArmed } from "./motion-guards"

/**
 * One flower from the gate's engine, grown inside whatever box this sits in —
 * the engine itself is reused untouched (plan → screen → stamp/paint), only
 * the planning dials change: a single bloom, allowed to fill the frame.
 *
 * Modes:
 *   grow — draws itself once, then holds and twinkles for as long as it is
 *          on screen. For quiet corners that deserve a specimen.
 *   wilt — the full cycle: draw → hold → erase petal by petal → replant a
 *          different flower. The erase IS the wilt; this is the 404/error
 *          voice — a record that keeps decaying.
 *
 * Same guard chain as the gate: armed after idle, never under saveData, a
 * still single frame under reduced motion, FPS watchdog on coarse pointers,
 * paused off-screen and on hidden tabs.
 */
export function StippleVignette({ mode = "grow" }: { mode?: "grow" | "wilt" }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const armed = useIdleArmed()

  useEffect(() => {
    if (!armed) return
    if (hasSaveData()) return
    const canvas = canvasRef.current
    const host = canvas?.parentElement
    if (!canvas || !host) return

    let disposed = false
    let cleanup: (() => void) | undefined

    const boot = async () => {
      const [{ bloomConfig, resolveBreakpoint }, { planGarden }, { SPECIES }, stipple, renderer] =
        await Promise.all([
          import("../gate/bloom/config"),
          import("../gate/bloom/garden"),
          import("../gate/bloom/species"),
          import("../gate/bloom/stipple"),
          import("../gate/bloom/renderer"),
        ])
      if (disposed) return

      const ctx = canvas.getContext("2d")
      const scratch = stipple.createScratch()
      const layer = document.createElement("canvas")
      const layerCtx = layer.getContext("2d")
      if (!ctx || !scratch || !layerCtx) return

      const still = prefersReducedMotion()

      let width = 0
      let height = 0
      let field: DotField
      let palette: BloomPalette
      let spark: HTMLCanvasElement | null = null
      let revealed = 0
      let settled = 0
      let erasing = 0
      let cleared = 0
      let planted = false
      // A fresh seed per mount and per cycle — every visit grows a different flower.
      let generation = Math.floor(Math.random() * 0xffff)

      const build = () => {
        width = host.clientWidth
        height = host.clientHeight
        if (width < 1 || height < 1) return false
        const dpr = Math.min(window.devicePixelRatio || 1, bloomConfig.dprCap)
        for (const surface of [canvas, layer]) {
          surface.width = Math.round(width * dpr)
          surface.height = Math.round(height * dpr)
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0)

        const bp = resolveBreakpoint("auto", width, height)
        const spacing = bloomConfig.lattice[bp]
        // One flower, freed to fill the box: the plot grid collapses to a
        // single cell, the size caps open up, and nothing is kept clear.
        const one = Math.max(width, height)
        const plots = planGarden(
          width,
          height,
          bp,
          {
            ...bloomConfig,
            bloomCount: { min: 1, max: 1 },
            bloomScale: [0.9, 1] as const,
            bloomCap: { desktop: 0.85, tablet: 0.85, mobile: 0.85 },
            plotSize: { desktop: one, tablet: one, mobile: one },
            plotJitter: 0,
            keepClear: [0] as const,
          },
          SPECIES.length,
          0x5eed + generation * 0x9e37,
        )
        field = stipple.buildField(plots, SPECIES, { width, height, spacing }, scratch, bloomConfig)
        palette = renderer.readPalette(canvas)
        spark = renderer.makeSpark(64, palette.glow)
        revealed = 0
        settled = 0
        erasing = 0
        cleared = 0
        return true
      }

      const finish = () => {
        revealed = field.count
        settled = field.count
        renderer.stamp(layerCtx, field, 0, field.count, palette)
        renderer.paint(
          ctx,
          layer,
          field,
          {
            elapsed: field.durationMs,
            now: 0,
            settled,
            revealed,
            eraseElapsed: -1,
            erasing,
            cleared,
            quiet: true,
          },
          palette,
          spark,
          bloomConfig,
          width,
          height,
        )
      }

      let raf = 0
      let running = false
      let visible = true
      let inView = true
      let dead = false
      let elapsedBase = 0
      let resumedAt = 0
      let lastCut = 0
      let bootTime = 0
      let frames = 0
      let watchdogArmed = window.matchMedia("(pointer: coarse)").matches

      const frame = (now: number) => {
        raf = 0
        if (!running) return
        const elapsed = elapsedBase + (now - resumedAt)

        while (revealed < field.count && (field.appearAt[revealed] as number) <= elapsed) {
          revealed += 1
        }
        let landed = settled
        while (
          landed < revealed &&
          elapsed - (field.appearAt[landed] as number) >= bloomConfig.reveal.popMs
        ) {
          landed += 1
        }
        if (landed > settled) {
          renderer.stamp(layerCtx, field, settled, landed, palette)
          settled = landed
        }

        // wilt runs the gate's full cycle; grow stops at the hold and twinkles.
        const cycle = bloomConfig.cycle
        const holdEnd = field.durationMs + bloomConfig.reveal.popMs + cycle.holdMs
        let eraseElapsed = -1
        if (mode === "wilt" && settled >= field.count && elapsed >= holdEnd) {
          eraseElapsed = elapsed - holdEnd
          while (
            erasing < field.count &&
            (field.vanishAt[field.count - 1 - erasing] as number) <= eraseElapsed
          ) {
            erasing += 1
          }
          renderer.unstamp(layerCtx, field, field.count - erasing, field.count - lastCut)
          lastCut = erasing
          while (
            cleared < erasing &&
            eraseElapsed - (field.vanishAt[field.count - 1 - cleared] as number) >=
              bloomConfig.reveal.popMs
          ) {
            cleared += 1
          }
          if (cleared >= field.count && eraseElapsed >= field.eraseMs + cycle.pauseMs) {
            // Same as the gate: hold the bare frame, re-plan off the loop.
            stop()
            ctx.clearRect(0, 0, width, height)
            scheduleRebuild()
            return
          }
        }

        renderer.paint(
          ctx,
          layer,
          field,
          { elapsed, now, settled, revealed, eraseElapsed, erasing, cleared },
          palette,
          spark,
          bloomConfig,
          width,
          height,
        )

        if (watchdogArmed) {
          frames += 1
          const ran = now - bootTime
          if (ran >= bloomConfig.fpsWindowMs) {
            watchdogArmed = false
            if ((frames / ran) * 1000 < bloomConfig.fpsFloor) {
              finish()
              dead = true
              stop()
              return
            }
          }
        }

        raf = requestAnimationFrame(frame)
      }

      const start = () => {
        if (dead || still || running || !visible || !inView) return
        running = true
        resumedAt = performance.now()
        if (bootTime === 0) bootTime = resumedAt
        if (!raf) raf = requestAnimationFrame(frame)
      }
      const stop = () => {
        if (running) elapsedBase += performance.now() - resumedAt
        running = false
        if (raf) {
          cancelAnimationFrame(raf)
          raf = 0
        }
      }
      let rebuildHandle = 0
      let rebuildViaTimeout = false
      const scheduleRebuild = () => {
        const rebuild = () => {
          rebuildHandle = 0
          if (disposed || dead) return
          generation += 1
          if (!build()) return
          lastCut = 0
          elapsedBase = 0
          start()
        }
        const hasIdle = typeof window.requestIdleCallback === "function"
        rebuildViaTimeout = !hasIdle
        rebuildHandle = hasIdle
          ? window.requestIdleCallback(rebuild, { timeout: bloomConfig.cycle.pauseMs })
          : window.setTimeout(rebuild, 1)
      }
      const cancelRebuild = () => {
        if (!rebuildHandle) return
        if (rebuildViaTimeout) window.clearTimeout(rebuildHandle)
        else if (typeof window.cancelIdleCallback === "function") {
          window.cancelIdleCallback(rebuildHandle)
        }
        rebuildHandle = 0
      }
      const plant = (replay: boolean) => {
        cancelRebuild()
        if (!build()) return
        lastCut = 0
        if (still || !replay) {
          finish()
          planted = true
          return
        }
        elapsedBase = 0
        planted = true
        start()
      }
      plant(true)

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
      io.observe(host)

      let resizeTimer = 0
      const ro = new ResizeObserver(() => {
        window.clearTimeout(resizeTimer)
        resizeTimer = window.setTimeout(() => {
          if (dead || !planted) return
          if (host.clientWidth === width && host.clientHeight === height) return
          plant(settled < field.count)
        }, bloomConfig.resizeDebounceMs)
      })
      ro.observe(host)

      cleanup = () => {
        stop()
        cancelRebuild()
        document.removeEventListener("visibilitychange", onVisibility)
        io.disconnect()
        ro.disconnect()
        window.clearTimeout(resizeTimer)
      }
    }

    void boot()
    return () => {
      disposed = true
      cleanup?.()
    }
  }, [armed, mode])

  return (
    <div className="sf-vignette" aria-hidden="true">
      <canvas ref={canvasRef} className="sf-vignette-canvas" />
    </div>
  )
}
