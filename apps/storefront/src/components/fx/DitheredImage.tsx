"use client"

import dynamic from "next/dynamic"
import Image, { type ImageProps } from "next/image"
import { Component, type ReactNode, useEffect, useRef, useState } from "react"
import { hasSaveData, prefersReducedMotion, useIdleArmed } from "./motion-guards"

const ImageDithering = dynamic(
  () => import("@paper-design/shaders-react").then((m) => m.ImageDithering),
  { ssr: false },
)

/**
 * A photograph that has passed through the machine: a real <Image> (always
 * server-rendered, dimensions reserved — the shader never touches LCP or
 * CLS) with an optional GPU ordered-dither layer over it.
 *
 * Treatments:
 *   reveal — loads dithered, then resolves to the clean photograph.
 *   hover  — clean until pointed at; dithers under the cursor.
 *
 * Budget: at most ONE live WebGL shader per page (browsers cap contexts; the
 * page that spends its shader twice loses both). First mounted instance takes
 * the slot, everyone else silently falls back to the plain image + the CSS
 * filter treatment every photograph already gets. The shader also never
 * mounts under reduced motion, saveData, before idle, or for an image the
 * GPU cannot read (cross-origin without CORS) — the taint test below fails
 * closed to the plain photograph.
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

/**
 * Last line of defence: a shader that still manages to throw (driver bugs,
 * lost contexts) disappears instead of taking the page's error boundary —
 * the plain photograph underneath always stands.
 */
export class ShaderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    return this.state.failed ? null : this.props.children
  }
}

/** The page's single WebGL slot — shared with every other shader surface. */
export function acquireShaderSlot(): boolean {
  if (shaderSlotTaken || !supportsWebGL()) return false
  shaderSlotTaken = true
  return true
}
export function releaseShaderSlot(): void {
  shaderSlotTaken = false
}

/**
 * Taint test: resolves an image the GPU is allowed to read, or rejects.
 * A canvas that cannot read the pixels throws on getImageData, and WebGL
 * would refuse the texture for the same reason.
 */
export function loadShaderImage(src: string): Promise<HTMLImageElement> {
  const probe = new window.Image()
  probe.crossOrigin = "anonymous"
  probe.src = src
  return probe.decode().then(() => {
    const scratch = document.createElement("canvas")
    scratch.width = 1
    scratch.height = 1
    const ctx = scratch.getContext("2d")
    if (!ctx) throw new Error("no 2d context")
    ctx.drawImage(probe, 0, 0, 1, 1)
    ctx.getImageData(0, 0, 1, 1)
    return probe
  })
}

export type DitherTreatment = "reveal" | "hover"

export function DitheredImage({
  treatment = "reveal",
  className,
  ...imageProps
}: ImageProps & { treatment?: DitherTreatment; className?: string }) {
  const hostRef = useRef<HTMLSpanElement>(null)
  const armed = useIdleArmed()
  const [element, setElement] = useState<HTMLImageElement | null>(null)
  const [resolved, setResolved] = useState(false)
  const holdsSlot = useRef(false)

  // Mount the shader only when: idle-armed, guards pass, the box is on
  // screen, the page's shader slot is free, and the pixels are GPU-readable.
  useEffect(() => {
    if (!armed || element) return
    if (resolved) return // a finished reveal never re-dithers
    if (prefersReducedMotion() || hasSaveData()) return
    if (shaderSlotTaken) return
    const host = hostRef.current
    const img = host?.querySelector("img")
    if (!host || !img) return

    let disposed = false
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return
      observer.disconnect()

      loadShaderImage(img.currentSrc || img.src)
        .then((probe) => {
          if (disposed || !acquireShaderSlot()) return
          holdsSlot.current = true
          setElement(probe)
        })
        .catch(() => {
          /* no CORS, no decode, no shader — the plain photograph stands */
        })
    })
    observer.observe(host)
    return () => {
      disposed = true
      observer.disconnect()
    }
  }, [armed, element, resolved])

  // Release the page's shader slot when this instance leaves.
  useEffect(() => {
    return () => {
      if (holdsSlot.current) {
        shaderSlotTaken = false
        holdsSlot.current = false
      }
    }
  }, [])

  // reveal: let the dithered layer stand for a beat, then fade to the photo.
  useEffect(() => {
    if (!element || treatment !== "reveal") return
    const timer = window.setTimeout(() => setResolved(true), 1400)
    return () => window.clearTimeout(timer)
  }, [element, treatment])

  // …and once the fade is done, drop the shader and hand the slot back.
  useEffect(() => {
    if (!resolved || !element) return
    const timer = window.setTimeout(() => {
      setElement(null)
      if (holdsSlot.current) {
        shaderSlotTaken = false
        holdsSlot.current = false
      }
    }, 700)
    return () => window.clearTimeout(timer)
  }, [resolved, element])

  return (
    <span
      ref={hostRef}
      className={className ? `sf-dither ${className}` : "sf-dither"}
      data-treatment={treatment}
      data-resolved={resolved || undefined}
    >
      <Image {...imageProps} />
      {element ? (
        <ShaderBoundary>
          <ImageDithering
            className="sf-dither-shader"
            image={element}
            fit="cover"
            type="4x4"
            size={2}
            colorSteps={3}
            originalColors
          />
        </ShaderBoundary>
      ) : null}
    </span>
  )
}
