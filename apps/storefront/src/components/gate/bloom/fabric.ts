/**
 * The fabric — a Verlet lattice of threads, and the one thing on the gate a
 * visitor can break.
 *
 * It is deliberately the quiet half of the picture: monochrome, thin, and
 * barely moving, so that every colour on screen belongs to a flower. Threads
 * breathe on a slow travelling swell, part around the cursor, and go slack
 * where they are cut — the sag is real, not drawn, because a cut node's
 * neighbours simply stop pulling on it.
 *
 * Two rules keep it honest against the rest of the engine:
 *
 *   1. **Drift is clamped.** A settled flower is burned into the layer canvas
 *      and cannot follow the cloth, so the cloth may only breathe a few px —
 *      past that the embroidery visibly stops belonging to the fabric. Nodes
 *      that have lost a thread get a bigger budget, so a cut still reads.
 *   2. **Alpha is precomputed.** Threads fade across the panel so its text
 *      stays readable, and the fade is baked per thread at build time into a
 *      handful of buckets — one stroke per bucket per frame, never one per
 *      thread.
 *
 * Pure geometry and typed arrays: no DOM beyond the 2D context it draws into.
 */

import { seededRandom } from "./species"
import type { Box } from "./stipple"

/** Widened from the config's literals so a test or a tuning can pass its own. */
export interface FabricTuning {
  readonly jitterPx: number
  readonly damping: number
  readonly stiffness: number
  readonly iterations: number
  readonly windAmp: number
  readonly windSpeed: number
  readonly gravity: number
  readonly maxDriftPx: number
  readonly pointerRadius: number
  readonly pointerPush: number
  readonly cutRadius: number
  readonly healAfterMs: number
  readonly fadePadPx: number
  readonly fadeFeatherPx: number
  readonly alphaSteps: number
}

export interface Fabric {
  readonly cols: number
  readonly rows: number
  readonly nodeCount: number
  readonly edgeCount: number
  /** Live node positions, gate-relative px. */
  readonly x: Float32Array
  readonly y: Float32Array
  step(dtMs: number, timeMs: number, pointerX: number, pointerY: number, pointerOn: boolean): void
  /** Kills every thread passing within `cutRadius` of the point. */
  cutAt(px: number, py: number, nowMs: number): number
  /** Mends threads cut longer ago than `healAfterMs`; `force` mends the oldest regardless. */
  heal(nowMs: number, force: boolean): number
  openCuts(): number
  /** The lattice node nearest a point — how a plot becomes a destination. */
  nearestNode(px: number, py: number): number
  /** The thread under the pointer, or -1: what a click would cut. */
  edgeUnder(px: number, py: number): number
  /** The thread joining two nodes, or -1 if they were never joined or it is cut. */
  edgeBetween(a: number, b: number): number
  /** Breadth-first over intact threads. Node indices from `from` to `to`, or null. */
  route(from: number, to: number): Int32Array | null
  draw(ctx: CanvasRenderingContext2D, thread: string, lit: string, litEdge: number): void
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge1 <= edge0) return value < edge0 ? 0 : 1
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** Distance from a point to a segment — the whole of the cut hit-test. */
function pointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  if (len2 <= 1e-9) return Math.hypot(px - ax, py - ay)
  let t = ((px - ax) * dx + (py - ay) * dy) / len2
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
}

export function buildFabric(
  width: number,
  height: number,
  pitch: number,
  tuning: FabricTuning,
  keepOut: readonly Box[] = [],
): Fabric | null {
  if (width < 2 || height < 2 || pitch < 4) return null

  const cols = Math.max(3, Math.round(width / pitch) + 1)
  const rows = Math.max(3, Math.round(height / pitch) + 1)
  const nodeCount = cols * rows
  const stepX = width / (cols - 1)
  const stepY = height / (rows - 1)

  const x = new Float32Array(nodeCount)
  const y = new Float32Array(nodeCount)
  const prevX = new Float32Array(nodeCount)
  const prevY = new Float32Array(nodeCount)
  const restX = new Float32Array(nodeCount)
  const restY = new Float32Array(nodeCount)
  const pinned = new Uint8Array(nodeCount)
  const loose = new Uint8Array(nodeCount)

  // Off the perfect grid, by a seeded hair. A lattice laid out exactly reads
  // as graph paper; this reads as something woven.
  const jitter = seededRandom(0x7ea1)
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const k = j * cols + i
      const edge = i === 0 || j === 0 || i === cols - 1 || j === rows - 1
      const wobble = edge ? 0 : tuning.jitterPx
      const nx = i * stepX + (jitter() - 0.5) * 2 * wobble
      const ny = j * stepY + (jitter() - 0.5) * 2 * wobble
      x[k] = nx
      y[k] = ny
      prevX[k] = nx
      prevY[k] = ny
      restX[k] = nx
      restY[k] = ny
      // The sheet is stretched on its frame: the border never moves.
      if (edge) pinned[k] = 1
    }
  }

  const edgeCount = (cols - 1) * rows + cols * (rows - 1)
  const ea = new Int32Array(edgeCount)
  const eb = new Int32Array(edgeCount)
  const rest = new Float32Array(edgeCount)
  const alive = new Uint8Array(edgeCount).fill(1)
  const cutMs = new Float32Array(edgeCount)
  const alpha = new Float32Array(edgeCount)

  // Rest lengths come from where the nodes actually ended up, not from the
  // ideal pitch — otherwise the solver would pull the jitter straight again.
  const span = (a: number, b: number) =>
    Math.hypot((x[b] as number) - (x[a] as number), (y[b] as number) - (y[a] as number))
  let e = 0
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const k = j * cols + i
      if (i < cols - 1) {
        ea[e] = k
        eb[e] = k + 1
        rest[e] = span(k, k + 1)
        e += 1
      }
      if (j < rows - 1) {
        ea[e] = k
        eb[e] = k + cols
        rest[e] = span(k, k + cols)
        e += 1
      }
    }
  }

  // ── how visible each thread is: faded to nothing across the panel ──────
  const steps = Math.max(1, tuning.alphaSteps)
  const buckets: number[][] = []
  for (let b = 0; b < steps; b += 1) buckets.push([])
  for (let k = 0; k < edgeCount; k += 1) {
    const mx = ((x[ea[k] as number] as number) + (x[eb[k] as number] as number)) / 2
    const my = ((y[ea[k] as number] as number) + (y[eb[k] as number] as number)) / 2
    let mask = 1
    for (const box of keepOut) {
      const ox = Math.abs(mx - (box.x + box.width / 2)) - box.width / 2 - tuning.fadePadPx
      const oy = Math.abs(my - (box.y + box.height / 2)) - box.height / 2 - tuning.fadePadPx
      const out = smoothstep(0, tuning.fadeFeatherPx, Math.hypot(Math.max(0, ox), Math.max(0, oy)))
      if (out < mask) mask = out
    }
    alpha[k] = mask
    // Below this a thread is invisible anyway — it stays walkable (the panel
    // covers the needle there) but never costs a stroke.
    if (mask > 0.04) {
      const bucket = Math.min(steps - 1, Math.floor(mask * steps))
      ;(buckets[bucket] as number[]).push(k)
    }
  }
  const bucketLists = buckets.map((list) => Int32Array.from(list))

  // ── adjacency, CSR — the graph the needle walks ───────────────────────
  const adjStart = new Int32Array(nodeCount + 1)
  for (let k = 0; k < edgeCount; k += 1) {
    const a1 = (ea[k] as number) + 1
    const b1 = (eb[k] as number) + 1
    adjStart[a1] = (adjStart[a1] as number) + 1
    adjStart[b1] = (adjStart[b1] as number) + 1
  }
  for (let n = 0; n < nodeCount; n += 1) {
    adjStart[n + 1] = (adjStart[n + 1] as number) + (adjStart[n] as number)
  }
  const adjEdge = new Int32Array(edgeCount * 2)
  const adjNode = new Int32Array(edgeCount * 2)
  const cursor = Int32Array.from(adjStart.subarray(0, nodeCount))
  for (let k = 0; k < edgeCount; k += 1) {
    const a = ea[k] as number
    const b = eb[k] as number
    const ai = cursor[a] as number
    adjEdge[ai] = k
    adjNode[ai] = b
    cursor[a] = ai + 1
    const bi = cursor[b] as number
    adjEdge[bi] = k
    adjNode[bi] = a
    cursor[b] = bi + 1
  }

  // BFS scratch, allocated once.
  const seen = new Int32Array(nodeCount).fill(-1)
  const prev = new Int32Array(nodeCount)
  const queue = new Int32Array(nodeCount)
  let visitStamp = 0

  const cuts: number[] = []

  const markLoose = (node: number) => {
    let dead = 0
    for (let i = adjStart[node] as number; i < (adjStart[node + 1] as number); i += 1) {
      if (alive[adjEdge[i] as number] === 0) dead += 1
    }
    loose[node] = dead > 0 ? 1 : 0
  }

  return {
    cols,
    rows,
    nodeCount,
    edgeCount,
    x,
    y,

    step(dtMs, timeMs, pointerX, pointerY, pointerOn) {
      // Normalised against a 60fps step and clamped, so a tab returning from
      // the background cannot explode the integration.
      const k = Math.min(2, Math.max(0.4, dtMs / 16.6667))
      const swell = timeMs * tuning.windSpeed
      const pr2 = tuning.pointerRadius * tuning.pointerRadius

      for (let n = 0; n < nodeCount; n += 1) {
        if (pinned[n] === 1) continue
        const cx = x[n] as number
        const cy = y[n] as number
        const vx = (cx - (prevX[n] as number)) * tuning.damping
        const vy = (cy - (prevY[n] as number)) * tuning.damping
        prevX[n] = cx
        prevY[n] = cy
        const windX = Math.sin(swell + (restY[n] as number) * 0.02) * tuning.windAmp
        const windY =
          Math.cos(swell * 0.8 + (restX[n] as number) * 0.015) * tuning.windAmp * 0.5 +
          tuning.gravity
        let nx = cx + vx + windX * k
        let ny = cy + vy + windY * k

        if (pointerOn) {
          const dx = nx - pointerX
          const dy = ny - pointerY
          const d2 = dx * dx + dy * dy
          if (d2 < pr2 && d2 > 1e-6) {
            const d = Math.sqrt(d2)
            const push = (1 - d / tuning.pointerRadius) * tuning.pointerPush * k
            nx += (dx / d) * push
            ny += (dy / d) * push
          }
        }
        x[n] = nx
        y[n] = ny
      }

      for (let it = 0; it < tuning.iterations; it += 1) {
        for (let m = 0; m < edgeCount; m += 1) {
          if (alive[m] === 0) continue
          const a = ea[m] as number
          const b = eb[m] as number
          const dx = (x[b] as number) - (x[a] as number)
          const dy = (y[b] as number) - (y[a] as number)
          const d = Math.hypot(dx, dy) || 1e-6
          const diff = ((d - (rest[m] as number)) / d) * 0.5 * tuning.stiffness
          const ox = dx * diff
          const oy = dy * diff
          if (pinned[a] === 0) {
            x[a] = (x[a] as number) + ox
            y[a] = (y[a] as number) + oy
          }
          if (pinned[b] === 0) {
            x[b] = (x[b] as number) - ox
            y[b] = (y[b] as number) - oy
          }
        }
      }

      // The drift clamp — see the note at the top of the file.
      for (let n = 0; n < nodeCount; n += 1) {
        if (pinned[n] === 1) continue
        const budget = tuning.maxDriftPx * (loose[n] === 1 ? 5 : 1)
        const dx = (x[n] as number) - (restX[n] as number)
        const dy = (y[n] as number) - (restY[n] as number)
        const d = Math.hypot(dx, dy)
        if (d > budget) {
          const s = budget / d
          x[n] = (restX[n] as number) + dx * s
          y[n] = (restY[n] as number) + dy * s
        }
      }
    },

    cutAt(px, py, nowMs) {
      let killed = 0
      for (let m = 0; m < edgeCount; m += 1) {
        if (alive[m] === 0) continue
        const a = ea[m] as number
        const b = eb[m] as number
        const d = pointToSegment(
          px,
          py,
          x[a] as number,
          y[a] as number,
          x[b] as number,
          y[b] as number,
        )
        if (d > tuning.cutRadius) continue
        alive[m] = 0
        cutMs[m] = nowMs
        cuts.push(m)
        markLoose(a)
        markLoose(b)
        killed += 1
      }
      return killed
    },

    heal(nowMs, force) {
      if (cuts.length === 0) return 0
      let mended = 0
      // Oldest first: cuts is append-only, so the front is the oldest cut.
      while (cuts.length > 0) {
        const m = cuts[0] as number
        const due = (cutMs[m] as number) + tuning.healAfterMs
        if (!force && nowMs < due) break
        cuts.shift()
        alive[m] = 1
        markLoose(ea[m] as number)
        markLoose(eb[m] as number)
        mended += 1
        // A forced mend opens exactly one way through, no more.
        if (force) break
      }
      return mended
    },

    openCuts() {
      return cuts.length
    },

    nearestNode(px, py) {
      const i = Math.min(cols - 1, Math.max(0, Math.round(px / stepX)))
      const j = Math.min(rows - 1, Math.max(0, Math.round(py / stepY)))
      return j * cols + i
    },

    edgeUnder(px, py) {
      let best = -1
      let bestDist = tuning.cutRadius
      for (let m = 0; m < edgeCount; m += 1) {
        if (alive[m] === 0 || (alpha[m] as number) <= 0.04) continue
        const a = ea[m] as number
        const b = eb[m] as number
        const d = pointToSegment(
          px,
          py,
          x[a] as number,
          y[a] as number,
          x[b] as number,
          y[b] as number,
        )
        if (d < bestDist) {
          bestDist = d
          best = m
        }
      }
      return best
    },

    edgeBetween(a, b) {
      for (let i = adjStart[a] as number; i < (adjStart[a + 1] as number); i += 1) {
        if ((adjNode[i] as number) === b) {
          const m = adjEdge[i] as number
          return alive[m] === 1 ? m : -1
        }
      }
      return -1
    },

    route(from, to) {
      if (from === to) return Int32Array.from([from])
      visitStamp += 1
      const stamp = visitStamp
      let head = 0
      let tail = 0
      queue[tail] = from
      tail += 1
      seen[from] = stamp
      prev[from] = -1
      while (head < tail) {
        const node = queue[head] as number
        head += 1
        for (let i = adjStart[node] as number; i < (adjStart[node + 1] as number); i += 1) {
          if (alive[adjEdge[i] as number] === 0) continue
          const next = adjNode[i] as number
          if ((seen[next] as number) === stamp) continue
          seen[next] = stamp
          prev[next] = node
          if (next === to) {
            let length = 0
            for (let at = to; at !== -1; at = prev[at] as number) length += 1
            const path = new Int32Array(length)
            let at = to
            for (let i2 = length - 1; i2 >= 0; i2 -= 1) {
              path[i2] = at
              at = prev[at] as number
            }
            return path
          }
          queue[tail] = next
          tail += 1
        }
      }
      return null
    },

    draw(ctx, thread, lit, litEdge) {
      ctx.save()
      ctx.lineWidth = 1
      ctx.lineCap = "round"
      ctx.strokeStyle = thread
      for (let b = 0; b < steps; b += 1) {
        const list = bucketLists[b] as Int32Array
        if (list.length === 0) continue
        ctx.globalAlpha = (b + 1) / steps
        ctx.beginPath()
        let drew = false
        for (let i = 0; i < list.length; i += 1) {
          const m = list[i] as number
          if (alive[m] === 0 || m === litEdge) continue
          const a = ea[m] as number
          const c = eb[m] as number
          ctx.moveTo(x[a] as number, y[a] as number)
          ctx.lineTo(x[c] as number, y[c] as number)
          drew = true
        }
        if (drew) ctx.stroke()
      }
      if (litEdge >= 0 && alive[litEdge] === 1) {
        const a = ea[litEdge] as number
        const c = eb[litEdge] as number
        ctx.globalAlpha = 1
        ctx.strokeStyle = lit
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(x[a] as number, y[a] as number)
        ctx.lineTo(x[c] as number, y[c] as number)
        ctx.stroke()
      }
      ctx.restore()
    },
  }
}
