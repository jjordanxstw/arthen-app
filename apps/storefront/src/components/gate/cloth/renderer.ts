import type { ClothEngine } from "./engine"

/**
 * Lines only, one path: every intact constraint goes into a single
 * beginPath()/stroke() pair per frame — the difference between 60fps and a
 * slideshow at 3k+ segments. Points are never drawn.
 */
export function drawCloth(
  ctx: CanvasRenderingContext2D,
  engine: ClothEngine,
  width: number,
  height: number,
  stroke: string,
): void {
  ctx.clearRect(0, 0, width, height)
  ctx.strokeStyle = stroke
  ctx.lineWidth = 1
  ctx.lineCap = "round"
  ctx.beginPath()
  const { pos, pairs, alive, constraintCount } = engine
  for (let k = 0; k < constraintCount; k += 1) {
    if (alive[k] === 0) continue
    const a = (pairs[k * 2] as number) * 2
    const b = (pairs[k * 2 + 1] as number) * 2
    ctx.moveTo(pos[a] as number, pos[a + 1] as number)
    ctx.lineTo(pos[b] as number, pos[b + 1] as number)
  }
  ctx.stroke()
}

/** The thread colour comes from the token system, cached per (re)build. */
export function threadColor(canvas: HTMLCanvasElement): string {
  const value = getComputedStyle(canvas).getPropertyValue("--color-border-strong").trim()
  return value === "" ? "currentColor" : value
}
