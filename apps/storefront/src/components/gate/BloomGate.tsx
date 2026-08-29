"use client"

import { useEffect, useRef, useState } from "react"
// Type-only: erased at build, so the field builder stays in its lazy chunk.
import type { BloomPalette } from "./bloom/renderer"
import type { Box, DotField } from "./bloom/stipple"

/**
 * Client island for the dot garden. Owns every guard the cloth gate owned:
 * never SSR'd or part of the LCP (the panel paints first; the field modules
 * load via dynamic import after requestIdleCallback), never mounts under
 * saveData, and on slow mobile hardware freezes to a still after a 2s FPS
 * audit. Under prefers-reduced-motion the garden is drawn complete in one
 * frame instead of animating — the art survives, the motion does not.
 *
 * The reveal clock pauses with the loop, so a tab switch never eats the
 * drawing. The loop then runs on: the garden holds, erases itself dot by dot
 * and flower by flower, and is replanted — for as long as the gate is on
 * screen and the tab is visible.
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

  // Field lifecycle — only once armed.
  useEffect(() => {
    if (!armed) return
    const canvas = canvasRef.current
    const section = rootRef.current?.closest(".sf-gate")
    if (!canvas || !section) return

    let disposed = false
    let cleanup: (() => void) | undefined

    const boot = async () => {
      const [{ bloomConfig, resolveBreakpoint }, { planGarden }, { SPECIES }, stipple, renderer] =
        await Promise.all([
          import("./bloom/config"),
          import("./bloom/garden"),
          import("./bloom/species"),
          import("./bloom/stipple"),
          import("./bloom/renderer"),
        ])
      if (disposed) return

      const ctx = canvas.getContext("2d")
      const scratch = stipple.createScratch()
      const layer = document.createElement("canvas")
      const layerCtx = layer.getContext("2d")
      if (!ctx || !scratch || !layerCtx) return
      section.setAttribute("data-bloom-live", "")

      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches

      /**
       * Every row of the panel, measured from the live DOM, so the garden
       * knows what to keep clear of however the panel reflows. Rows rather
       * than the panel as a whole: see `clearing` in stipple.ts.
       */
      const readPanelRows = (): Box[] => {
        const panel = section.querySelector(".sf-gate-panel")
        if (!panel) return []
        const origin = section.getBoundingClientRect()
        const parts = panel.children.length > 0 ? [...panel.children] : [panel]
        return parts
          .map((el) => {
            const rect = el.getBoundingClientRect()
            return {
              x: rect.left - origin.left,
              y: rect.top - origin.top,
              width: rect.width,
              height: rect.height,
            }
          })
          .filter((box) => box.width >= 1 && box.height >= 1)
      }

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
      /** Bumped every cycle so `replant` deals a different garden each time. */
      let generation = 0

      const build = () => {
        width = section.clientWidth
        height = section.clientHeight
        const dpr = Math.min(window.devicePixelRatio || 1, bloomConfig.dprCap)
        for (const surface of [canvas, layer]) {
          surface.width = Math.round(width * dpr)
          surface.height = Math.round(height * dpr)
        }
        // Assigning width resets the transform, so scale after, not before.
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0)

        // The gate's own box, not the window: a phone held sideways is a
        // short viewport, not a tablet.
        const bp = resolveBreakpoint(density, width, height)
        const spacing = bloomConfig.lattice[bp]
        // The same rows twice: the garden plants around them, and the stipple
        // fades whatever still reaches them.
        const panel = readPanelRows()
        const plots = planGarden(
          width,
          height,
          bp,
          bloomConfig,
          SPECIES.length,
          0x5eed + generation * 0x9e37,
          panel,
        )
        field = stipple.buildField(
          plots,
          SPECIES,
          { width, height, spacing },
          scratch,
          bloomConfig,
          panel,
        )
        palette = renderer.readPalette(canvas)
        spark = renderer.makeSpark(64, palette.glow)
        revealed = 0
        settled = 0
        erasing = 0
        cleared = 0
      }

      /** Skips the drawing and shows the finished garden — resize, or reduced motion. */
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

      // ── loop control ────────────────────────────────────────────────
      let raf = 0
      let running = false
      let visible = true
      let inView = true
      let dead = false
      // The reveal clock only advances while the loop runs, so a tab switch
      // pauses the drawing rather than skipping past it.
      let elapsedBase = 0
      let resumedAt = 0
      /** How far the erase has already been cut out of the layer. */
      let lastCut = 0
      // Mobile watchdog: first fpsWindowMs only.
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

        // ── the cycle: draw → hold → erase → pause → draw again ───────
        const cycle = bloomConfig.cycle
        const holdEnd = field.durationMs + bloomConfig.reveal.popMs + cycle.holdMs
        let eraseElapsed = -1
        if (cycle.loop && settled >= field.count && elapsed >= holdEnd) {
          eraseElapsed = elapsed - holdEnd
          while (
            erasing < field.count &&
            (field.vanishAt[field.count - 1 - erasing] as number) <= eraseElapsed
          ) {
            erasing += 1
          }
          // Cut them out of the layer in one go, then let them shrink away
          // on the live pass — they cannot shrink while the layer holds them.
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
            // Nothing on screen: the cheapest possible moment to rebuild.
            if (cycle.replant) generation += 1
            build()
            lastCut = 0
            elapsedBase = 0
            resumedAt = now
            raf = requestAnimationFrame(frame)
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
        // `still` is the reduced-motion brake: the garden is drawn, never animated.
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
      const plant = (replay: boolean) => {
        build()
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
      io.observe(section)

      let resizeTimer = 0
      const onResize = () => {
        window.clearTimeout(resizeTimer)
        resizeTimer = window.setTimeout(() => {
          if (dead || !planted) return
          // Mobile browsers fire resize as the address bar slides away. The
          // gate is sized in svh so its box does not actually move — without
          // this guard every scroll would replant and restart the drawing.
          if (section.clientWidth === width && section.clientHeight === height) return
          // A resize mid-drawing restarts it; once it has been seen, the new
          // garden simply appears — nobody wants the intro twice.
          plant(settled < field.count)
        }, bloomConfig.resizeDebounceMs)
      }
      window.addEventListener("resize", onResize, { passive: true })
      // Catches everything resize misses: an orientation change that settles
      // late, a soft keyboard, a container that reflows on its own.
      const ro = new ResizeObserver(onResize)
      ro.observe(section)

      cleanup = () => {
        stop()
        document.removeEventListener("visibilitychange", onVisibility)
        io.disconnect()
        ro.disconnect()
        window.removeEventListener("resize", onResize)
        window.clearTimeout(resizeTimer)
        section.removeAttribute("data-bloom-live")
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
    <div ref={rootRef} className="sf-gate-field" aria-hidden="true">
      <canvas ref={canvasRef} className="sf-gate-canvas" />
    </div>
  )
}
