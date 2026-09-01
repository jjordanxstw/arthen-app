"use client"

import { useEffect, useRef } from "react"
import { prefersReducedMotion } from "../fx/motion-guards"

/**
 * The mark: a wireframe box with one wall missing.
 *
 * It turns by itself, slowly, and a drag takes it over with momentum — hold
 * and pull and it will go all the way round. Five walls are glass; the sixth
 * is not there at all, and behind the opening a sewing machine is running.
 * Nothing announces the opening: it comes round on its own eventually, or
 * sooner if someone plays with it, which is the point of hiding it.
 *
 * The machine is the gate's own joke — it is stitching the same running
 * stitch the needle out on the fabric leaves behind, so the box reads as
 * where the embroidery on the rest of the page is being made.
 *
 * CSS 3D, not WebGL: six elements and a transform, no library, no shader,
 * and it composites on the GPU beside a canvas that is already busy.
 */

const DRAG_X = 0.55
const DRAG_Y = 0.42
const TILT_LIMIT = 62
const DRIFT = 0.24
const FRICTION = 0.94

export function LogoBox({ label }: { label: string }) {
  const cubeRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const cube = cubeRef.current
    const canvas = canvasRef.current
    const host = hostRef.current
    if (!cube || !canvas || !host) return

    const still = prefersReducedMotion()
    const ctx = canvas.getContext("2d")

    // Start on a corner, so it reads as a box before it has moved at all.
    let rx = -16
    let ry = -32
    let vx = 0
    let vy = 0
    let dragging = false
    let lastX = 0
    let lastY = 0
    let raf = 0
    let visible = true
    let inView = true

    const styles = getComputedStyle(canvas)
    const ink = styles.getPropertyValue("--color-ink").trim() || "#fff"
    const faint = styles.getPropertyValue("--color-ink-faint").trim() || ink
    const thread = styles.getPropertyValue("--bloom-ink-amber").trim() || ink

    // ── the machine, drawn on a 24-unit grid so it stays pixel-crisp ─────
    const size = 96
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)

    const drawMachine = (time: number) => {
      if (!ctx) return
      const u = size / 24
      const box = (x: number, y: number, w: number, h: number) => {
        ctx.fillRect(Math.round(x * u), Math.round(y * u), Math.max(1, w * u), Math.max(1, h * u))
      }
      ctx.clearRect(0, 0, size, size)

      // The bed, the column and the arm — the machine's silhouette.
      ctx.fillStyle = ink
      box(2, 18, 20, 2)
      box(17, 7, 4, 11)
      box(6, 7, 15, 2)
      box(5, 9, 4, 3)

      // The needle bar, bobbing. This is the only part that has to move.
      const bob = still ? 0 : (Math.sin(time * 0.011) * 0.5 + 0.5) * 3.4
      box(6.4, 12, 1, 3.6 + bob)

      // The spool on top, and the thread running down into the head.
      const spin = still ? 0 : time * 0.004
      ctx.fillStyle = thread
      box(17.5, 4, 3, 3)
      ctx.save()
      ctx.translate(19 * u, 5.5 * u)
      ctx.rotate(spin)
      ctx.fillRect(-0.3 * u, -1.4 * u, 0.6 * u, 2.8 * u)
      ctx.restore()
      ctx.fillRect(6.9 * u, 9 * u, 1, 3 * u)
      ctx.fillRect(6.9 * u, 8.4 * u, 10.6 * u, 1)

      // The cloth creeping through, and the stitches it leaves behind.
      ctx.fillStyle = faint
      const creep = still ? 0 : (time * 0.0075) % 4
      box(3 - creep, 16.4, 13, 1.6)
      ctx.fillStyle = thread
      for (let i = 0; i < 7; i += 1) {
        const x = 7.2 + i * 1.5 - creep
        if (x < 3) continue
        ctx.fillRect(x * u, 17 * u, 0.85 * u, 1)
      }
    }

    const apply = () => {
      cube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`
    }
    apply()

    const frame = (now: number) => {
      raf = 0
      if (!dragging) {
        // Momentum bleeds off into a slow constant turn, so it is never still.
        vx *= FRICTION
        vy *= FRICTION
        ry += vx + (still ? 0 : DRIFT)
        rx += vy
        rx += (0 - rx) * 0.012
        if (Math.abs(vx) < 0.01) vx = 0
        if (Math.abs(vy) < 0.01) vy = 0
      }
      if (ry > 360 || ry < -360) ry %= 360
      apply()
      drawMachine(now)
      if (visible && inView && !still) raf = requestAnimationFrame(frame)
    }

    const run = () => {
      if (raf || !visible || !inView) return
      if (still) {
        apply()
        drawMachine(0)
        return
      }
      raf = requestAnimationFrame(frame)
    }
    const halt = () => {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
    }

    const onDown = (event: PointerEvent) => {
      dragging = true
      lastX = event.clientX
      lastY = event.clientY
      vx = 0
      vy = 0
      host.setPointerCapture(event.pointerId)
      host.setAttribute("data-grabbed", "")
      run()
    }
    const onMove = (event: PointerEvent) => {
      if (!dragging) return
      const dx = event.clientX - lastX
      const dy = event.clientY - lastY
      lastX = event.clientX
      lastY = event.clientY
      vx = dx * DRAG_X
      vy = -dy * DRAG_Y
      ry += vx
      rx = Math.max(-TILT_LIMIT, Math.min(TILT_LIMIT, rx + vy))
      apply()
      if (still) drawMachine(0)
    }
    const onUp = (event: PointerEvent) => {
      if (!dragging) return
      dragging = false
      host.releasePointerCapture(event.pointerId)
      host.removeAttribute("data-grabbed")
      run()
    }

    host.addEventListener("pointerdown", onDown)
    host.addEventListener("pointermove", onMove)
    host.addEventListener("pointerup", onUp)
    host.addEventListener("pointercancel", onUp)

    const onVisibility = () => {
      visible = document.visibilityState === "visible"
      if (visible) run()
      else halt()
    }
    document.addEventListener("visibilitychange", onVisibility)

    const io = new IntersectionObserver((entries) => {
      inView = entries[0]?.isIntersecting ?? true
      if (inView) run()
      else halt()
    })
    io.observe(host)
    run()

    return () => {
      halt()
      host.removeEventListener("pointerdown", onDown)
      host.removeEventListener("pointermove", onMove)
      host.removeEventListener("pointerup", onUp)
      host.removeEventListener("pointercancel", onUp)
      document.removeEventListener("visibilitychange", onVisibility)
      io.disconnect()
    }
  }, [])

  return (
    <div className="sf-logobox" ref={hostRef} data-hook="logo-box">
      <div className="sf-logobox-stage">
        <div className="sf-logobox-cube" ref={cubeRef}>
          {/* Five walls. The sixth — the back — is the way in. */}
          <span className="sf-logobox-face sf-logobox-face--front" />
          <span className="sf-logobox-face sf-logobox-face--left" />
          <span className="sf-logobox-face sf-logobox-face--right" />
          <span className="sf-logobox-face sf-logobox-face--top" />
          <span className="sf-logobox-face sf-logobox-face--bottom" />
          <div className="sf-logobox-inside">
            <canvas ref={canvasRef} className="sf-logobox-machine" />
          </div>
        </div>
      </div>
      <span className="ui-visually-hidden">{label}</span>
    </div>
  )
}
