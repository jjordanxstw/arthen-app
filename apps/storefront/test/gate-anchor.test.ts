import { describe, expect, it } from "vitest"
import { panelRectOf } from "@/components/gate/pixel/backdrop"
import {
  ATELIER,
  anchor,
  FOV,
  FOV_PORTRAIT,
  GLASS_PAD,
} from "@/components/gate/pixel/backdrops/atelier"
import {
  currentFit,
  GLASS_MAX_STEP,
  glassCentre,
  glassCorners,
  glassMaterial,
  MIRROR,
  MIRROR_NORMAL,
  setFit,
} from "@/components/gate/pixel/backdrops/atelier-room"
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

// The atelier holds the menu inside a mirror it draws. The promise is exact:
// the four corners of the glass land on the panel's rectangle, padded by the
// margin the room asks for, whatever the gate's size or where the panel is.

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

describe("the atelier's anchor", () => {
  for (const [name, boxes, grid, dpr, fov] of [
    ["desktop", desktopPanel, desktopGrid, 1, FOV],
    ["phone", phonePanel, phoneGrid, 2, FOV_PORTRAIT],
  ] as const) {
    it(`lands the glass on the ${name} panel, with its margin`, () => {
      const panel = panelRectOf(boxes, grid, dpr)
      expect(panel).not.toBeNull()
      if (!panel) return
      const cam = anchor(panel)
      expect(cam.fov).toBe(fov)
      const frame = resolveFrame(
        { ...cam.pose, fov: cam.fov ?? ATELIER.fov, shiftX: cam.shiftX, shiftY: cam.shiftY },
        grid.cols,
        grid.rows,
      )
      const padX = panel.width * GLASS_PAD.x
      const padY = panel.width * GLASS_PAD.y
      const left = panel.cx - panel.width / 2 - padX
      const right = panel.cx + panel.width / 2 + padX
      const top = panel.cy - panel.height / 2 - padY
      const bottom = panel.cy + panel.height / 2 + padY
      const corners = glassCorners(currentFit()).map((p) => project(frame, p))
      const xs = corners.map((c) => c.x).sort((a, b) => a - b)
      const ys = corners.map((c) => c.y).sort((a, b) => a - b)
      // Two corners on each edge, within a tenth of a coarse pixel.
      expect(xs[0]).toBeCloseTo(left, 1)
      expect(xs[1]).toBeCloseTo(left, 1)
      expect(xs[2]).toBeCloseTo(right, 1)
      expect(xs[3]).toBeCloseTo(right, 1)
      expect(ys[0]).toBeCloseTo(top, 1)
      expect(ys[1]).toBeCloseTo(top, 1)
      expect(ys[2]).toBeCloseTo(bottom, 1)
      expect(ys[3]).toBeCloseTo(bottom, 1)
      // The glass is parallel to the picture: every corner at the same depth.
      const depths = corners.map((c) => c.depth)
      for (const d of depths) expect(d).toBeCloseTo(depths[0] ?? 0, 9)
      expect(depths[0]).toBeGreaterThan(1)
    })
  }

  it("stands the eye off the glass along its normal, looking at its centre", () => {
    const panel = panelRectOf(desktopPanel, desktopGrid, 1)
    if (!panel) throw new Error("no panel")
    const { pose } = anchor(panel)
    const centre = glassCentre(currentFit())
    expect(pose.target).toEqual(centre)
    const d = Math.hypot(pose.eye[0] - centre[0], pose.eye[1] - centre[1], pose.eye[2] - centre[2])
    expect(d).toBeGreaterThan(1.5)
    expect(d).toBeLessThan(4)
    for (let i = 0; i < 3; i++) {
      expect(pose.eye[i]).toBeCloseTo((centre[i] ?? 0) + (MIRROR_NORMAL[i] ?? 0) * d, 9)
    }
    // Above the glass and in front of it: the eye looks slightly down at it.
    expect(pose.eye[1]).toBeGreaterThan(centre[1])
    expect(pose.eye[2]).toBeGreaterThan(centre[2])
  })

  it("keeps the mirror's width and foot however the panel is shaped", () => {
    const wide = panelRectOf(desktopPanel, desktopGrid, 1)
    const tall = panelRectOf(phonePanel, phoneGrid, 2)
    if (!wide || !tall) throw new Error("no panel")
    anchor(wide)
    const a = currentFit()
    anchor(tall)
    const b = currentFit()
    expect(a.width).toBe(MIRROR.width)
    expect(b.width).toBe(MIRROR.width)
    expect(a.height).not.toBeCloseTo(b.height, 2)
    // The bottom edge of the glass is where it always is.
    for (const of of [a, b]) {
      const bottom = Math.min(...glassCorners(of).map((p) => p[1]))
      expect(bottom).toBeCloseTo(MIRROR.foot, 9)
    }
  })

  it("rebuilds the fabric of the room only when the fit changes", () => {
    const wide = panelRectOf(desktopPanel, desktopGrid, 1)
    const tall = panelRectOf(phonePanel, phoneGrid, 2)
    if (!wide || !tall) throw new Error("no panel")
    const frame = (panel: typeof wide) => {
      const cam = anchor(panel)
      return resolveFrame(
        { ...cam.pose, fov: cam.fov ?? ATELIER.fov, shiftX: cam.shiftX, shiftY: cam.shiftY },
        panel.cols,
        panel.rows,
      )
    }
    const state = ATELIER.stateAt(ATELIER.still)
    const first = ATELIER.build(state, frame(wide))[0]
    const again = ATELIER.build(state, frame(wide))[0]
    expect(again).toBe(first)
    const other = ATELIER.build(state, frame(tall))[0]
    expect(other).not.toBe(first)
  })

  it("keeps the glass dark enough to read white text against", () => {
    for (const t of [0, 3, 6, 9.5, 14, 20, 27]) {
      const paint = glassMaterial(ATELIER.stateAt(t)).paint
      if (!paint) throw new Error("the glass paints")
      let bright = 0
      let all = 0
      for (let i = 1; i < 40; i++) {
        for (let j = 1; j < 40; j++) {
          all += 1
          if (paint(i / 40, j / 40) > GLASS_MAX_STEP) bright += 1
        }
      }
      // The glint and the reflection are the only things above it, and the
      // glint is a narrow band: under a twelfth of the glass at any moment.
      expect(bright / all).toBeLessThan(0.085)
    }
  })

  it("is the room's own hook, and wants no shadow at the edge", () => {
    expect(ATELIER.anchor).toBe(anchor)
    expect(ATELIER.edgeShade).toBe(0)
    setFit({ width: MIRROR.width, height: MIRROR.width * 1.5 })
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
})
