// The drive from the gate to the aircraft. Pure, so the bus, the camera riding in it and the test
// all follow the same line across the apron.

import { BUS_LANE, busStopAt, doorAt, shapeOf, standX, STAND_Z } from './apron'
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

/**
 * The corners of the drive out to a stand: along the terminal, across in front of the noses, then
 * down the aircraft's left side to the foot of the steps at its first door, clear of the wing.
 */
export function ridePath(stand: number, wide = true) {
  const x = standX(stand)
  const door = doorAt(stand, wide)
  const stop = busStopAt(stand, wide)
  const lane = Math.max(x + 9, door.x + 6)
  return [
    { x: BUS_STOP.x, z: BUS_STOP.z },
    { x: BUS_STOP.x, z: BUS_LANE },
    { x: lane, z: BUS_LANE },
    { x: lane, z: stop.z + 6 },
    { x: stop.x, z: stop.z },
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
export function busAt(t: number, stand: number, wide = true): Pose {
  return along(ridePath(stand, wide), eased(Math.max(0, Math.min(1, t))))
}

/**
 * The camera that follows the bus across the apron: behind it and above, with the aircraft it is
 * heading for kept in the frame. Third person, like the walk through the terminal.
 */
export function rideCamera(t: number, stand: number, wide = true): { pos: [number, number, number]; look: [number, number, number] } {
  const k = Math.max(0, Math.min(1, t))
  const now = busAt(k, stand, wide)
  // The way the bus is heading, judged over a stretch of the ride either side of now rather than
  // from the leg it is on: at a corner the leg turns at once, and a camera swung round with it
  // jumps fifteen metres in a frame. Judged over a stretch, it comes round the corner smoothly.
  const a = busAt(Math.max(0, k - 0.05), stand, wide)
  const b = busAt(Math.min(1, k + 0.05), stand, wide)
  const heading = Math.hypot(b.x - a.x, b.z - a.z) > 0.01 ? Math.atan2(b.x - a.x, b.z - a.z) : now.angle
  // Swing in from side-on at the start to straight behind by the time it parks, so the arrival
  // looks along the bus at the aircraft. The swing is to the side the bus turns towards along the
  // terminal, so the camera never has to cross from one side of the bus to the other.
  const path = ridePath(stand, wide)
  const toward = path[2].x >= path[0].x ? -1 : 1
  const swing = toward * (1 - k) * 0.7
  const behind = heading + Math.PI + swing
  // Never back through the terminal's glass, which the bus sets off right outside: where the
  // camera would cross it, it is turned round the bus — the shorter way — until it sits on the
  // glass's outer side instead, keeping its distance from the bus.
  let round = behind
  const glass = HALL.back - 4
  const room = (glass - now.z) / 11
  if (Math.cos(round) > room && room > -1 && room < 1) {
    const edge = Math.acos(room)
    const turns = Math.round(round / (2 * Math.PI)) * 2 * Math.PI
    const local = round - turns
    round = turns + (local >= 0 ? edge : -edge)
  }
  const px = now.x + Math.sin(round) * 11
  const pz = Math.min(glass, now.z + Math.cos(round) * 11)
  return {
    pos: [px, 5.4, pz],
    // Aimed past the bus, the way it is going.
    look: [b.x + Math.sin(heading) * 4, 2.1, b.z + Math.cos(heading) * 4],
  }
}

/** How long the closing shot holds on the aircraft after the bus has parked, in seconds. */
export const HERO_SECONDS = 4
/** How far through the ride the camera starts to leave the bus for the closing shot. */
const HERO_FROM = 0.7

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => x * x * (3 - 2 * x)

/**
 * The closing shot, `u` from 0 to 1: low on the apron, ahead of the wing and off the left side,
 * looking up at the aircraft as the camera drifts round towards its nose. It is the classic
 * picture of a jumbo on its stand. A lens a little longer than the ride's makes the aircraft loom.
 */
export function heroCamera(u: number, stand: number, wide = true) {
  const s = shapeOf(wide)
  const x = standX(stand)
  const k = clamp01(u)
  const centre = STAND_Z + s.length * 0.25
  const reach = s.length * 0.62
  // From a front three-quarter view round towards the nose.
  const a = 1.05 - 0.27 * k
  return {
    pos: [x + Math.sin(a) * reach, 2.4 + k * 0.8, centre + Math.cos(a) * reach] as [number, number, number],
    look: [x, s.floor + 0.6, STAND_Z + s.length * (0.12 - 0.08 * k)] as [number, number, number],
  }
}

/**
 * The camera for the whole ride, `seconds` since the bus pulled away: behind the bus at first,
 * then easing away from it into the closing shot as the bus makes its last turn, and holding there
 * for `HERO_SECONDS` after it parks. It returns the lens to use as well.
 */
export function filmCamera(seconds: number, stand: number, wide = true) {
  const k = clamp01(seconds / RIDE_SECONDS)
  const ride = rideCamera(k, stand, wide)
  const start = HERO_FROM * RIDE_SECONDS
  const hero = heroCamera((seconds - start) / (RIDE_SECONDS - start + HERO_SECONDS), stand, wide)
  const b = smooth(clamp01((k - HERO_FROM) / 0.2))
  const mix = (p: [number, number, number], q: [number, number, number]) => p.map((v, i) => v + (q[i] - v) * b) as [number, number, number]
  return { pos: mix(ride.pos, hero.pos), look: mix(ride.look, hero.look), fov: 66 + (50 - 66) * b }
}
