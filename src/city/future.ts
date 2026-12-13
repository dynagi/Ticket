// The parts of the city that belong to tomorrow: lanes in the sky, landmark mega-towers and the
// great ring. Plain numbers, worked out from the street plan like everything else.

import type { CategoryId } from '../data/categories'
import { AVENUES, CROSS } from './plan'

type P3 = [number, number, number]

/** One-way routes for flying cars, above the streets so that they never meet a building. */
export interface SkyLane {
  a: P3
  b: P3
  /** Metres a second. */
  speed: number
  /** Share of the traffic. */
  weight: number
}
export const SKY_LANES: SkyLane[] = []
const END = 400
// Avenues and cross streets fly at different heights, so their traffic passes over and under.
for (const x of AVENUES) {
  if (x === 0) continue
  for (const s of [1, -1])
    for (const [y, off, speed] of [[34, 3, 24], [44, 5.5, 34]])
      SKY_LANES.push({ a: [x + s * off, y, -s * END], b: [x + s * off, y, s * END], speed, weight: Math.abs(x) < 100 ? 1.2 : 0.8 })
}
for (const z of CROSS)
  for (const s of [1, -1])
    for (const [y, off, speed] of [[39, 3, 26], [52, 5.5, 38]]) SKY_LANES.push({ a: [s * END, y, z + s * off], b: [-s * END, y, z + s * off], speed, weight: 1 })

/** The great ring behind the palace. The lanes over AURA Avenue climb gently and fly through it. */
export const RING = { x: 0, z: -290, y: 92, radius: 66, tube: 8.5 }
const climb = (z: number) => RING.y - ((z - RING.z) / 620) * 46
for (const s of [1, -1])
  for (const [off, up, speed] of [[4, 0, 30], [8, 7, 42]]) {
    const north: P3 = [s * off, climb(-430) + up, -430]
    const south: P3 = [s * off, climb(330) + up, 330]
    SKY_LANES.push({ a: s > 0 ? north : south, b: s > 0 ? south : north, speed, weight: 2 })
  }

export type MegaKind = 'twist' | 'spire' | 'discs'
/** Towers far taller than the rest, standing round the edge of the city. `r` is the radius at the foot. */
export const MEGA: { kind: MegaKind; x: number; z: number; r: number; h: number; tint: string }[] = [
  { kind: 'twist', x: -120, z: -226, r: 15, h: 196, tint: '#3ee6d2' },
  { kind: 'twist', x: 120, z: -226, r: 15, h: 218, tint: '#b48cff' },
  { kind: 'spire', x: -236, z: -92, r: 15, h: 250, tint: '#4fa8ff' },
  { kind: 'discs', x: 222, z: -176, r: 17, h: 168, tint: '#ffb547' },
  { kind: 'discs', x: -232, z: 40, r: 16, h: 134, tint: '#ff5c7a' },
  { kind: 'spire', x: -206, z: -250, r: 12, h: 188, tint: '#ffb547' },
]

/** Ground the landmarks above need, with room to stand clear of their neighbours. */
export const takenByFuture = (x: number, z: number, half: number) =>
  MEGA.some((m) => Math.hypot(m.x - x, m.z - z) < m.r * 1.5 + half * 1.2) ||
  (Math.abs(x - RING.x) < RING.radius + RING.tube + half && Math.abs(z - RING.z) < RING.tube + 4 + half)
/** Buildings seen through the ring stay low, so that it frames the sky. */
export const inRingView = (x: number, z: number) => Math.abs(x) < 62 && z < -215 && z > -420

/** Where each landmark's hologram floats: its height, and how far forward of the hall's middle. */
export const HOLOGRAM: Record<CategoryId, [number, number]> = { flights: [27, -1.5], trains: [25, -1.5], movies: [37, -8], hotels: [24, 8], events: [27, -1.5], buses: [25, -1.5] }
