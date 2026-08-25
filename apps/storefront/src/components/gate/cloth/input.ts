/**
 * Pointer handling for the cloth: passive listeners mapping client
 * coordinates into cloth space and reporting drag vectors. touch-action:
 * none on the canvas (CSS) is what stops scrolling — no preventDefault.
 */

export interface PointerHandlers {
  onDrag: (x: number, y: number, dx: number, dy: number) => void
  onWake: () => void
}

export function attachPointer(canvas: HTMLCanvasElement, handlers: PointerHandlers): () => void {
  let down = false
  let lastX = 0
  let lastY = 0

  const toLocal = (event: PointerEvent): [number, number] => {
    const rect = canvas.getBoundingClientRect()
    return [event.clientX - rect.left, event.clientY - rect.top]
  }

  const onDown = (event: PointerEvent) => {
    down = true
    ;[lastX, lastY] = toLocal(event)
    handlers.onWake()
  }
  const onMove = (event: PointerEvent) => {
    handlers.onWake()
    if (!down) return
    const [x, y] = toLocal(event)
    handlers.onDrag(x, y, x - lastX, y - lastY)
    lastX = x
    lastY = y
  }
  const onUp = () => {
    down = false
  }

  canvas.addEventListener("pointerdown", onDown, { passive: true })
  canvas.addEventListener("pointermove", onMove, { passive: true })
  window.addEventListener("pointerup", onUp, { passive: true })
  window.addEventListener("pointercancel", onUp, { passive: true })
  return () => {
    canvas.removeEventListener("pointerdown", onDown)
    canvas.removeEventListener("pointermove", onMove)
    window.removeEventListener("pointerup", onUp)
    window.removeEventListener("pointercancel", onUp)
  }
}
