/**
 * The page's single WebGL slot.
 *
 * Browsers cap live WebGL contexts, and a page that spends its shader twice
 * loses both — so every shader surface on the site asks here first. The first
 * to mount takes the slot; everyone else falls back to whatever it stands in
 * front of. Today the dithered photographs are the only shader surface (the
 * gate's figure draws with Canvas 2D and never asks), but the slot stays a
 * separate module so the next lazy chunk can ask a yes/no question without
 * carrying next/dynamic and the paper-shaders wrapper.
 */

let shaderSlotTaken = false
let webglSupport: boolean | null = null

/** paper-shaders THROWS without WebGL — probe before ever mounting one. */
export function supportsWebGL(): boolean {
  if (webglSupport !== null) return webglSupport
  try {
    const canvas = document.createElement("canvas")
    webglSupport = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"))
  } catch {
    webglSupport = false
  }
  return webglSupport
}

export function isShaderSlotTaken(): boolean {
  return shaderSlotTaken
}

export function acquireShaderSlot(): boolean {
  if (shaderSlotTaken || !supportsWebGL()) return false
  shaderSlotTaken = true
  return true
}

export function releaseShaderSlot(): void {
  shaderSlotTaken = false
}
