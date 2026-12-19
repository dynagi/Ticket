// The shape of the station, in metres. Pure: the 3D world builds from it, the walk collides with
// it, and the guided walk between places is planned on it.
//
// +z is out to the street (Dadabhai Naoroji Road, in the real thing), -z is into the station.
// From the street in: the forecourt between the two forward wings, the façade, the Star Chamber
// booking hall under the dome, the concourse across the heads of the platforms, and the platforms
// themselves, running away north under their sheds.

import { coachIndex, type Train } from '../data/trains'
import { COACH } from '../data/coach'
import type { Choices, Step } from '../journey'

/** The forecourt: open ground in front of the façade, narrowing between the two wings. */
export const FORECOURT = { half: 19.5, wingFront: 31, front: 52, wide: 40 }
/** The front wall of the main block, and its door. */
export const FACADE = { z: 19.2, thick: 1.4, door: 2.7, half: 14 }
/** The booking hall behind it: the Star Chamber. */
export const CHAMBER = { half: 12, front: 18.5, back: -4, roof: 13, spring: 10.5 }
/** The concourse across the heads of the platforms. */
export const CONCOURSE = { half: 30, front: -4, back: -26, roof: 12.5, door: 4.5 }
/** Island platforms: where their middles are, how wide, how long. */
export const PLATFORM = { centres: [-11, 11], half: 3.8, from: -26, length: 520, height: 0.9 }
/** The tracks, by platform number: each island serves the track either side of it. */
export const TRACKS: Record<number, number> = { 13: -16.9, 14: -5.1, 15: 5.1, 16: 16.9 }
/** Buffer stops, where the back of every train comes to rest. */
export const BUFFERS = PLATFORM.from - 1.2
/** The locomotive, a little shorter than a coach. */
export const LOCO = 20.5

/** How close you have to be to a place before you can use it. */
export const REACH = 4.4

export interface Place {
  step: Step
  /** Where the counter, stall or board stands. */
  x: number
  z: number
  /** The way its front faces: 0 faces +z, out to the street. */
  facing: number
  width: number
  depth: number
  label: string
  tint: string
  /** Something to walk round. The board hangs overhead, so it is not. */
  solid: boolean
  /** How far in front of it the visitor stands. */
  stand: number
}

const EAST = Math.PI / 2
const WEST = -Math.PI / 2
const NORTH = Math.PI

export const PLACES: Place[] = [
  { step: 'forecourt', x: 0, z: 33, facing: 0, width: 0, depth: 0, label: 'CSMT', tint: '#ffd27a', solid: false, stand: 0 },
  { step: 'booking', x: -10.7, z: 8.5, facing: EAST, width: 11, depth: 1.3, label: 'Reservation', tint: '#3EE6D2', solid: true, stand: 2.9 },
  { step: 'chai', x: 0, z: 1.5, facing: 0, width: 4.4, depth: 1.8, label: 'Chai', tint: '#FFB547', solid: true, stand: 2.8 },
  { step: 'payment', x: 10.7, z: 8.5, facing: WEST, width: 11, depth: 1.3, label: 'Payment', tint: '#ff9ec4', solid: true, stand: 2.9 },
  { step: 'board', x: 0, z: -21, facing: 0, width: 16, depth: 0.4, label: 'Departures', tint: '#ffb547', solid: false, stand: 9 },
]

export const placeFor = (step: Step) => PLACES.find((d) => d.step === step) ?? null

/** Where the visitor stands to use a place, and which way they face. */
export function standAt(d: Place): { x: number; z: number; angle: number } {
  const nx = Math.sin(d.facing)
  const nz = Math.cos(d.facing)
  return { x: d.x + nx * d.stand, z: d.z + nz * d.stand, angle: d.facing + Math.PI }
}

/** Where the journey begins: at the gates, looking up at the façade. */
export const ENTRANCE = { x: 0, z: 44, angle: NORTH }

// ---------------------------------------------------------------- trains on the platforms

/** The island a platform belongs to, and which side of it the track is on. */
export function islandOf(platform: number) {
  const track = TRACKS[platform] ?? TRACKS[13]
  const centre = track < 0 ? PLATFORM.centres[0] : PLATFORM.centres[1]
  return { centre, track, side: Math.sign(track - centre) as 1 | -1 }
}

/** Where along the platform the middle of a coach stands. Coach 0 is behind the locomotive. */
export function coachZ(rakeLength: number, index: number) {
  return BUFFERS - (rakeLength - 1 - index) * COACH.length - COACH.length / 2
}

export const locoZ = (rakeLength: number) => BUFFERS - rakeLength * COACH.length - LOCO / 2

/** The coach the visitor will board: the one chosen, or the first of their class with room. */
export function coachFor(c: Pick<Choices, 'train' | 'klass' | 'coach'>): string | null {
  if (!c.train || !c.klass) return null
  if (c.coach && c.train.rake.some((k) => k.id === c.coach)) return c.coach
  return c.train.rake.find((k) => k.klass === c.klass)?.id ?? null
}

/** The door of the visitor's coach, nearest the concourse, and where to stand beside it. */
export function doorOf(train: Train, coach: string) {
  const i = Math.max(0, coachIndex(train, coach))
  const { centre, track, side } = islandOf(train.platform)
  const z = coachZ(train.rake.length, i) + COACH.length / 2 - 1.6
  return { x: centre + side * (PLATFORM.half - 1.1), z, track, side, angle: side > 0 ? EAST : WEST }
}

// ---------------------------------------------------------------- walking

interface Box { x: number; z: number; halfX: number; halfZ: number }
interface Area { x0: number; x1: number; z0: number; z1: number }

/** Every stretch of floor a person can stand on. */
export const AREAS: Area[] = [
  // The open forecourt, and the courtyard between the wings.
  { x0: -FORECOURT.wide, x1: FORECOURT.wide, z0: FORECOURT.wingFront, z1: FORECOURT.front },
  { x0: -FORECOURT.half, x1: FORECOURT.half, z0: FACADE.z + FACADE.thick / 2, z1: FORECOURT.wingFront + 0.5 },
  // Through the great door.
  { x0: -FACADE.door, x1: FACADE.door, z0: CHAMBER.front - 1, z1: FACADE.z + FACADE.thick / 2 + 0.5 },
  // The Star Chamber.
  { x0: -CHAMBER.half + 0.7, x1: CHAMBER.half - 0.7, z0: CHAMBER.back + 0.6, z1: CHAMBER.front - 0.4 },
  // Through to the concourse.
  { x0: -CONCOURSE.door, x1: CONCOURSE.door, z0: CHAMBER.back - 1.6, z1: CHAMBER.back + 1 },
  // The concourse.
  { x0: -CONCOURSE.half + 0.7, x1: CONCOURSE.half - 0.7, z0: CONCOURSE.back - 0.4, z1: CONCOURSE.front - 1.1 },
  // The two island platforms, as far as their ramps.
  ...PLATFORM.centres.map((c) => ({ x0: c - PLATFORM.half + 0.4, x1: c + PLATFORM.half - 0.4, z0: PLATFORM.from - PLATFORM.length, z1: PLATFORM.from + 1 })),
]

/** The columns down the middle of each island, every this many metres. */
export const COLUMN_EVERY = 14
/** How far down the platforms the sheds reach. */
export const SHED_LENGTH = 230

/** Everything solid on the floor. */
export function obstacles(): Box[] {
  const boxes: Box[] = []
  for (const d of PLACES) {
    if (!d.solid) continue
    const across = Math.abs(Math.sin(d.facing)) > 0.5
    boxes.push({ x: d.x, z: d.z, halfX: (across ? d.depth : d.width) / 2, halfZ: (across ? d.width : d.depth) / 2 })
  }
  // The gate piers with the lion and the tiger on them.
  for (const s of [-1, 1]) boxes.push({ x: s * 9.5, z: 48, halfX: 1, halfZ: 1 })
  // Columns in the hall, holding up the vault.
  for (const s of [-1, 1]) for (const z of [14, 2]) boxes.push({ x: s * 6.2, z, halfX: 0.55, halfZ: 0.55 })
  // Columns in the concourse.
  for (const x of [-22, -11, 11, 22]) boxes.push({ x, z: -15, halfX: 0.45, halfZ: 0.45 })
  // Down the middle of each island, under the shed.
  for (const c of PLATFORM.centres) {
    for (let z = PLATFORM.from - 8; z > PLATFORM.from - SHED_LENGTH; z -= COLUMN_EVERY) boxes.push({ x: c, z, halfX: 0.3, halfZ: 0.3 })
  }
  return boxes
}

const SHOULDER = 0.4

const inBox = (b: Box, x: number, z: number) => Math.abs(x - b.x) < b.halfX + SHOULDER && Math.abs(z - b.z) < b.halfZ + SHOULDER
const inArea = (a: Area, x: number, z: number) => x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1

/** Whether the visitor can stand here. */
export function standable(x: number, z: number, boxes = obstacles()) {
  if (!AREAS.some((a) => inArea(a, x, z))) return false
  return !boxes.some((b) => inBox(b, x, z))
}

/** Move by (dx, dz), sliding along whatever is in the way rather than stopping dead. */
export function walk(x: number, z: number, dx: number, dz: number, boxes = obstacles()) {
  let nx = x
  let nz = z
  if (standable(x + dx, z, boxes)) nx = x + dx
  if (standable(nx, z + dz, boxes)) nz = z + dz
  else if (standable(x, z + dz, boxes)) [nx, nz] = [x, z + dz]
  return { x: nx, z: nz }
}

/** The place the visitor is close enough to use, if any. The board is read from further off. */
export function placeNear(x: number, z: number, c?: Pick<Choices, 'train' | 'klass' | 'coach'>): Step | null {
  let best: Step | null = null
  let close = REACH
  for (const d of PLACES) {
    if (d.step === 'forecourt') continue
    const s = standAt(d)
    const away = Math.hypot(x - s.x, z - s.z) * (d.step === 'board' ? 0.5 : 1)
    if (away < close) [best, close] = [d.step, away]
  }
  if (c?.train) {
    const coach = coachFor(c)
    if (coach) {
      const door = doorOf(c.train, coach)
      if (Math.hypot(x - door.x, z - door.z) < REACH) best = 'platform'
    }
  }
  return best
}

/** Where the visitor stands for a step, which for the platform depends on their train. */
export function spotFor(step: Step, c: Pick<Choices, 'train' | 'klass' | 'coach'>): { x: number; z: number; angle: number } | null {
  if (step === 'platform') {
    const coach = coachFor(c)
    if (!c.train || !coach) return null
    const door = doorOf(c.train, coach)
    return { x: door.x, z: door.z, angle: door.angle }
  }
  if (step === 'forecourt') return { x: 0, z: 33, angle: NORTH }
  const d = placeFor(step)
  return d ? standAt(d) : null
}

/** Waypoints that keep the guided walk off the furniture: the doors, and lanes either side of the
 * chai stall down the hall. */
const DOOR_OUT = { x: 0, z: FACADE.z + 2.5 }
const DOOR_IN = { x: 0, z: CHAMBER.front - 2 }
const CONCOURSE_IN = { x: 0, z: CHAMBER.back - 3 }
const hallLane = (x: number) => {
  const s = x < 0 ? -3.4 : 3.4
  return { top: { x: s, z: 5.6 }, bottom: { x: s, z: CHAMBER.back + 1.8 } }
}

type P = { x: number; z: number }

/** Which part of the station a point is in, from the street inwards. */
export function zoneOf(z: number) {
  if (z > FACADE.z) return 0
  if (z > CHAMBER.back) return 1
  if (z > PLATFORM.from) return 2
  return 3
}

/**
 * The guided walk from where you are to a step: through the doors rather than the walls, round the
 * chai stall rather than through it, and up the island beside the track rather than into its
 * columns. Every leg is a straight line between places a person can stand.
 */
export function routeTo(from: P, step: Step, c: Pick<Choices, 'train' | 'klass' | 'coach'>): P[] {
  const goal = spotFor(step, c)
  if (!goal) return []
  const points: P[] = [from]
  const a = zoneOf(from.z)
  const b = zoneOf(goal.z)
  // Leaving a platform: walk back up the island, beside the track, to its head.
  if (a === 3 && b !== 3) {
    const lane = laneOf(from.x)
    points.push({ x: lane, z: from.z }, { x: lane, z: PLATFORM.from + 2 })
  }
  if (a === 0 && b >= 1) points.push(DOOR_OUT, DOOR_IN)
  if (a <= 1 && b === 1) {
    // Inside the hall, go round the stall by the side the goal is on.
    points.push(hallLane(goal.x).top)
  }
  if (a <= 1 && b >= 2) {
    const lane = hallLane(a === 1 ? from.x : 1)
    points.push(lane.top, lane.bottom, CONCOURSE_IN)
  }
  if (a >= 2 && b <= 1) {
    const lane = hallLane(b === 1 ? goal.x : 1)
    points.push(CONCOURSE_IN, lane.bottom, lane.top)
    if (b === 0) points.push(DOOR_IN, DOOR_OUT)
  }
  if (b === 0 && a === 1) points.push(hallLane(from.x).top, DOOR_IN, DOOR_OUT)
  if (b === 3 && a !== 3) {
    const lane = laneOf(goal.x)
    points.push({ x: lane, z: PLATFORM.from + 2 }, { x: lane, z: goal.z })
  } else if (b === 3 && a === 3) {
    const lane = laneOf(goal.x)
    if (Math.abs(lane - from.x) > 0.5) points.push({ x: lane, z: from.z })
    points.push({ x: lane, z: goal.z })
  }
  points.push({ x: goal.x, z: goal.z })
  return points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 0.3)
}

/** The clear lane along an island, between its columns and its edge, on the side of a point. */
export function laneOf(x: number) {
  const centre = x < 0 ? PLATFORM.centres[0] : PLATFORM.centres[1]
  return centre + (x >= centre ? 1.9 : -1.9)
}

export const routeLength = (points: P[]) =>
  points.reduce((n, p, i) => (i === 0 ? 0 : n + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z)), 0)
