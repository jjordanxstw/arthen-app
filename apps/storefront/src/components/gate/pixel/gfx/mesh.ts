/**
 * Geometry: the few primitives a room is built out of, and the transforms that
 * put them where they go.
 *
 * A mesh is a list of points in metres and a list of triangles into it, each
 * triangle carrying the material it is painted with and, where it matters, a
 * texture coordinate per corner. Everything in the scene is a box, a prism, a
 * cylinder or a quad — which is the whole vocabulary of the era this is
 * imitating, and the reason it reads as a rendered object rather than a
 * drawing when the camera moves.
 *
 * Segment counts are deliberately low. A bottle is a ten-sided cylinder: at
 * this pixel size a smoother one costs more and looks the same, and the facets
 * catching the light differently are half of what makes the picture read as
 * three-dimensional.
 */

import type { Material } from "./render"

export type Vec3 = readonly [number, number, number]
export type Vec2 = readonly [number, number]

export interface Tri {
  readonly a: number
  readonly b: number
  readonly c: number
  readonly material: Material
  /** Texture coordinates per corner; only materials with a texture need them. */
  readonly uv?: readonly [Vec2, Vec2, Vec2]
}

export interface Mesh {
  readonly points: readonly Vec3[]
  readonly tris: readonly Tri[]
}

export const EMPTY: Mesh = { points: [], tris: [] }

export function merge(...parts: readonly Mesh[]): Mesh {
  const points: Vec3[] = []
  const tris: Tri[] = []
  for (const part of parts) {
    const base = points.length
    points.push(...part.points)
    for (const tri of part.tris) {
      tris.push({ ...tri, a: tri.a + base, b: tri.b + base, c: tri.c + base })
    }
  }
  return { points, tris }
}

export function mapPoints(mesh: Mesh, fn: (p: Vec3) => Vec3): Mesh {
  return { points: mesh.points.map(fn), tris: mesh.tris }
}

export const translate = (mesh: Mesh, [dx, dy, dz]: Vec3): Mesh =>
  mapPoints(mesh, ([x, y, z]) => [x + dx, y + dy, z + dz])

export const scale = (mesh: Mesh, [sx, sy, sz]: Vec3): Mesh =>
  mapPoints(mesh, ([x, y, z]) => [x * sx, y * sy, z * sz])

export function rotateY(mesh: Mesh, angle: number): Mesh {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return mapPoints(mesh, ([x, y, z]) => [x * c + z * s, y, -x * s + z * c])
}

export function rotateX(mesh: Mesh, angle: number): Mesh {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return mapPoints(mesh, ([x, y, z]) => [x, y * c - z * s, y * s + z * c])
}

export function rotateZ(mesh: Mesh, angle: number): Mesh {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return mapPoints(mesh, ([x, y, z]) => [x * c - y * s, x * s + y * c, z])
}

// ── primitives ──────────────────────────────────────────────────────────

const UV_QUAD: readonly [Vec2, Vec2, Vec2, Vec2] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]

/**
 * A quad from four points, wound so its face points the way the winding says.
 * `uv` defaults to the unit square, which is what a textured floor or screen
 * wants.
 */
export function quad(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  material: Material,
  uv: readonly [Vec2, Vec2, Vec2, Vec2] = UV_QUAD,
): Mesh {
  return {
    points: [p0, p1, p2, p3],
    tris: [
      { a: 0, b: 1, c: 2, material, uv: [uv[0], uv[1], uv[2]] },
      { a: 0, b: 2, c: 3, material, uv: [uv[0], uv[2], uv[3]] },
    ],
  }
}

/**
 * A horizontal rectangle cut into a grid of quads, facing up.
 *
 * Shading here is flat, one value per triangle, so a table top drawn as a
 * single quad is lit evenly all over however close the lamp hangs. Cutting it
 * up is what lets the light pool: each patch is far enough from its
 * neighbours to take a different step off the ramp, and the dither smooths the
 * join. Texture coordinates run in metres, so a floor tile is the same size
 * whatever the plane is cut into.
 */
export function plane(
  min: readonly [number, number],
  max: readonly [number, number],
  y: number,
  cells: readonly [number, number],
  material: Material,
): Mesh {
  const [x0, z0] = min
  const [x1, z1] = max
  const [nx, nz] = cells
  const points: Vec3[] = []
  const tris: Tri[] = []
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      points.push([x0 + ((x1 - x0) * i) / nx, y, z0 + ((z1 - z0) * j) / nz])
    }
  }
  const uvAt = (i: number, j: number): Vec2 => [
    x0 + ((x1 - x0) * i) / nx,
    z0 + ((z1 - z0) * j) / nz,
  ]
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i
      const b = a + 1
      const c = a + nx + 1
      const d = c + 1
      tris.push({
        a: c,
        b: d,
        c: b,
        material,
        uv: [uvAt(i, j + 1), uvAt(i + 1, j + 1), uvAt(i + 1, j)],
      })
      tris.push({ a: c, b, c: a, material, uv: [uvAt(i, j + 1), uvAt(i + 1, j), uvAt(i, j)] })
    }
  }
  return { points, tris }
}

/**
 * Any quad, cut into a grid of smaller ones.
 *
 * Same reason as `plane`: shading is flat, one value per triangle, so a wall
 * drawn as a single quad takes one step off its ramp however close the lamp
 * hangs. Cutting it up is what lets the light pool on it. Texture coordinates
 * run 0..1 across the whole quad, not per cell.
 */
export function gridQuad(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  cells: readonly [number, number],
  material: Material,
): Mesh {
  const [nu, nv] = cells
  const points: Vec3[] = []
  const tris: Tri[] = []
  const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
  for (let j = 0; j <= nv; j++) {
    const v = j / nv
    const left = lerp(p0, p3, v)
    const right = lerp(p1, p2, v)
    for (let i = 0; i <= nu; i++) points.push(lerp(left, right, i / nu))
  }
  const uvAt = (i: number, j: number): Vec2 => [i / nu, j / nv]
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i
      const b = a + 1
      const c = a + nu + 1
      const d = c + 1
      tris.push({ a, b, c: d, material, uv: [uvAt(i, j), uvAt(i + 1, j), uvAt(i + 1, j + 1)] })
      tris.push({ a, b: d, c, material, uv: [uvAt(i, j), uvAt(i + 1, j + 1), uvAt(i, j + 1)] })
    }
  }
  return { points, tris }
}

export interface BoxFaces {
  readonly top?: Material
  readonly bottom?: Material
  readonly north?: Material
  readonly south?: Material
  readonly east?: Material
  readonly west?: Material
}

/**
 * An axis-aligned box between two corners. Faces default to `material`; any of
 * them can be given its own, which is how a cigarette packet gets a red top
 * and white sides without becoming two objects.
 */
export function box(min: Vec3, max: Vec3, material: Material, faces: BoxFaces = {}): Mesh {
  const [x0, y0, z0] = min
  const [x1, y1, z1] = max
  const points: Vec3[] = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ]
  const face = (a: number, b: number, c: number, d: number, m: Material): Tri[] => [
    { a, b, c, material: m, uv: [UV_QUAD[0], UV_QUAD[1], UV_QUAD[2]] },
    { a, b: c, c: d, material: m, uv: [UV_QUAD[0], UV_QUAD[2], UV_QUAD[3]] },
  ]
  const tris: Tri[] = [
    ...face(4, 5, 6, 7, faces.south ?? material),
    ...face(1, 0, 3, 2, faces.north ?? material),
    ...face(5, 1, 2, 6, faces.east ?? material),
    ...face(0, 4, 7, 3, faces.west ?? material),
    ...face(3, 7, 6, 2, faces.top ?? material),
    ...face(4, 0, 1, 5, faces.bottom ?? material),
  ]
  return { points, tris }
}

export interface TubeStep {
  /** Height above the mesh's origin. */
  readonly y: number
  readonly radius: number
}

/**
 * A body of revolution as a low-sided tube: a radius per height, swept round
 * `sides` facets. Bottles, glasses, ashtrays and pool cues are all this.
 * `cap` closes the top; the bottom is closed when it sits on something.
 */
export function tube(
  profile: readonly TubeStep[],
  sides: number,
  material: Material,
  options: { readonly capTop?: Material | false; readonly capBottom?: Material | false } = {},
): Mesh {
  const points: Vec3[] = []
  const tris: Tri[] = []
  const first = profile[0]
  const last = profile[profile.length - 1]
  if (!first || !last || profile.length < 2) return EMPTY

  for (const step of profile) {
    for (let s = 0; s < sides; s++) {
      const angle = (s / sides) * Math.PI * 2
      points.push([Math.cos(angle) * step.radius, step.y, Math.sin(angle) * step.radius])
    }
  }
  for (let r = 0; r < profile.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides
      const a = r * sides + s
      const b = r * sides + s1
      const c = (r + 1) * sides + s1
      const d = (r + 1) * sides + s
      const u0 = s / sides
      const u1 = (s + 1) / sides
      const v0 = r / (profile.length - 1)
      const v1 = (r + 1) / (profile.length - 1)
      tris.push({
        a,
        b: d,
        c,
        material,
        uv: [
          [u0, v0],
          [u0, v1],
          [u1, v1],
        ],
      })
      tris.push({
        a,
        b: c,
        c: b,
        material,
        uv: [
          [u0, v0],
          [u1, v1],
          [u1, v0],
        ],
      })
    }
  }

  const capTop = options.capTop ?? material
  if (capTop !== false && last.radius > 0) {
    const centre = points.length
    points.push([0, last.y, 0])
    const ring = (profile.length - 1) * sides
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides
      tris.push({ a: centre, b: ring + s1, c: ring + s, material: capTop })
    }
  }
  const capBottom = options.capBottom ?? false
  if (capBottom !== false && first.radius > 0) {
    const centre = points.length
    points.push([0, first.y, 0])
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides
      tris.push({ a: centre, b: s, c: s1, material: capBottom })
    }
  }
  return { points, tris }
}

/** A cylinder: the common case of `tube`. */
export const cylinder = (
  radius: number,
  from: number,
  to: number,
  sides: number,
  material: Material,
  options?: { readonly capTop?: Material | false; readonly capBottom?: Material | false },
): Mesh =>
  tube(
    [
      { y: from, radius },
      { y: to, radius },
    ],
    sides,
    material,
    options,
  )

/** A sphere, low-banded — pool balls and nothing else. */
export function ball(radius: number, bands: number, sides: number, material: Material): Mesh {
  const profile: TubeStep[] = []
  for (let i = 0; i <= bands; i++) {
    const t = (i / bands) * Math.PI
    profile.push({ y: -Math.cos(t) * radius, radius: Math.sin(t) * radius })
  }
  return tube(profile, sides, material, { capTop: false, capBottom: false })
}

/** The bounding box of a mesh, for placing things on top of other things. */
export function bounds(mesh: Mesh): { readonly min: Vec3; readonly max: Vec3 } {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let minZ = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let maxZ = Number.NEGATIVE_INFINITY
  for (const [x, y, z] of mesh.points) {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    minZ = Math.min(minZ, z)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
    maxZ = Math.max(maxZ, z)
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] }
}
