// The shape of the terminal, in metres. Pure: the 3D world builds from it, the walk collides with
// it, and the guided walk between counters is planned on it.

import type { Step } from '../journey'

/** The concourse: half its width, where the entrance doors are, where the gate end is, roof height. */
export const HALL = { half: 21, front: 34, back: -74, roof: 11.5 }

/** How close you have to be to a desk before you can use it. */
export const REACH = 4.6

export interface Desk {
  step: Step
  /** Centre of the desk. */
  x: number
  z: number
  /** Yaw of the side the visitor stands at: 0 faces down the hall towards the entrance. */
  facing: number
  width: number
  depth: number
  label: string
  /** Sign colour over the desk. */
  tint: string
}

const EAST = Math.PI / 2
const WEST = -Math.PI / 2

// The counters alternate across the hall, so walking the terminal weaves between them instead of
// marching down a corridor.
export const DESKS: Desk[] = [
  { step: 'ticket', x: -11.5, z: 16, facing: EAST, width: 11, depth: 2.2, label: 'Tickets', tint: '#4FA8FF' },
  { step: 'baggage', x: 11.5, z: 1, facing: WEST, width: 11, depth: 2.4, label: 'Baggage drop', tint: '#3EE6D2' },
  { step: 'food', x: -11.5, z: -15, facing: EAST, width: 12, depth: 2.4, label: 'Food court', tint: '#FFB547' },
  { step: 'coupons', x: 11.5, z: -29, facing: WEST, width: 9, depth: 2, label: 'Offers', tint: '#9B7BFF' },
  { step: 'payment', x: -11.5, z: -43, facing: EAST, width: 9, depth: 2, label: 'Payment', tint: '#ff9ec4' },
  { step: 'gate', x: 0, z: -64, facing: 0, width: 14, depth: 2, label: 'Gate', tint: '#ffd27a' },
]

export const deskFor = (step: Step) => DESKS.find((d) => d.step === step) ?? null

/** The way a desk faces, as a direction on the floor. */
export const normalOf = (d: Desk): [number, number] => [Math.sin(d.facing), Math.cos(d.facing)]

/** Where the visitor stands to use a desk. */
export function standAt(d: Desk): { x: number; z: number; angle: number } {
  const [nx, nz] = normalOf(d)
  return { x: d.x + nx * 3.1, z: d.z + nz * 3.1, angle: d.facing + Math.PI }
}

/** Where the journey begins: just inside the entrance doors, looking down the hall. */
export const ENTRANCE = { x: 0, z: 29, angle: Math.PI }

interface Box { x: number; z: number; halfX: number; halfZ: number }

/** Everything solid on the floor: the desks, and the planters either side of the walkway. */
export function obstacles(): Box[] {
  const boxes: Box[] = DESKS.map((d) => {
    const along = Math.abs(Math.cos(d.facing)) > 0.5
    return {
      x: d.x, z: d.z,
      halfX: (along ? d.width : d.depth) / 2,
      halfZ: (along ? d.depth : d.width) / 2,
    }
  })
  // Planters in two rows, either side of a clear central walkway.
  for (const z of [24, 8, -8, -22, -36, -50]) for (const x of [-7, 7]) boxes.push({ x, z, halfX: 1.4, halfZ: 1.4 })
  return boxes
}

/** Half the width of the visitor, so they do not clip into a desk's corner. */
const SHOULDER = 0.42

const inside = (b: Box, x: number, z: number) =>
  Math.abs(x - b.x) < b.halfX + SHOULDER && Math.abs(z - b.z) < b.halfZ + SHOULDER

/** Whether the visitor can stand here. */
export function standable(x: number, z: number, boxes = obstacles()) {
  if (Math.abs(x) > HALL.half - 0.8) return false
  if (z > HALL.front - 0.8 || z < HALL.back + 0.8) return false
  return !boxes.some((b) => inside(b, x, z))
}

/** The stretch other travellers walk: the length of the concourse, short of the gate itself. */
export const CROWD_RUN = { from: HALL.front - 4, to: HALL.back + 12 }

/**
 * The nearest lane to `x` that runs the length of the walk without meeting anything. Other
 * travellers walk these, so nobody is seen strolling through a planter or out the far side of a
 * check-in desk. Returns null if the hall has no clear lane at all, which it always does.
 */
export function clearLane(x: number, boxes = obstacles(), from = CROWD_RUN.from, to = CROWD_RUN.to): number | null {
  const runs = (lane: number) => {
    if (Math.abs(lane) > HALL.half - 0.8) return false
    // A pace at a time along the walk: a gap narrower than a stride is not a lane.
    for (let z = Math.min(from, to); z <= Math.max(from, to); z += 0.5) if (!standable(lane, z, boxes)) return false
    return true
  }
  if (runs(x)) return x
  for (let step = 0.2; step <= HALL.half; step += 0.2) {
    for (const lane of [x - step, x + step]) if (runs(lane)) return lane
  }
  return null
}

/**
 * Move by (dx, dz), sliding along whatever is in the way rather than stopping dead, so walking
 * into a desk at an angle carries you along its front.
 */
export function walk(x: number, z: number, dx: number, dz: number, boxes = obstacles()) {
  let nx = x
  let nz = z
  if (standable(x + dx, z, boxes)) nx = x + dx
  if (standable(nx, z + dz, boxes)) nz = z + dz
  else if (standable(x, z + dz, boxes)) [nx, nz] = [x, z + dz]
  return { x: nx, z: nz }
}

/** The desk the visitor is close enough to use, if any. */
export function deskNear(x: number, z: number): Step | null {
  let best: Step | null = null
  let close = REACH
  for (const d of DESKS) {
    const s = standAt(d)
    const away = Math.hypot(x - s.x, z - s.z)
    if (away < close) [best, close] = [d.step, away]
  }
  return best
}

/**
 * The guided walk from where you are to a desk: out to the middle of the hall, down it, then in
 * to the desk. Corners are kept off the furniture, so the camera never walks through a counter.
 */
export function routeTo(fromX: number, fromZ: number, step: Step): { x: number; z: number }[] {
  const desk = deskFor(step)
  if (!desk) return []
  const stand = standAt(desk)
  const lane = Math.abs(fromX) < 4.5 ? fromX : 0
  const points = [{ x: fromX, z: fromZ }]
  if (Math.abs(fromX) > 4.5) points.push({ x: lane, z: fromZ })
  points.push({ x: lane, z: stand.z })
  points.push({ x: stand.x, z: stand.z })
  // Drop any point that repeats the one before it, so the curve never sits still.
  return points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 0.4)
}

/** How long a route is, in metres. */
export const routeLength = (points: { x: number; z: number }[]) =>
  points.reduce((n, p, i) => (i === 0 ? 0 : n + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z)), 0)
