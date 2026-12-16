import type * as THREE from 'three'

// The ride from one city to the next through a tube of light. Written by the camera rig in
// CityWorld, read by the tube, the riders in it and the island.

/** Seconds diving into the tube, and coming out of it at the new city. */
export const OUT = 0.6
export const IN = 0.9

/** Seconds inside the tube: a neighbour is the shortest ride, a city further off takes longer. */
export const tubeTime = (steps: number) => Math.min(3.4, 2.2 + 0.3 * Math.max(0, Math.abs(steps) - 1))
/** The whole ride, from leaving one city to standing at the next. */
export const rideTime = (steps: number) => OUT + tubeTime(steps) + IN

/** The shortest number of places from one city to another in a list that wraps round; negative goes back. */
export function stepsBetween(from: number, to: number, n: number) {
  if (n < 1) return 0
  let d = (((to - from) % n) + n) % n
  if (d > n / 2) d -= n
  return d
}

/** The tube for one ride: its centre line, and a steady frame along it for placing things on the walls. */
export interface TubePath {
  curve: THREE.CatmullRomCurve3
  length: number
  /** Samples along the tube: point, tangent and two sideways directions. */
  at: THREE.Vector3[]
  along: THREE.Vector3[]
  side: THREE.Vector3[]
  lift: THREE.Vector3[]
}

export type Phase = 'idle' | 'out' | 'tube' | 'in'

export const ride = {
  phase: 'idle' as Phase,
  /** Counts rides, so everything in the tube knows a new one has begun. */
  id: 0,
  /** Seconds into the phase. */
  t: 0,
  /** How far through the tube the camera is, 0 to 1. */
  u: 0,
  /** Where the ride is going; it can change on the way. */
  to: 0,
  steps: 1,
  /** Seconds inside the tube on this ride. */
  time: 2.2,
  tube: null as TubePath | null,
}

/** Smooth 0 to 1 between a and b. */
export const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
