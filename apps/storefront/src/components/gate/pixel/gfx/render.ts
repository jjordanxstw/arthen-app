/**
 * The renderer: triangles in metres go in, palette pixels come out.
 *
 * This is a software rasteriser, on purpose. The look the scene is after is a
 * late-nineties console render — real geometry, real perspective, flat-shaded
 * facets, and then the whole frame squeezed down onto a coarse grid of a few
 * dozen colours. Doing the shading here rather than in colour space is what
 * makes that work: a face is not "brown", it is a *ramp* of browns, and the
 * light picks a step along it. Between two steps the choice is made by an
 * ordered dither, so a curved surface breaks into the banded, stippled
 * gradients pixel art actually uses instead of a smooth blur that the palette
 * would then have to throw away.
 *
 * Everything else follows from that: a z-buffer so nearer things win, a
 * near-plane clip because the table runs under the lens, perspective-correct
 * texture coordinates so the chequerboard floor recedes properly, and a
 * stipple mask so smoke and glass can be see-through without any blending.
 */

import { hexToRgb255, type Rgb255, SWATCHES, type Swatch } from "../palette"
import type { Mesh, Vec3 } from "./mesh"

export interface Material {
  /** Palette tones, darkest first. The light picks a step along this. */
  readonly ramp: readonly Swatch[]
  /**
   * Where an unlit face sits on the ramp, 0..1. Raising it flattens the
   * object — useful for anything that is meant to read as its own colour
   * rather than as a lit surface.
   */
  readonly ambient?: number
  /**
   * How much of the ramp the light is worth, 0..1. Together with `ambient`
   * this places a material anywhere on its own ramp: a floor tile that must
   * stay dark even in full light has a small spread, a table top that should
   * reach its brightest tone has a large one.
   */
  readonly spread?: number
  /** Ignore the light and sit at the top of the ramp: screens, lamps, embers. */
  readonly emissive?: boolean
  /** Draw both faces. Anything you can see the inside of needs this. */
  readonly doubleSided?: boolean
  /**
   * Fraction of pixels actually written, 0..1, chosen by the ordered dither.
   * This is how smoke and glass are transparent without blending.
   */
  readonly stipple?: number
  /**
   * Per-pixel adjustment in ramp steps, from the face's own coordinates.
   * The chequered floor and the bottle labels are this.
   */
  readonly texture?: (u: number, v: number) => number
  /**
   * Per-pixel ramp step outright, ignoring the light. What is on the arcade
   * screen is this, and nothing else should need it.
   */
  readonly paint?: (u: number, v: number) => number
  /**
   * Pixels this material declines to paint at all — leaves cut out of a quad,
   * a lamp's flex, the ragged edge of a poster. Cheaper and sharper than
   * modelling the shape, and it leaves whatever is behind it showing.
   */
  readonly cutout?: (u: number, v: number) => boolean
}

export interface Light {
  /** Direction the light travels *from*, normalised. */
  readonly direction: Vec3
  /**
   * Where the lamp hangs. Faces fall off with the square of their distance
   * from it, which is the whole reason a table under a lamp is bright and the
   * room behind it is not. Omit it for a light with no position at all.
   */
  readonly at?: Vec3
  /** Distance at which the lamp is worth half of what it is underneath. */
  readonly radius?: number
  /** This light's share of the total, against the others. One by default. */
  readonly weight?: number
}

export interface Camera {
  readonly eye: Vec3
  readonly target: Vec3
  /** Vertical field of view, degrees. */
  readonly fov: number
  /** Lens shift in NDC: where the look-at direction lands in the frame. */
  readonly shiftX: number
  readonly shiftY: number
}

export interface Target {
  readonly width: number
  readonly height: number
  /** RGBA, row major — the same shape as an ImageData buffer. */
  readonly color: Uint8ClampedArray
  /** 1 / depth. Bigger is nearer; 0 is the far plane. */
  readonly depth: Float32Array
}

export function createTarget(width: number, height: number): Target {
  return {
    width,
    height,
    color: new Uint8ClampedArray(width * height * 4),
    depth: new Float32Array(width * height),
  }
}

/** 4×4 ordered dither thresholds, 0..15. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const
const NEAR = 0.05

// The palette as bytes, resolved once — the inner loop must not touch strings,
// and a material's whole ramp is resolved once and kept, because resolving it
// per triangle was allocating a couple of thousand arrays a frame.
const RGB_CACHE = new Map<Swatch, Rgb255>()
function toneOf(swatch: Swatch): Rgb255 {
  const found = RGB_CACHE.get(swatch)
  if (found) return found
  const made = hexToRgb255(SWATCHES[swatch])
  RGB_CACHE.set(swatch, made)
  return made
}

const RAMP_CACHE = new WeakMap<Material, readonly Rgb255[]>()
function tonesOf(material: Material): readonly Rgb255[] {
  const found = RAMP_CACHE.get(material)
  if (found) return found
  const made = material.ramp.map(toneOf)
  RAMP_CACHE.set(material, made)
  return made
}

interface Projected {
  /** Screen pixels. */
  x: number
  y: number
  /** 1 / depth. */
  w: number
  /** Texture coordinates already divided by depth. */
  u: number
  v: number
}

/** A vertex in view space, before projection: right, up, forward, and its uv. */
interface ViewVertex {
  x: number
  y: number
  z: number
  u: number
  v: number
}

export function clearTarget(target: Target, ground: Rgb255): void {
  const { color, depth } = target
  for (let i = 0; i < depth.length; i++) {
    depth[i] = 0
    const c = i * 4
    color[c] = ground[0]
    color[c + 1] = ground[1]
    color[c + 2] = ground[2]
    color[c + 3] = 255
  }
}

export interface Frame {
  /** Right, up and forward in world space, plus the focal length in pixels. */
  readonly right: Vec3
  readonly up: Vec3
  readonly forward: Vec3
  readonly focal: number
  readonly originX: number
  readonly originY: number
  readonly eye: Vec3
}

const DEG = Math.PI / 180

function normalise([x, y, z]: Vec3): Vec3 {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

export function resolveFrame(camera: Camera, width: number, height: number): Frame {
  const forward = normalise([
    camera.target[0] - camera.eye[0],
    camera.target[1] - camera.eye[1],
    camera.target[2] - camera.eye[2],
  ])
  // Straight up or straight down leaves no horizon to level against, so fall
  // back to another reference axis rather than collapsing the whole basis.
  const reference: Vec3 = Math.abs(forward[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0]
  const right = normalise(cross(forward, reference))
  const up = cross(right, forward)
  return {
    right,
    up,
    forward,
    focal: height / 2 / Math.tan((camera.fov / 2) * DEG),
    originX: (width / 2) * (1 + camera.shiftX),
    originY: (height / 2) * (1 - camera.shiftY),
    eye: camera.eye,
  }
}

/** Where a world point lands on screen, and how far away it is. */
export function project(frame: Frame, p: Vec3): { x: number; y: number; depth: number } {
  const dx = p[0] - frame.eye[0]
  const dy = p[1] - frame.eye[1]
  const dz = p[2] - frame.eye[2]
  const vz = dx * frame.forward[0] + dy * frame.forward[1] + dz * frame.forward[2]
  const vx = dx * frame.right[0] + dy * frame.right[1] + dz * frame.right[2]
  const vy = dx * frame.up[0] + dy * frame.up[1] + dz * frame.up[2]
  const depth = Math.max(NEAR, vz)
  return {
    x: frame.originX + (vx / depth) * frame.focal,
    y: frame.originY - (vy / depth) * frame.focal,
    depth: vz,
  }
}

export interface DrawOptions {
  /** Every light in the room; their contributions are summed. */
  readonly lights: readonly Light[]
  /**
   * How much of its ramp a material moves through under full light, when it
   * does not say for itself. One by default.
   */
  readonly spread?: number
  /** Everything past this fades toward the ground colour. 0 turns fog off. */
  readonly fogFrom?: number
  readonly fogTo?: number
  readonly fogSteps?: number
}

export function draw(
  target: Target,
  meshes: readonly Mesh[],
  frame: Frame,
  options: DrawOptions,
): void {
  const view: ViewVertex[] = []
  for (const mesh of meshes) {
    // World → view once per point, not once per triangle corner.
    view.length = 0
    for (const p of mesh.points) {
      const dx = p[0] - frame.eye[0]
      const dy = p[1] - frame.eye[1]
      const dz = p[2] - frame.eye[2]
      view.push({
        x: dx * frame.right[0] + dy * frame.right[1] + dz * frame.right[2],
        y: dx * frame.up[0] + dy * frame.up[1] + dz * frame.up[2],
        z: dx * frame.forward[0] + dy * frame.forward[1] + dz * frame.forward[2],
        u: 0,
        v: 0,
      })
    }

    for (const tri of mesh.tris) {
      const pa = mesh.points[tri.a]
      const pb = mesh.points[tri.b]
      const pc = mesh.points[tri.c]
      const va = view[tri.a]
      const vb = view[tri.b]
      const vc = view[tri.c]
      if (!pa || !pb || !pc || !va || !vb || !vc) continue
      if (va.z < NEAR && vb.z < NEAR && vc.z < NEAR) continue

      // Flat shading, from the face's own normal in world space.
      const ux = pb[0] - pa[0]
      const uy = pb[1] - pa[1]
      const uz = pb[2] - pa[2]
      const wx = pc[0] - pa[0]
      const wy = pc[1] - pa[1]
      const wz = pc[2] - pa[2]
      let nx = uy * wz - uz * wy
      let ny = uz * wx - ux * wz
      let nz = ux * wy - uy * wx
      const nl = Math.hypot(nx, ny, nz) || 1
      nx /= nl
      ny /= nl
      nz /= nl
      const facing =
        nx * (frame.eye[0] - pa[0]) + ny * (frame.eye[1] - pa[1]) + nz * (frame.eye[2] - pa[2])
      if (facing < 0) {
        if (!tri.material.doubleSided) continue
        nx = -nx
        ny = -ny
        nz = -nz
      }
      // Every light in the room, summed. Flat shading, so this is once per
      // triangle: the centroid is close enough for a falloff over metres.
      const mx = (pa[0] + pb[0] + pc[0]) / 3
      const my = (pa[1] + pb[1] + pc[1]) / 3
      const mz = (pa[2] + pb[2] + pc[2]) / 3
      let lambert = 0
      for (const light of options.lights) {
        let share = Math.max(
          0,
          nx * light.direction[0] + ny * light.direction[1] + nz * light.direction[2],
        )
        const lampAt = light.at
        if (lampAt) {
          const radius = light.radius ?? 1.5
          const cx = mx - lampAt[0]
          const cy = my - lampAt[1]
          const cz = mz - lampAt[2]
          const r2 = radius * radius
          share *= r2 / (r2 + cx * cx + cy * cy + cz * cz)
        }
        lambert += share * (light.weight ?? 1)
      }

      // The view vertices are shared between triangles, so their texture
      // coordinates are written just before they are used and never kept.
      const uv = tri.uv
      va.u = uv?.[0][0] ?? 0
      va.v = uv?.[0][1] ?? 0
      vb.u = uv?.[1][0] ?? 0
      vb.v = uv?.[1][1] ?? 0
      vc.u = uv?.[2][0] ?? 0
      vc.v = uv?.[2][1] ?? 0
      if (va.z >= NEAR && vb.z >= NEAR && vc.z >= NEAR) {
        rasterise(target, frame, va, vb, vc, tri.material, lambert, options)
        continue
      }
      for (const poly of clipNear([va, vb, vc])) {
        const [ca, cb, cc] = poly
        if (ca && cb && cc) rasterise(target, frame, ca, cb, cc, tri.material, lambert, options)
      }
    }
  }
}

/** Sutherland–Hodgman against z = NEAR, then fan the result into triangles. */
function clipNear(corners: readonly ViewVertex[]): ViewVertex[][] {
  let inside = 0
  for (const c of corners) if (c.z >= NEAR) inside += 1
  if (inside === 0) return []

  const out: ViewVertex[] = []
  for (let i = 0; i < corners.length; i++) {
    const current = corners[i]
    const next = corners[(i + 1) % corners.length]
    if (!current || !next) continue
    const currentIn = current.z >= NEAR
    const nextIn = next.z >= NEAR
    if (currentIn) out.push(current)
    if (currentIn !== nextIn) {
      const t = (NEAR - current.z) / (next.z - current.z)
      out.push({
        x: current.x + (next.x - current.x) * t,
        y: current.y + (next.y - current.y) * t,
        z: NEAR,
        u: current.u + (next.u - current.u) * t,
        v: current.v + (next.v - current.v) * t,
      })
    }
  }
  const fans: ViewVertex[][] = []
  const first = out[0]
  if (!first) return fans
  for (let i = 1; i + 1 < out.length; i++) {
    const b = out[i]
    const c = out[i + 1]
    if (b && c) fans.push([first, b, c])
  }
  return fans
}

function rasterise(
  target: Target,
  frame: Frame,
  va: ViewVertex,
  vb: ViewVertex,
  vc: ViewVertex,
  material: Material,
  lambert: number,
  options: DrawOptions,
): void {
  const toScreen = (v: ViewVertex): Projected => {
    const w = 1 / v.z
    return {
      x: frame.originX + v.x * w * frame.focal,
      y: frame.originY - v.y * w * frame.focal,
      w,
      u: v.u * w,
      v: v.v * w,
    }
  }
  const a = toScreen(va)
  const b = toScreen(vb)
  const c = toScreen(vc)

  const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  if (area === 0) return
  const invArea = 1 / area

  const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)))
  const maxX = Math.min(target.width - 1, Math.ceil(Math.max(a.x, b.x, c.x)))
  const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)))
  const maxY = Math.min(target.height - 1, Math.ceil(Math.max(a.y, b.y, c.y)))
  if (minX > maxX || minY > maxY) return

  const ramp = material.ramp
  const top = ramp.length - 1
  const ambient = material.ambient ?? 0.22
  const spread = material.spread ?? options.spread ?? 1
  // Where this face sits on its ramp before the dither: ambient plus what the
  // light is worth, or the very top if the material makes its own light.
  const base = material.emissive ? top : (ambient + lambert * spread) * top
  const tones = tonesOf(material)
  const texture = material.texture
  const paint = material.paint
  const cutout = material.cutout
  const stipple = material.stipple
  const fogFrom = options.fogFrom ?? 0
  const fogSpan = (options.fogTo ?? 0) - fogFrom
  const fogSteps = options.fogSteps ?? 0
  const { color, depth, width } = target

  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5
      const w0 = ((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)) * invArea
      const w1 = ((px - a.x) * (c.y - a.y) - (py - a.y) * (c.x - a.x)) * invArea
      const w2 = 1 - w0 - w1
      if (w0 < 0 || w1 < 0 || w2 < 0) continue

      // Barycentric weights are for (c, b, a) in that order given the areas above.
      const invW = w2 * a.w + w1 * b.w + w0 * c.w
      const index = y * width + x
      if (invW <= (depth[index] ?? 0)) continue

      const dither = BAYER[(y & 3) * 4 + (x & 3)] ?? 0
      if (stipple !== undefined && dither >= stipple * 16) continue

      let u = 0
      let v = 0
      if (texture || paint || cutout) {
        const iw = 1 / invW
        u = (w2 * a.u + w1 * b.u + w0 * c.u) * iw
        v = (w2 * a.v + w1 * b.v + w0 * c.v) * iw
        // A material may decline the pixel outright: leaves, a flex, a torn edge.
        if (cutout?.(u, v)) continue
      }

      let step = base
      if (paint) step = paint(u, v)
      else if (texture) step += texture(u, v)
      // Fog is the air between the lens and a lit surface; what makes its own
      // light — the moon, the stars, the sky itself — is not dimmed by it.
      if (fogSteps > 0 && fogSpan > 0 && !material.emissive) {
        const distance = 1 / invW
        const fog = Math.min(1, Math.max(0, (distance - fogFrom) / fogSpan))
        step -= fog * fogSteps
      }
      // The dither is what turns a continuous light level into pixel art: a
      // face lit half-way between two tones comes out as a stipple of both.
      const level = Math.floor(step + (dither + 0.5) / 16)
      // biome-ignore lint/complexity/useMathMinMax: per-pixel inner loop; a branchy clamp, kept as benchmarked
      const tone = tones[level < 0 ? 0 : level > top ? top : level]
      if (!tone) continue

      depth[index] = invW
      const c4 = index * 4
      color[c4] = tone[0]
      color[c4 + 1] = tone[1]
      color[c4 + 2] = tone[2]
      color[c4 + 3] = 255
    }
  }
}
