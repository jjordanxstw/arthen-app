import { describe, expect, it } from "vitest"
import { panelRectOf } from "@/components/gate/pixel/backdrop"
import {
  DOOR_PAD,
  DOOR_PAD_PORTRAIT,
  TEMPLE,
  FOV as TEMPLE_FOV,
  anchor as templeAnchor,
} from "@/components/gate/pixel/backdrops/temple"
import {
  currentEye,
  moonAt,
  currentFit as templeFit,
  VOID_MAX_STEP,
  voidCorners,
  voidMaterial,
} from "@/components/gate/pixel/backdrops/temple-room"
import { project, resolveFrame } from "@/components/gate/pixel/gfx/render"

// The temple holds the menu inside the dark of a doorway it draws. The promise
// is exact: the four corners of that dark land on the panel's rectangle,
// padded by the margin the room asks for, whatever the gate's size or where
// the panel is.

const desktopGrid = { cols: 480, rows: 300, block: 3 }
const phoneGrid = { cols: 156, rows: 338, block: 5 }

/** The panel as the surface measures it: the mark, then the box below it. */
const desktopPanel = [
  { x: 112, y: 214, width: 288, height: 48 },
  { x: 112, y: 294, width: 288, height: 392 },
]
const phonePanel = [
  { x: 39, y: 168, width: 312, height: 48 },
  { x: 39, y: 248, width: 312, height: 380 },
]

describe("panelRectOf", () => {
  it("unions the rows and converts CSS px to grid px", () => {
    const rect = panelRectOf(desktopPanel, desktopGrid, 1)
    expect(rect).not.toBeNull()
    if (!rect) return
    // 112..400 across, 214..686 down, at three CSS px to a coarse pixel.
    expect(rect.cx).toBeCloseTo(256 / 3, 6)
    expect(rect.cy).toBeCloseTo(450 / 3, 6)
    expect(rect.width).toBeCloseTo(288 / 3, 6)
    expect(rect.height).toBeCloseTo(472 / 3, 6)
    expect(rect.cols).toBe(480)
    expect(rect.rows).toBe(300)
  })

  it("folds the device pixel ratio in", () => {
    const rect = panelRectOf(phonePanel, phoneGrid, 2)
    expect(rect?.width).toBeCloseTo((312 * 2) / 5, 6)
  })

  it("has nothing to say about an unmeasured panel", () => {
    expect(panelRectOf([], desktopGrid, 1)).toBeNull()
    expect(panelRectOf([{ x: 0, y: 0, width: 0, height: 0 }], desktopGrid, 1)).toBeNull()
  })
})

describe("the temple's anchor", () => {
  for (const [name, boxes, grid, dpr] of [
    ["desktop", desktopPanel, desktopGrid, 1],
    ["phone", phonePanel, phoneGrid, 2],
  ] as const) {
    it(`lands the dark in the door on the ${name} panel, with its margin`, () => {
      const panel = panelRectOf(boxes, grid, dpr)
      if (!panel) throw new Error("no panel")
      const cam = templeAnchor(panel)
      const frame = resolveFrame(
        { ...cam.pose, fov: cam.fov ?? TEMPLE.fov, shiftX: cam.shiftX, shiftY: cam.shiftY },
        grid.cols,
        grid.rows,
      )
      const pad = name === "phone" ? DOOR_PAD_PORTRAIT : DOOR_PAD
      const padX = panel.width * pad.x
      const padY = panel.width * pad.y
      const corners = voidCorners(templeFit()).map((p) => project(frame, p))
      const xs = corners.map((c) => c.x).sort((a, b) => a - b)
      const ys = corners.map((c) => c.y).sort((a, b) => a - b)
      expect(xs[0]).toBeCloseTo(panel.cx - panel.width / 2 - padX, 1)
      expect(xs[3]).toBeCloseTo(panel.cx + panel.width / 2 + padX, 1)
      expect(ys[0]).toBeCloseTo(panel.cy - panel.height / 2 - padY, 1)
      expect(ys[3]).toBeCloseTo(panel.cy + panel.height / 2 + padY, 1)
      // The eye looks level at the door. On a wide gate the moon hangs over
      // the fallen wall to the right of it, inside the picture and clear of
      // the dark; a phone sees only the door and never the moon.
      expect(cam.pose.eye[1]).toBeCloseTo(cam.pose.target[1], 9)
      const moon = project(frame, moonAt(templeFit(), currentEye()).at)
      expect(moon.x).toBeGreaterThan(xs[3] ?? 0)
      if (name === "desktop") {
        expect(moon.y).toBeGreaterThan(20)
        expect(moon.y).toBeLessThan(grid.rows / 2)
        expect(moon.x).toBeLessThan(grid.cols - 20)
      }
    })
  }

  it("rebuilds the fabric of the room only when the fit changes", () => {
    const wide = panelRectOf(desktopPanel, desktopGrid, 1)
    const tall = panelRectOf(phonePanel, phoneGrid, 2)
    if (!wide || !tall) throw new Error("no panel")
    const frame = (panel: typeof wide) => {
      const cam = templeAnchor(panel)
      return resolveFrame(
        { ...cam.pose, fov: cam.fov ?? TEMPLE.fov, shiftX: cam.shiftX, shiftY: cam.shiftY },
        panel.cols,
        panel.rows,
      )
    }
    const state = TEMPLE.stateAt(TEMPLE.still)
    const first = TEMPLE.build(state, frame(wide))[0]
    const again = TEMPLE.build(state, frame(wide))[0]
    expect(again).toBe(first)
    const other = TEMPLE.build(state, frame(tall))[0]
    expect(other).not.toBe(first)
  })

  it("keeps the dark dark enough to read white text against", () => {
    for (const t of [0, 5, 13, 22]) {
      const paint = voidMaterial(TEMPLE.stateAt(t)).paint
      if (!paint) throw new Error("the void paints")
      let bright = 0
      for (let i = 1; i < 40; i++) {
        for (let j = 1; j < 40; j++) if (paint(i / 40, j / 40) > VOID_MAX_STEP) bright += 1
      }
      // Only the motes.
      expect(bright).toBeLessThan(12)
    }
    expect(TEMPLE.fov).toBe(TEMPLE_FOV)
  })

  it("is the room's own hook, and wants no shadow at the edge", () => {
    expect(TEMPLE.anchor).toBe(templeAnchor)
    expect(TEMPLE.edgeShade).toBe(0)
  })
})
