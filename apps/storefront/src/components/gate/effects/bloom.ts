/**
 * The garden, as a gate effect.
 *
 * This is the gate that shipped before the lab existed: a fabric of threads,
 * a needle that walks it, and the pixel-flower garden the needle embroiders
 * onto it. Behaviour is unchanged — it moved here verbatim so that the
 * surface owns the guards and this file owns only the mechanism, and so that
 * the seven new effects have a worked example of the interface and something
 * honest to be compared against.
 */

import { bloomConfig, resolveBreakpoint } from "../bloom/config"
import { buildFabric, type Fabric } from "../bloom/fabric"
import { type Plot, planGarden } from "../bloom/garden"
import { createNeedle, type Needle } from "../bloom/needle"
import { createPlanter, type Planter } from "../bloom/planter"
import * as renderer from "../bloom/renderer"
import { SPECIES } from "../bloom/species"
import type { Box } from "../bloom/stipple"
import * as stipple from "../bloom/stipple"
import type { GateEffect, GateEffectContext } from "./types"

export function create(): GateEffect {
  let c: GateEffectContext | null = null
  let field: stipple.DotField | null = null
  let spark: HTMLCanvasElement | null = null
  let fabric: Fabric | null = null
  let panelRows: Box[] = []
  let generation = 0
  let strandedSince = 0
  let elapsedNow = 0

  // Pointer state: threads part around it, and the one under it is the one a
  // click would cut.
  let pointerX = 0
  let pointerY = 0
  let pointerOn = false
  let litEdge = -1

  /** Which flower is waiting at which lattice node. */
  const plotByNode = new Map<number, Plot>()

  let planter: Planter | null = null
  const needle: Needle = createNeedle(bloomConfig.needle, (node) => {
    const plot = plotByNode.get(node)
    if (!plot || !planter) return
    plotByNode.delete(node)
    planter.plant(plot, c?.still ?? false)
  })

  /** Plans the next garden and hands the needle its round. */
  const queueGarden = () => {
    if (!fabric || !c) return
    const plots = planGarden(
      c.width,
      c.height,
      resolveBreakpoint("auto", c.width, c.height),
      bloomConfig,
      SPECIES.length,
      0x5eed + generation * 0x9e37,
      panelRows,
    )
    plotByNode.clear()
    const nodes: number[] = []
    for (const plot of plots) {
      const node = fabric.nearestNode(plot.x, plot.y)
      if (plotByNode.has(node)) continue
      plotByNode.set(node, plot)
      nodes.push(node)
    }
    needle.setQueue(nodes)
  }

  const drawFabric = () => {
    if (!c) return
    fabric?.draw(c.ctx, c.palette.thread, c.palette.threadLit, litEdge)
  }

  const paintFrame = (elapsed: number, now: number, quiet: boolean) => {
    if (!c || !field) return
    renderer.paint(
      c.ctx,
      c.layer,
      field,
      {
        elapsed,
        now,
        settled: field.count,
        revealed: field.count,
        eraseElapsed: -1,
        erasing: 0,
        cleared: 0,
        quiet: quiet || undefined,
      },
      c.palette,
      spark,
      bloomConfig,
      c.width,
      c.height,
      drawFabric,
    )
    planter?.draw(c.ctx, elapsed)
  }

  return {
    build(context) {
      c = context
      panelRows = context.keepOut
      const spacing = bloomConfig.lattice[context.breakpoint]
      // An empty field: the lattice and the claim table, no dots. Every
      // flower on this gate is planted into it one at a time.
      field = stipple.buildField(
        [],
        SPECIES,
        { width: context.width, height: context.height, spacing },
        context.scratch,
        bloomConfig,
        panelRows,
      )
      spark = renderer.makeSpark(64, context.palette.glow)
      fabric = buildFabric(
        context.width,
        context.height,
        bloomConfig.fabric.pitch[context.breakpoint],
        bloomConfig.fabric,
        panelRows,
      )
      planter = createPlanter(
        context.scratch,
        () => elapsedNow,
        () => {
          // Under reduced motion no loop runs to show a flower that landed.
          if (context.still) context.requestPaint()
        },
      )
      planter.attach({
        field,
        view: { width: context.width, height: context.height },
        layerCtx: context.layerCtx,
        palette: context.palette,
        keepOut: panelRows,
      })
      litEdge = -1
      generation += 1
      queueGarden()
    },

    step(dtMs, nowMs, elapsed) {
      elapsedNow = elapsed
      if (!fabric || !planter) return
      fabric.step(dtMs, nowMs, pointerX, pointerY, pointerOn)
      fabric.heal(nowMs, false)
      needle.update(dtMs, nowMs, fabric)

      // Walled in: mend one thread at a time until there is a way out.
      // Without this a scissor-happy visitor ends up with a dead gate.
      if (needle.stranded()) {
        if (strandedSince === 0) strandedSince = nowMs
        else if (nowMs - strandedSince >= bloomConfig.fabric.strandedHealMs) {
          fabric.heal(nowMs, true)
          strandedSince = 0
        }
      } else {
        strandedSince = 0
      }

      // A round finished and the last garden is thinning out: deal another.
      if (needle.waiting() === 0 && planter.count() < 4) {
        generation += 1
        queueGarden()
      }

      planter.settle(elapsed)
    },

    paint(elapsed, nowMs) {
      elapsedNow = elapsed
      paintFrame(elapsed, nowMs, false)
      if (fabric && c) needle.draw(c.ctx, c.palette.needle, c.palette.thread, nowMs)
    },

    finish() {
      if (!planter) return
      for (const [, plot] of plotByNode) planter.plant(plot, true)
      plotByNode.clear()
      needle.setQueue([])
      paintFrame(elapsedNow, 0, true)
    },

    pointerMove(x, y) {
      pointerX = x
      pointerY = y
      pointerOn = true
      litEdge = fabric ? fabric.edgeUnder(x, y) : -1
    },

    pointerLeave() {
      pointerOn = false
      litEdge = -1
    },

    /**
     * One click, two meanings: on a thread it cuts, on bare ground it plants.
     * Cutting wins when both are true — the thread is the smaller target, so
     * hitting it was deliberate.
     */
    click(x, y) {
      if (fabric && fabric.cutAt(x, y, performance.now()) > 0) {
        needle.replan()
        return true
      }
      return planter?.tryPlant(x, y, c?.still ?? false) ?? false
    },

    cursor() {
      return litEdge >= 0 ? "crosshair" : ""
    },

    dispose() {
      planter?.clearAll()
      plotByNode.clear()
      needle.setQueue([])
      fabric = null
      field = null
      planter = null
      c = null
    },
  }
}
