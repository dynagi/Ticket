// The drive from the gate to the aircraft. Pure, so the bus, the camera riding in it and the test
// all follow the same line across the apron.

import { APRON_FROM, STANDS, STAND_Z } from './airfield'
import { HALL } from './terminal'

/** How long the ride takes, in seconds. */
export const RIDE_SECONDS = 16
/** How long the bus takes to pull in at the gate before the doors open. */
export const ARRIVE_SECONDS = 6

export interface Pose {
  x: number
  z: number
  /** Which way the bus is pointing, in radians; 0 faces +z, towards the terminal. */
  angle: number
}

/** Where the bus waits at the gate, nose along the terminal's face. */
export const BUS_STOP: Pose = { x: 2, z: HALL.back - 7, angle: -Math.PI / 2 }

/** Where it comes in from, off to the side of the terminal. */
const BUS_START: Pose = { x: 64, z: HALL.back - 7, angle: -Math.PI / 2 }

/** The corners of the drive out to a stand: along the terminal, then down the lead-in line. */
export function ridePath(stand: number) {
  const x = STANDS[Math.max(0, Math.min(STANDS.length - 1, stand - 1))]
  return [
    { x: BUS_STOP.x, z: BUS_STOP.z },
    { x: BUS_STOP.x, z: APRON_FROM - 14 },
    { x: x + 9, z: APRON_FROM - 14 },
    { x: x + 9, z: STAND_Z - 6 },
    // Alongside the aircraft's left side, where the steps are.
    { x: x + 4.2, z: STAND_Z - 6 },
  ]
}

const lengths = (points: { x: number; z: number }[]) => {
  const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z))
  return { legs, total: legs.reduce((n, l) => n + l, 0) }
}

/** Where along a path you are, a fraction `t` of the way through it. */
function along(points: { x: number; z: number }[], t: number): Pose {
  const { legs, total } = lengths(points)
  let want = Math.max(0, Math.min(1, t)) * total
  for (let i = 0; i < legs.length; i++) {
    if (want > legs[i] && i < legs.length - 1) {
      want -= legs[i]
      continue
    }
    const k = legs[i] === 0 ? 0 : Math.min(1, want / legs[i])
    const a = points[i]
    const b = points[i + 1]
    return {
      x: a.x + (b.x - a.x) * k,
      z: a.z + (b.z - a.z) * k,
      angle: Math.atan2(b.x - a.x, b.z - a.z),
    }
  }
  const last = points[points.length - 1]
  return { ...last, angle: BUS_STOP.angle }
}

/** Slow away from the kerb and slow into the stand, rather than starting and stopping dead. */
const eased = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** The bus pulling in to the gate, `t` from 0 to 1. */
export function arriveAt(t: number): Pose {
  const k = eased(Math.max(0, Math.min(1, t)))
  return {
    x: BUS_START.x + (BUS_STOP.x - BUS_START.x) * k,
    z: BUS_START.z + (BUS_STOP.z - BUS_START.z) * k,
    angle: BUS_STOP.angle,
  }
}

/** The bus on its way to the aircraft, `t` from 0 to 1. */
export function busAt(t: number, stand: number): Pose {
  return along(ridePath(stand), eased(Math.max(0, Math.min(1, t))))
}

/**
 * The camera that follows the bus across the apron: behind it and above, with the aircraft it is
 * heading for kept in the frame. Third person, like the walk through the terminal.
 */
export function rideCamera(t: number, stand: number): { pos: [number, number, number]; look: [number, number, number] } {
  const now = busAt(t, stand)
  const ahead = busAt(Math.min(1, t + 0.05), stand)
  // Swing in from side-on at the start to straight behind by the time it parks, so the arrival
  // looks along the bus at the aircraft.
  const swing = (1 - Math.min(1, Math.max(0, t))) * 0.7
  const behind = now.angle + Math.PI + swing
  return {
    pos: [now.x + Math.sin(behind) * 11, 5.4, now.z + Math.cos(behind) * 11],
    // Aimed past the bus at the stand it is making for.
    look: [ahead.x + Math.sin(now.angle) * 4, 2.1, ahead.z + Math.cos(now.angle) * 4],
  }
}
