// Everything placed in the bazaar, generated from the street plan so nothing overlaps.
// Coordinates: x east, z south, metres. The chowk (with the fountain) is at the origin.

import {
  CATEGORIES,
  FLAGSHIP,
  STREET_HALF,
  STREETS,
  shopLocalToWorld,
  shopPose,
  streetFrame,
  type StreetId,
  type Vec3,
} from '../../data/categories'
import { RING_LANE } from '../../navigation/graph'
import { seededRandom } from '../utils'

export const WALL = 92
export const CHOWK = 14
export const LANE_HALF = 2.5
export const LOT_DEPTH = 8
export const PALACE_Z = -84
export const MAST_TOP: Vec3 = [0, 10.6, 0]

const rand = seededRandom(2024)
const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]

/** Facade tints: Jaipur pink, ochre, Jodhpur blue, cream, terracotta. */
const FACADE = ['#e8a38c', '#e39a7d', '#f0c48a', '#e9b872', '#8fb3d9', '#9fc0e0', '#f3dcc0', '#d98a6c', '#efc9a8']
const AWNING = ['#c0262d', '#ee7b22', '#1f7a7a', '#f2a922', '#7b2d8b', '#2e5aa8', '#2e8b57', '#c2185b']

interface Rect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}
const occupied: Rect[] = []
const rectAround = (x: number, z: number, hx: number, hz: number): Rect => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz })
const overlaps = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ
const isFree = (r: Rect) => !occupied.some((o) => overlaps(o, r))

// ------------------------------------------------------------------ Shop lots along streets and lanes

export interface Lot {
  x: number
  z: number
  rotY: number
  w: number
  h: number
  floors: number
  facade: string
  awning: string
  jharokha: boolean
  tank: boolean
  dome: boolean
}
export const LOTS: Lot[] = []

/** Fill a straight frontage with lots. Origin/dir describe the frontage line; `face` points to the street. */
function frontage(ox: number, oz: number, dx: number, dz: number, from: number, to: number, face: [number, number], skip: [number, number][]) {
  let a = from
  while (to - a >= 4.5) {
    const blocked = skip.find(([s, e]) => a < e && a + 4.5 > s)
    if (blocked) {
      a = blocked[1] + 0.3
      continue
    }
    const nextSkip = skip.filter(([s]) => s > a).sort((p, q) => p[0] - q[0])[0]
    const limit = Math.min(to, nextSkip ? nextSkip[0] : Infinity)
    let w = 5 + rand() * 2.5
    if (limit - a - w < 4.5) w = limit - a
    if (w < 4.5) {
      a = limit + 0.01
      continue
    }
    const mid = a + w / 2
    const floors = 2 + (rand() < 0.45 ? 1 : 0)
    const x = ox + dx * mid - face[0] * (LOT_DEPTH / 2)
    const z = oz + dz * mid - face[1] * (LOT_DEPTH / 2)
    const hx = Math.abs(dx) * (w / 2) + Math.abs(face[0]) * (LOT_DEPTH / 2)
    const hz = Math.abs(dz) * (w / 2) + Math.abs(face[1]) * (LOT_DEPTH / 2)
    const rect = rectAround(x, z, hx - 0.05, hz - 0.05)
    if (!isFree(rect)) {
      a += 1
      continue
    }
    LOTS.push({
      x,
      z,
      rotY: Math.atan2(face[0], face[1]),
      w: w - 0.15,
      floors,
      h: floors * 3.4 + 0.6,
      facade: pick(FACADE),
      awning: pick(AWNING),
      jharokha: rand() < 0.5,
      tank: rand() < 0.15,
      dome: rand() < 0.18,
    })
    occupied.push(rect)
    a += w
  }
}

// Flagship footprints first.
export const FLAGSHIP_RECTS = CATEGORIES.map((c) => {
  const [x, , z] = shopPose(c).position
  const r = Math.abs(Math.sin(shopPose(c).rotationY)) > 0.5
    ? rectAround(x, z, FLAGSHIP.depth / 2 + 0.3, FLAGSHIP.width / 2 + 0.3)
    : rectAround(x, z, FLAGSHIP.width / 2 + 0.3, FLAGSHIP.depth / 2 + 0.3)
  occupied.push(r)
  return r
})

// Main streets, both sides; gap where the ring lane crosses at 40 m.
for (const street of Object.keys(STREETS) as StreetId[]) {
  const { dir, perp } = streetFrame(street)
  const length = STREETS[street].length
  for (const side of [1, -1] as const) {
    const ox = perp[0] * side * STREET_HALF
    const oz = perp[1] * side * STREET_HALF
    const face: [number, number] = [-perp[0] * side, -perp[1] * side]
    const skip: [number, number][] = [[RING_LANE - LANE_HALF - 0.2, RING_LANE + LANE_HALF + 0.2]]
    for (const c of CATEGORIES) if (c.street === street && c.side === side) skip.push([c.along - FLAGSHIP.width / 2 - 0.3, c.along + FLAGSHIP.width / 2 + 0.3])
    frontage(ox, oz, dir[0], dir[1], CHOWK + 1, length - 1, face, skip)
  }
}

// Ring lanes: each quadrant has a north–south arm and an east–west arm.
for (const [sx, sz] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
  // Arm along z at x = sx*40.
  for (const side of [1, -1]) {
    const ox = sx * RING_LANE + side * LANE_HALF
    const face: [number, number] = [-side, 0]
    frontage(ox, 0, 0, sz, STREET_HALF + LOT_DEPTH + 0.6, RING_LANE - LANE_HALF - (side * sx < 0 ? LOT_DEPTH + 0.4 : 0), face, [])
  }
  // Arm along x at z = sz*40.
  for (const side of [1, -1]) {
    const oz = sz * RING_LANE + side * LANE_HALF
    const face: [number, number] = [0, -side]
    frontage(0, oz, sx, 0, STREET_HALF + LOT_DEPTH + 0.6, RING_LANE - LANE_HALF - (side * sz < 0 ? LOT_DEPTH + 0.4 : 0), face, [])
  }
}

// ------------------------------------------------------------------ Gates, palace and the havelis that fill every block

export const GATES: { position: Vec3; rotationY: number }[] = [
  { position: [0, 0, WALL], rotationY: Math.PI },
  { position: [WALL, 0, 0], rotationY: -Math.PI / 2 },
  { position: [-WALL, 0, 0], rotationY: Math.PI / 2 },
]

// Keep streets, lanes, chowk, palace and gates clear of havelis.
occupied.push(rectAround(0, 0, CHOWK + 1, CHOWK + 1))
occupied.push({ minX: -STREET_HALF, maxX: STREET_HALF, minZ: -WALL, maxZ: WALL })
occupied.push({ minX: -WALL, maxX: WALL, minZ: -STREET_HALF, maxZ: STREET_HALF })
for (const s of [1, -1]) {
  occupied.push({ minX: s * RING_LANE - LANE_HALF, maxX: s * RING_LANE + LANE_HALF, minZ: -RING_LANE, maxZ: RING_LANE })
  occupied.push({ minX: -RING_LANE, maxX: RING_LANE, minZ: s * RING_LANE - LANE_HALF, maxZ: s * RING_LANE + LANE_HALF })
}
occupied.push({ minX: -32, maxX: 32, minZ: PALACE_Z - 8, maxZ: PALACE_Z + 9 })
for (const g of GATES) occupied.push(rectAround(g.position[0], g.position[2], 12, 12))

export interface Haveli {
  x: number
  z: number
  w: number
  d: number
  h: number
  facade: string
  dome: boolean
  tank: boolean
}
export const HAVELIS: Haveli[] = []
export const TREES: { position: Vec3; scale: number }[] = []

for (let x = -WALL + 6; x <= WALL - 6; x += 7) {
  for (let z = -WALL + 6; z <= WALL - 6; z += 7) {
    const r = rectAround(x, z, 3.3, 3.3)
    if (!isFree(r)) continue
    occupied.push(r)
    if (rand() < 0.12) {
      TREES.push({ position: [x, 0, z], scale: 1 + rand() * 0.5 })
      continue
    }
    HAVELIS.push({
      x,
      z,
      w: 6.4,
      d: 6.4,
      h: rand() < 0.6 ? 6.4 : 9.6,
      facade: pick(FACADE),
      dome: rand() < 0.14,
      tank: rand() < 0.12,
    })
  }
}

// ------------------------------------------------------------------ Street furniture and life

const rad = (d: number) => (d * Math.PI) / 180

export interface Placement {
  position: Vec3
  rotationY: number
}

/** Market stalls: in the chowk corners and along the street edges, facing the walkway. */
export const STALLS: Placement[] = []
for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  STALLS.push({ position: [sx * 10.5, 0, sz * 10.5], rotationY: Math.atan2(-sx, -sz) })
}
for (const street of Object.keys(STREETS) as StreetId[]) {
  const { dir, perp } = streetFrame(street)
  ;[22, 48, 70].forEach((along, i) => {
    if (along > STREETS[street].length - 4) return
    const side = i % 2 ? 1 : -1
    if (CATEGORIES.some((c) => c.street === street && c.side === side && Math.abs(c.along - along) < 9)) return
    const lateral = side * 3.7
    STALLS.push({
      position: [dir[0] * along + perp[0] * lateral, 0, dir[1] * along + perp[1] * lateral],
      rotationY: Math.atan2(-perp[0] * side, -perp[1] * side),
    })
  })
}

/** Hanging lanterns: one at every shop front, three under each flagship arcade, and poles at the street mouths. */
export const LANTERNS: Vec3[] = []
for (const lot of LOTS) {
  const fx = Math.sin(lot.rotY)
  const fz = Math.cos(lot.rotY)
  LANTERNS.push([lot.x + fx * (LOT_DEPTH / 2 + 0.5), 3.5, lot.z + fz * (LOT_DEPTH / 2 + 0.5)])
}
for (const c of CATEGORIES) for (const x of [-3.9, 0, 3.9]) LANTERNS.push(shopLocalToWorld(c, [x, 4.6, FLAGSHIP.front - 0.1]))

export const LANTERN_POLES: Vec3[] = []
for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  LANTERN_POLES.push([sx * 6.4, 0, sz * 14.6], [sx * 14.6, 0, sz * 6.4])
}

export interface FlagSpec {
  top: Vec3
  pole: number
  color: string
  scale: number
}
export const FLAGS: FlagSpec[] = [
  ...CATEGORIES.flatMap((c) =>
    [-5.3, 5.3].map((x) => ({ top: shopLocalToWorld(c, [x, FLAGSHIP.roof + 2.6, -4.6]), pole: 2.6, color: c.color, scale: 1.1 })),
  ),
  { top: [0, 26.2, PALACE_Z + 0.5], pole: 2.2, color: '#c0262d', scale: 2.2 },
  { top: [-23, 22.6, PALACE_Z], pole: 1.9, color: '#ee7b22', scale: 1.7 },
  { top: [23, 22.6, PALACE_Z], pole: 1.9, color: '#ee7b22', scale: 1.7 },
  { top: [-12.5, 17.8, PALACE_Z], pole: 1.7, color: '#f2a922', scale: 1.4 },
  { top: [12.5, 17.8, PALACE_Z], pole: 1.7, color: '#f2a922', scale: 1.4 },
  { top: [0, 11.7, 0], pole: 0, color: '#c0262d', scale: 1.6 },
  ...HAVELIS.filter(() => rand() < 0.06).map((h) => ({ top: [h.x + 2.5, h.h + 2.4, h.z - 2.5] as Vec3, pole: 2.4, color: pick(AWNING), scale: 0.9 })),
]

/** Pennant strings: radiating from the mast over the chowk, and zig-zagging across every street. */
export const BUNTING: [Vec3, Vec3][] = []
for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  BUNTING.push([MAST_TOP, [sx * STREET_HALF, 6.6, sz * (CHOWK + 1)]], [MAST_TOP, [sx * (CHOWK + 1), 6.6, sz * STREET_HALF]])
}
for (const street of Object.keys(STREETS) as StreetId[]) {
  const { dir, perp } = streetFrame(street)
  for (let along = 18; along < STREETS[street].length - 6; along += 10) {
    const a: Vec3 = [dir[0] * along + perp[0] * STREET_HALF, 6.6, dir[1] * along + perp[1] * STREET_HALF]
    const b: Vec3 = [dir[0] * (along + 5) - perp[0] * STREET_HALF, 6.6, dir[1] * (along + 5) - perp[1] * STREET_HALF]
    BUNTING.push([a, b])
  }
}

/** Walking routes for the crowd. */
export type CrowdPath =
  | { kind: 'line'; a: [number, number]; b: [number, number] }
  | { kind: 'circle'; r: number }
export const CROWD_PATHS: CrowdPath[] = []
for (let i = 0; i < 4; i++) CROWD_PATHS.push({ kind: 'circle', r: 5 + i * 1.4 })
for (const street of Object.keys(STREETS) as StreetId[]) {
  const { dir, perp } = streetFrame(street)
  for (const lateral of [-2.8, -1.2, 1.4, 2.9]) {
    const L = STREETS[street].length - 3
    CROWD_PATHS.push({
      kind: 'line',
      a: [dir[0] * CHOWK + perp[0] * lateral, dir[1] * CHOWK + perp[1] * lateral],
      b: [dir[0] * L + perp[0] * lateral, dir[1] * L + perp[1] * lateral],
    })
  }
}
for (const [sx, sz] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
  CROWD_PATHS.push({ kind: 'line', a: [sx * RING_LANE + 0.8, sz * 6], b: [sx * RING_LANE + 0.8, sz * RING_LANE] })
  CROWD_PATHS.push({ kind: 'line', a: [sx * 6, sz * RING_LANE - 0.8], b: [sx * RING_LANE, sz * RING_LANE - 0.8] })
}

// Trees also line the open ground in front of each gate.
for (const g of GATES) {
  const [gx, , gz] = g.position
  const inward = [-Math.sign(gx), -Math.sign(gz)]
  for (const off of [-9, 9]) {
    const across = [inward[1], inward[0]]
    TREES.push({ position: [gx + inward[0] * 12 + across[0] * off, 0, gz + inward[1] * 12 + across[1] * off], scale: 1.3 })
  }
}

export { rad }
