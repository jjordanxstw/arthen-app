/**
 * The fallen gate: a ruined temple by moonlight.
 *
 * This file is the room's clock, camera and light; its geometry is next door
 * in `temple-room.ts`. The camera is not the clock's: the
 * menu sits in the dark of a marble doorway the room draws, so the eye
 * stands wherever it must for that dark to land exactly on the panel's
 * pixels, looking level at the door. The picture holds still; the life is in
 * the fog, the feathers, the clouds crossing the moon and the ivy.
 *
 * One light, and no hue. The moon is the key — cold, from high and a little
 * to the left, and dimmed when a cloud crosses it — with a faint fill from
 * the sky so nothing facing us is a hole. Marble is painted in a ramp that
 * runs from moon-grey into bone, so the lit side of a column is the only
 * warm thing in the frame.
 */

import { fitHeight, solveFacing } from "../anchor"
import type { AnchoredCamera, Backdrop, BackdropState, CameraPose, PanelRect } from "../backdrop"
import type { Frame } from "../gfx/render"
import { LOOP_SECONDS, pulse, wave, wrap } from "../loop"
import { tonesNamed } from "../palette"
import type { Vec3 } from "../vec"
import {
  buildScene,
  cloudsAt,
  DOOR,
  DOOR_NORMAL,
  NOMINAL_FIT,
  setEye,
  setFit,
  voidCentre,
} from "./temple-room"

/** The second `finish()` paints for reduced motion and the watchdog. */
export const STILL_SECONDS = 4

/** The lens, degrees; a portrait frame takes a wider one. */
export const FOV = 40
export const FOV_PORTRAIT = 58

/**
 * Dark beyond the panel on each side, as a share of the panel's width. A
 * portrait frame gets less: the panel is most of its width, and the jambs
 * are the only stone it would otherwise see nothing of.
 */
export const DOOR_PAD = { x: 0.06, y: 0.05 } as const
export const DOOR_PAD_PORTRAIT = { x: 0.03, y: 0.04 } as const

/** Stand the eye so the dark inside the door lands on the panel. */
export function anchor(panel: PanelRect): AnchoredCamera {
  const portrait = panel.rows > panel.cols
  const fov = portrait ? FOV_PORTRAIT : FOV
  const margin = portrait ? DOOR_PAD_PORTRAIT : DOOR_PAD
  const fit = setFit({ width: DOOR.width, height: fitHeight(panel, margin, DOOR.width) })
  const camera = solveFacing({
    panel,
    fov,
    margin,
    width: DOOR.width,
    centre: voidCentre(fit),
    normal: DOOR_NORMAL,
  })
  setEye(camera.pose.eye)
  return camera
}

/** The shot when the panel cannot be measured: a desktop's, from memory. */
const NOMINAL_CENTRE = voidCentre(NOMINAL_FIT)
export const BASE_EYE: Vec3 = [
  NOMINAL_CENTRE[0] + DOOR_NORMAL[0] * 4.2,
  NOMINAL_CENTRE[1] + DOOR_NORMAL[1] * 4.2,
  NOMINAL_CENTRE[2] + DOOR_NORMAL[2] * 4.2,
]
export const BASE_TARGET: Vec3 = NOMINAL_CENTRE

export function cameraAt(_seconds: number): CameraPose {
  return { eye: BASE_EYE, target: BASE_TARGET }
}

/** A portrait frame is met from further off and a little higher, like the others. */
export function forLayout(pose: CameraPose, weight: number): CameraPose {
  if (weight <= 0) return pose
  return {
    eye: [pose.eye[0], pose.eye[1] + 0.08 * weight, pose.eye[2] + 0.9 * weight],
    target: pose.target,
  }
}

// ── what moves ──────────────────────────────────────────────────────────

/** Periods, seconds — each divides the loop. */
export const PERIODS = { draught: 7, gust: 14, breath: 4, drip: 4 } as const

/** How many times a second the film grain is re-rolled. */
export const GRAIN_FPS = 4

/** How much of the moon the clouds leave, 0..1: the light follows it. */
export function moonlightAt(phase: number): number {
  let cover = 0
  for (const c of cloudsAt(phase)) {
    const reach = c.w / 2 + 0.27
    cover = Math.max(cover, (1 - Math.min(1, Math.abs(c.dx) / reach)) * Math.min(1, c.h / 0.4))
  }
  return 1 - 0.45 * cover
}

export interface TempleState extends BackdropState {
  /** Second within the loop, 0 ≤ seconds < 28. */
  readonly seconds: number
  /** 0 ≤ phase < 1. */
  readonly phase: number
  /** The moon's light, 0.55..1, dimmed by cloud. */
  readonly moon: number
  /** A breath of wind in the ivy, −1..1. */
  readonly draught: number
  /** The bats' way across the sky, 0..1 while they are in it, else −1. */
  readonly bats: number
  /** The falling star's way down, 0..1 while it falls, else −1. */
  readonly star: number
  /** The eyes in the door, 0..1. */
  readonly eyes: number
  /** The angel breathing, −1..1: the shoulders rise and fall on it. */
  readonly breath: number
  /** A drop into the puddle: where it is in its fall and the rings after, 0..1. */
  readonly drip: number
  /** The raven's wings, 0 folded, 1 spread: it beats them once a loop. */
  readonly flap: number
  /** A flock far off along the horizon, 0..1 while it crosses, else −1. */
  readonly flock: number
}

export function stateAt(seconds: number): TempleState {
  const t = wrap(seconds)
  const phase = t / LOOP_SECONDS
  const bats = (t - MOMENTS.bats.from) / MOMENTS.bats.for
  const star = (t - MOMENTS.star.at) / MOMENTS.star.for
  const flock = (t - MOMENTS.flock.from) / MOMENTS.flock.for
  // Open, a blink half-way, and closed again.
  const eyes =
    pulse(t, MOMENTS.eyes.at, 0.1, MOMENTS.eyes.hold, 0.2) *
    (1 - pulse(t, MOMENTS.eyes.at + MOMENTS.eyes.hold * 0.55, 0.04, MOMENTS.eyes.blink, 0.04))
  // Two beats, the second smaller, then folded again.
  const flap =
    pulse(t, MOMENTS.flap.at, 0.12, 0.05, 0.18) +
    0.6 * pulse(t, MOMENTS.flap.at + 0.4, 0.12, 0.05, 0.2)
  return {
    seconds: t,
    phase,
    moon: moonlightAt(phase),
    draught: wave(t, PERIODS.draught) + 0.35 * wave(t, PERIODS.gust, 1.1),
    bats: bats >= 0 && bats <= 1 ? bats : -1,
    star: star >= 0 && star <= 1 ? star : -1,
    eyes,
    breath: wave(t, PERIODS.breath),
    drip: ((t + 1.3) % PERIODS.drip) / PERIODS.drip,
    flap: Math.min(1, flap),
    flock: flock >= 0 && flock <= 1 ? flock : -1,
    grainFrame: Math.floor(t * GRAIN_FPS),
  }
}

// ── light ───────────────────────────────────────────────────────────────

const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** The moon: high and to the right, and a little toward us so the marble models. */
const MOONLIGHT = { direction: norm([0.45, 0.78, 0.43]) }

/** The sky: what keeps a face turned away from the moon from being a hole. */
const SKYLIGHT = { direction: norm([-0.2, 0.3, 0.93]), weight: 0.15 }

/** What a material walks of its ramp under full light, unless it says otherwise. */
export const SPREAD = 1.2

/** The far columns go into it; the sky is emissive and does not. */
export const FOG = { fogFrom: 5.5, fogTo: 15, fogSteps: 2 }

function lightsFor(state: TempleState) {
  return {
    lights: [{ ...MOONLIGHT, weight: 1.3 * state.moon }, SKYLIGHT],
    spread: SPREAD,
    ...FOG,
  }
}

/** Shadow, ivy greys, moonlight, linen greys, bone — and blood. */
export const TONES = tonesNamed(["d", "g", "m", "l", "c", "x"])

/**
 * When the bats cross the moon, when the star falls, when the eyes open, when
 * the raven beats its wings, and when the flock passes along the horizon.
 */
export const MOMENTS = {
  bats: { from: 14.2, for: 4.6 },
  star: { at: 22.6, for: 0.7 },
  eyes: { at: 16.4, hold: 1.4, blink: 0.18 },
  flap: { at: 9.6 },
  flock: { from: 3.2, for: 7.5 },
} as const

export const TEMPLE: Backdrop<TempleState> = {
  id: "temple",
  tones: TONES,
  fov: FOV,
  still: STILL_SECONDS,
  draw: lightsFor(stateAt(STILL_SECONDS)),
  edgeShade: 0,
  cameraAt,
  forLayout,
  anchor,
  stateAt,
  build: (state, frame: Frame) => buildScene(state, frame),
  lightsFor,
}
