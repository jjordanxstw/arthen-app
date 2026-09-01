/**
 * The needle — what plants the garden now.
 *
 * It walks the fabric thread by thread to each plot in turn and starts a
 * flower where it lands, then moves straight on: the bloom finishes behind it
 * instead of holding up the queue, so a garden of five is watched being made
 * without anyone waiting on the fifth.
 *
 * Cutting is what makes it a toy rather than a loop. The needle can only
 * travel intact threads, so a cut is a real obstacle: it re-routes if there
 * is another way round, gives up on a plot if there is not (that corner of
 * the garden simply never gets embroidered), and if it is walled in
 * completely it says so — the gate then lets the weave mend just enough to
 * free it, which is the safety valve that keeps a scissor-happy visitor from
 * ending up with a dead screen.
 *
 * Pure geometry over the fabric graph: it owns no canvas and no clock.
 */

import type { Fabric } from "./fabric"

export interface NeedleTuning {
  readonly speed: number
  readonly dwellMs: number
  readonly size: number
  readonly trailMax: number
  readonly trailFadeMs: number
  readonly stitchPx: number
}

export interface Needle {
  /** Where the needle is right now, gate-relative px. */
  readonly x: number
  readonly y: number
  /** Plots still to visit, as lattice node indices, in order. */
  setQueue(nodes: number[]): void
  waiting(): number
  update(dtMs: number, nowMs: number, fabric: Fabric): void
  /** A thread was cut: drop the plan and look for another way round. */
  replan(): void
  /** True when every remaining plot is walled off. */
  stranded(): boolean
  draw(ctx: CanvasRenderingContext2D, needleInk: string, threadInk: string, nowMs: number): void
}

const RETRY_BLOCKED_MS = 900

export function createNeedle(tuning: NeedleTuning, onArrive: (node: number) => void): Needle {
  let node = 0
  let path: Int32Array | null = null
  let leg = 0
  let along = 0
  let dwellUntil = 0
  let target = -1
  let queue: number[] = []
  let blocked: number[] = []
  let retryAt = 0
  let walledIn = false
  let started = false
  let angle = 0

  const trailMax = Math.max(8, tuning.trailMax)
  const trailX = new Float32Array(trailMax)
  const trailY = new Float32Array(trailMax)
  const trailAt = new Float32Array(trailMax)
  let trailHead = 0
  let trailLen = 0
  let lastStitchX = 0
  let lastStitchY = 0

  const self = {
    x: 0,
    y: 0,

    setQueue(nodes: number[]) {
      queue = [...nodes]
      blocked = []
      walledIn = false
    },

    waiting() {
      return queue.length + blocked.length
    },

    replan() {
      if (target >= 0) queue.unshift(target)
      target = -1
      path = null
      leg = 0
      along = 0
    },

    stranded() {
      return walledIn
    },

    update(dtMs: number, nowMs: number, fabric: Fabric) {
      if (!started) {
        node = Math.min(node, fabric.nodeCount - 1)
        self.x = fabric.x[node] as number
        self.y = fabric.y[node] as number
        lastStitchX = self.x
        lastStitchY = self.y
        started = true
      }

      const rideNode = () => {
        self.x = fabric.x[node] as number
        self.y = fabric.y[node] as number
      }

      if (nowMs < dwellUntil) {
        rideNode()
        return
      }

      if (!path) {
        // A mended weave may have opened a way to something given up on.
        if (queue.length === 0 && blocked.length > 0 && nowMs >= retryAt) {
          queue = blocked
          blocked = []
          retryAt = nowMs + RETRY_BLOCKED_MS
        }
        while (queue.length > 0) {
          const want = queue[0] as number
          if (want === node) {
            queue.shift()
            target = -1
            dwellUntil = nowMs + tuning.dwellMs
            walledIn = false
            onArrive(want)
            rideNode()
            return
          }
          const found = fabric.route(node, want)
          if (found && found.length > 1) {
            path = found
            leg = 0
            along = 0
            target = queue.shift() as number
            walledIn = false
            break
          }
          blocked.push(queue.shift() as number)
        }
        if (!path) {
          walledIn = blocked.length > 0
          if (walledIn) {
            rideNode()
            return
          }
          // Nothing to plant: drift somewhere rather than stand still.
          for (let attempt = 0; attempt < 3 && !path; attempt += 1) {
            const wander = Math.floor(Math.random() * fabric.nodeCount)
            const found = fabric.route(node, wander)
            if (found && found.length > 1) {
              path = found
              leg = 0
              along = 0
              target = -1
            }
          }
          if (!path) {
            rideNode()
            return
          }
        }
      }

      // ── travel ────────────────────────────────────────────────────────
      let remain = tuning.speed * dtMs
      while (remain > 0 && path) {
        if (leg + 1 >= path.length) {
          node = path[path.length - 1] as number
          const reached = target
          path = null
          target = -1
          dwellUntil = nowMs + tuning.dwellMs
          if (reached >= 0) onArrive(reached)
          break
        }
        const from = path[leg] as number
        const to = path[leg + 1] as number
        // The thread went under the needle's feet mid-step.
        if (fabric.edgeBetween(from, to) < 0) {
          self.replan()
          break
        }
        const ax = fabric.x[from] as number
        const ay = fabric.y[from] as number
        const bx = fabric.x[to] as number
        const by = fabric.y[to] as number
        const len = Math.hypot(bx - ax, by - ay) || 1
        const need = (1 - along) * len
        if (remain >= need) {
          remain -= need
          leg += 1
          along = 0
          node = to
        } else {
          along += remain / len
          remain = 0
        }
        angle = Math.atan2(by - ay, bx - ax)
        self.x = ax + (bx - ax) * along
        self.y = ay + (by - ay) * along
      }

      if (!path) rideNode()

      // ── leave a running stitch behind ────────────────────────────────
      if (Math.hypot(self.x - lastStitchX, self.y - lastStitchY) >= tuning.stitchPx) {
        trailX[trailHead] = self.x
        trailY[trailHead] = self.y
        trailAt[trailHead] = nowMs
        trailHead = (trailHead + 1) % trailMax
        if (trailLen < trailMax) trailLen += 1
        lastStitchX = self.x
        lastStitchY = self.y
      }
    },

    draw(ctx: CanvasRenderingContext2D, needleInk: string, threadInk: string, nowMs: number) {
      ctx.save()
      ctx.lineCap = "round"

      // The trail, in four alpha steps so a long stitch line is four strokes.
      const steps = 4
      ctx.strokeStyle = threadInk
      ctx.lineWidth = 1
      for (let s = 0; s < steps; s += 1) {
        ctx.globalAlpha = ((s + 1) / steps) * 0.75
        ctx.beginPath()
        let drew = false
        // Every other span, so it reads as stitches rather than a drawn line.
        for (let i = 1; i < trailLen; i += 2) {
          const curr = (trailHead - trailLen + i + trailMax * 2) % trailMax
          const prev = (curr - 1 + trailMax) % trailMax
          const age = nowMs - (trailAt[curr] as number)
          if (age >= tuning.trailFadeMs) continue
          const life = 1 - age / tuning.trailFadeMs
          if (Math.min(steps - 1, Math.floor(life * steps)) !== s) continue
          ctx.moveTo(trailX[prev] as number, trailY[prev] as number)
          ctx.lineTo(trailX[curr] as number, trailY[curr] as number)
          drew = true
        }
        if (drew) ctx.stroke()
      }

      // The needle itself: a sliver with a bright tip.
      const half = tuning.size / 2
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      ctx.globalAlpha = 1
      ctx.strokeStyle = needleInk
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(self.x - cos * half, self.y - sin * half)
      ctx.lineTo(self.x + cos * half, self.y + sin * half)
      ctx.stroke()
      ctx.fillStyle = needleInk
      ctx.beginPath()
      ctx.arc(self.x + cos * half, self.y + sin * half, 1.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    },
  }

  return self
}
