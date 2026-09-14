/**
 * The gate surface — every guard the gate has ever had, owned exactly once.
 *
 * This was extracted from BloomGate's island so that a second, third and
 * eighth effect cannot each ship a divergent copy of the watchdog, the
 * pausable clock and the resize dance. An effect gets a built context and
 * three lifecycle calls; the surface keeps the promises:
 *
 *   - never SSR'd and never the LCP (the host arms this after idle)
 *   - never mounts under saveData (the host checks before importing)
 *   - one finished frame under prefers-reduced-motion, never a loop
 *   - a ROLLING fps audit: two bad windows in a row and the gate freezes to
 *     a still. The old boot-window version measured the first two seconds,
 *     passed, disarmed forever and never saw the frame that actually hurt —
 *     and it only ever armed on coarse pointers, so a struggling laptop was
 *     never measured at all.
 *   - the clock pauses with the loop, so a hidden tab never eats the drawing
 *   - the canvas takes no pointer: events bubble from the section, so links,
 *     the panel and the lab switcher keep working untouched
 */

import type { GateEffect } from "./effects/types"
import {
  type Box,
  createScratch,
  readPalette,
  resolveBreakpoint,
  surfaceConfig,
} from "./surface-config"

export interface GateSurfaceOptions {
  density: "auto" | "low" | "high"
  /** Anything the effect must not swallow clicks from, beyond the defaults. */
  ignoreSelector?: string
}

const DEFAULT_IGNORE = "a,button,input,select,textarea,label,.sf-gate-panel,.sf-plate"

export function mountGateSurface(
  section: HTMLElement,
  canvas: HTMLCanvasElement,
  effect: GateEffect,
  options: GateSurfaceOptions,
): () => void {
  const ctx = canvas.getContext("2d")
  const scratch = createScratch()
  const layer = document.createElement("canvas")
  const layerCtx = layer.getContext("2d")
  if (!ctx || !scratch || !layerCtx) return () => {}

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const ignore = options.ignoreSelector ?? DEFAULT_IGNORE

  let width = 0
  let height = 0
  let built = false
  let disposed = false

  let raf = 0
  let running = false
  let visible = true
  let inView = true
  let dead = false

  // The clock only advances while the loop runs.
  let elapsedBase = 0
  let resumedAt = 0
  let lastFrameAt = 0

  // Rolling watchdog state.
  let windowStart = 0
  let windowFrames = 0
  let badWindows = 0

  let lastCursor = ""

  const getElapsed = () => (running ? elapsedBase + (performance.now() - resumedAt) : elapsedBase)

  /**
   * Every row of the panel, measured from the live DOM, so an effect knows
   * what to stay clear of however the panel reflows. Rows rather than the
   * panel as a whole: one box around the lot hollows out the whole middle of
   * a phone.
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

  /**
   * The rows as one string, so a reflow of the panel — a subscribe field
   * turning into its thank-you, a late font — can be told from a scroll. A
   * room that fits itself round the panel has to follow it.
   */
  let panelSignature = ""
  const signPanel = () =>
    readPanelRows()
      .map((box) => [box.x, box.y, box.width, box.height].map(Math.round).join(","))
      .join(";")

  const paintStill = () => {
    if (!built) return
    if (effect.finish) effect.finish()
    else effect.paint(getElapsed(), performance.now())
  }

  const requestPaint = () => {
    if (!running) paintStill()
  }

  const build = (): boolean => {
    width = section.clientWidth
    height = section.clientHeight
    if (width < 1 || height < 1) return false
    const dpr = Math.min(window.devicePixelRatio || 1, surfaceConfig.dprCap)
    for (const target of [canvas, layer]) {
      target.width = Math.round(width * dpr)
      target.height = Math.round(height * dpr)
    }
    // Assigning width resets the transform, so scale after, not before.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // The gate's own box, not the window: a phone held sideways is a short
    // viewport, not a tablet.
    effect.build({
      ctx,
      layer,
      layerCtx,
      scratch,
      width,
      height,
      palette: readPalette(canvas),
      keepOut: readPanelRows(),
      breakpoint: resolveBreakpoint(options.density, width, height),
      still,
      requestPaint,
    })
    panelSignature = signPanel()
    built = true
    return true
  }

  const stop = () => {
    if (running) elapsedBase += performance.now() - resumedAt
    running = false
    if (raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  const frame = (now: number) => {
    raf = 0
    if (!running) return
    const elapsed = elapsedBase + (now - resumedAt)
    const dt = lastFrameAt === 0 ? 16.7 : Math.min(64, now - lastFrameAt)
    lastFrameAt = now

    effect.step?.(dt, now, elapsed)
    effect.paint(elapsed, now)

    // Rolling audit. Two consecutive bad windows, so one hiccup from another
    // tab cannot kill a gate that is actually fine.
    windowFrames += 1
    if (windowStart === 0) windowStart = now
    const ran = now - windowStart
    if (ran >= surfaceConfig.fpsWindowMs) {
      const fps = (windowFrames / ran) * 1000
      windowStart = now
      windowFrames = 0
      badWindows = fps < surfaceConfig.fpsFloor ? badWindows + 1 : 0
      if (badWindows >= 2) {
        dead = true
        stop()
        paintStill()
        return
      }
    }

    raf = requestAnimationFrame(frame)
  }

  const start = () => {
    if (dead || still || running || !visible || !inView || !built || disposed) return
    running = true
    resumedAt = performance.now()
    lastFrameAt = 0
    windowStart = 0
    windowFrames = 0
    if (!raf) raf = requestAnimationFrame(frame)
  }

  const plant = () => {
    if (!build()) return
    if (still) {
      paintStill()
      return
    }
    elapsedBase = 0
    badWindows = 0
    start()
  }

  section.setAttribute("data-bloom-live", "")
  plant()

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
      if (dead || !built || disposed) return
      // Mobile browsers fire resize as the address bar slides away. The gate
      // is sized in svh so its box does not actually move — without this
      // guard every scroll would rebuild. A panel that has reflowed is a
      // different matter: the effect was built round the old rows.
      if (
        section.clientWidth === width &&
        section.clientHeight === height &&
        signPanel() === panelSignature
      ) {
        return
      }
      plant()
    }, surfaceConfig.resizeDebounceMs)
  }
  window.addEventListener("resize", onResize, { passive: true })
  const ro = new ResizeObserver(onResize)
  ro.observe(section)
  for (const row of section.querySelectorAll(".sf-gate-panel > *")) ro.observe(row)

  const localPoint = (event: { clientX: number; clientY: number }) => {
    const origin = section.getBoundingClientRect()
    return { x: event.clientX - origin.left, y: event.clientY - origin.top }
  }

  const syncCursor = () => {
    const next = dead ? "" : (effect.cursor?.() ?? "")
    if (next === lastCursor) return
    lastCursor = next
    section.style.cursor = next
  }

  const onPointerMove = (event: Event) => {
    if (dead || !built) return
    const pointer = event as PointerEvent
    // A finger has no hover: it would leave the effect reacting to wherever
    // it last touched, forever.
    if (pointer.pointerType === "touch") return
    const point = localPoint(pointer)
    effect.pointerMove?.(point.x, point.y)
    syncCursor()
  }

  const onPointerLeave = () => {
    effect.pointerLeave?.()
    syncCursor()
  }

  const onClick = (event: Event) => {
    if (dead || !built) return
    const target = (event as MouseEvent).target as Element | null
    if (target?.closest(ignore)) return
    const point = localPoint(event as MouseEvent)
    const consumed = effect.click?.(point.x, point.y) ?? false
    if (consumed && still) paintStill()
    syncCursor()
  }

  section.addEventListener("pointermove", onPointerMove, { passive: true })
  section.addEventListener("pointerleave", onPointerLeave)
  section.addEventListener("click", onClick)

  return () => {
    disposed = true
    stop()
    document.removeEventListener("visibilitychange", onVisibility)
    io.disconnect()
    ro.disconnect()
    window.removeEventListener("resize", onResize)
    window.clearTimeout(resizeTimer)
    section.removeEventListener("pointermove", onPointerMove)
    section.removeEventListener("pointerleave", onPointerLeave)
    section.removeEventListener("click", onClick)
    section.style.cursor = ""
    section.removeAttribute("data-bloom-live")
    effect.dispose?.()
  }
}
