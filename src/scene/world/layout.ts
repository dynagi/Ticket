// Everything placed in the city, generated from the street plan so nothing overlaps.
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
/** Inside this distance from the plaza buildings are sandstone heritage blocks; beyond it, glass. */
export const HERITAGE_EDGE = 47

const rand = seededRandom(2024)
const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]

/** Sandstone tints for the heritage blocks, and glass tints for the towers. */
const STONE = ['#f0c79a', '#e6b485', '#f5d8b2', '#e2a77c', '#efcfa6', '#dcae86']
const GLASS = ['#c4d6ea', '#a9c4de', '#d5dde8', '#9fb8d4', '#b8d8dc', '#cfc9c0']
const SIGNS = ['#3EE6D2', '#FFB547', '#FF5C7A', '#4FA8FF', '#B48CFF', '#FF8A3D']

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
  /** Glass and steel rather than sandstone. */
  modern: boolean
  tint: string
  sign: string
  dome: boolean
}
export const LOTS: Lot[] = []

/**
 * Tallest a building here may be without hiding a shop or the plaza from the opening aerial view,
 * which looks in from the south-east.
 */
const VIEW: [number, number] = [0.3, 0.954]
const KEEP_VISIBLE: [number, number][] = [[0, 0], ...CATEGORIES.map((c) => [shopPose(c).position[0], shopPose(c).position[2]] as [number, number])]
function sightCap(x: number, z: number) {
  let cap = Infinity
  for (const [px, pz] of KEEP_VISIBLE) {
    const dx = x - px
    const dz = z - pz
    const towards = dx * VIEW[0] + dz * VIEW[1]
    const across = Math.abs(dx * VIEW[1] - dz * VIEW[0])
    if (towards > 3 && towards < 60 && across < 12) cap = Math.min(cap, Math.max(6.5, 6 + (towards - 6) * 0.45))
  }
  return cap
}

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
    const x = ox + dx * mid - face[0] * (LOT_DEPTH / 2)
    const z = oz + dz * mid - face[1] * (LOT_DEPTH / 2)
    const hx = Math.abs(dx) * (w / 2) + Math.abs(face[0]) * (LOT_DEPTH / 2)
    const hz = Math.abs(dz) * (w / 2) + Math.abs(face[1]) * (LOT_DEPTH / 2)
    const rect = rectAround(x, z, hx - 0.05, hz - 0.05)
    if (!isFree(rect)) {
      a += 1
      continue
    }
    const reach = Math.max(Math.abs(x), Math.abs(z))
    const modern = reach > HERITAGE_EDGE
    const floors = modern ? 3 + Math.floor(rand() * 4) : 2 + (rand() < 0.45 ? 1 : 0)
    const h = Math.min(floors * 3.4 + 0.6, sightCap(x, z) + 1)
    LOTS.push({
      x,
      z,
      rotY: Math.atan2(face[0], face[1]),
      w: w - 0.15,
      h,
      modern,
      tint: pick(modern ? GLASS : STONE),
      sign: pick(SIGNS),
      // Blocks around the plaza nearly all carry a dome, so the centre reads as the old city.
      dome: !modern && rand() < (reach < 26 ? 0.8 : 0.22),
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

// ------------------------------------------------------------------ Gates, palace and everything that fills the blocks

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

/** A building away from the streets: `stone` heritage houses inside, glass towers further out. */
export interface Block {
  x: number
  z: number
  w: number
  d: number
  h: number
  tint: string
  dome: boolean
}
export const HERITAGE: Block[] = []
export interface Tower extends Block {
  roof: 'garden' | 'helipad' | 'mast' | 'plain'
  /** Neon crown: cyan, saffron or none. */
  crown: 'cyan' | 'saffron' | null
  /** Beyond the gates: only ever seen from a distance. */
  outer: boolean
}
export const TOWERS: Tower[] = []
export const TREES: { position: Vec3; scale: number }[] = []

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t))

function addTower(x: number, z: number, w: number, d: number, h: number, outer: boolean) {
  const roll = rand()
  TOWERS.push({
    x,
    z,
    w,
    d,
    h,
    tint: pick(GLASS),
    dome: false,
    roof: h > 26 && roll < 0.3 ? 'mast' : roll < 0.5 ? 'garden' : roll < 0.6 && w > 10 ? 'helipad' : 'plain',
    crown: rand() < 0.34 ? (rand() < 0.65 ? 'cyan' : 'saffron') : null,
    outer,
  })
}

// Two-by-two plots first, so the outer blocks get full-size towers.
for (let x = -WALL + 9.5; x <= WALL - 9.5; x += 7) {
  for (let z = -WALL + 9.5; z <= WALL - 9.5; z += 7) {
    if (Math.max(Math.abs(x), Math.abs(z)) < HERITAGE_EDGE + 6) continue
    const r = rectAround(x, z, 6.8, 6.8)
    if (!isFree(r)) continue
    occupied.push(r)
    // Low in front of the aerial camera, tall behind the palace side.
    const back = (40 - z) / 130
    const h = mix(10, 38, back) * (0.65 + rand() * 0.5)
    addTower(x, z, 10 + rand() * 2.6, 10 + rand() * 2.6, Math.min(h, sightCap(x, z), 42), false)
  }
}

for (let x = -WALL + 6; x <= WALL - 6; x += 7) {
  for (let z = -WALL + 6; z <= WALL - 6; z += 7) {
    const r = rectAround(x, z, 3.3, 3.3)
    if (!isFree(r)) continue
    occupied.push(r)
    const modern = Math.max(Math.abs(x), Math.abs(z)) > HERITAGE_EDGE
    if (rand() < (modern ? 0.3 : 0.16)) {
      TREES.push({ position: [x, 0, z], scale: 1 + rand() * 0.5 })
      continue
    }
    if (modern) addTower(x, z, 6.2, 6.2, Math.min(mix(8, 24, (40 - z) / 130) * (0.7 + rand() * 0.5), sightCap(x, z)), false)
    else HERITAGE.push({ x, z, w: 6.4, d: 6.4, h: Math.min(rand() < 0.6 ? 7.4 : 10.8, sightCap(x, z) + 1), tint: pick(STONE), dome: rand() < 0.16 })
  }
}

/**
 * The new city beyond the gates. The aerial camera circles about 130 m out when dragged, so towers
 * stay well below it there; the real skyscrapers stand outside that circle, tallest to the north.
 */
for (let x = -264; x <= 264; x += 17) {
  for (let z = -264; z <= 264; z += 17) {
    const px = x + (rand() - 0.5) * 5
    const pz = z + (rand() - 0.5) * 5
    const dist = Math.hypot(px, pz)
    if (Math.max(Math.abs(px), Math.abs(pz)) < WALL + 14 || dist > 262) continue
    // Roads run on from each gate.
    if (Math.abs(px) < 16 || Math.abs(pz) < 16) continue
    if (rand() < (dist < 198 ? 0.22 : 0.4)) continue
    const north = Math.min(1, Math.max(0, (60 - pz) / 260))
    const h = dist < 198 ? mix(10, 30, north) * (0.6 + rand() * 0.5) : mix(20, 62, north * north + 0.08) * (0.5 + rand() * 0.5 + (rand() < 0.12 ? 0.45 : 0))
    addTower(px, pz, 8 + rand() * 5, 8 + rand() * 5, h, true)
  }
}

// ------------------------------------------------------------------ Street furniture and life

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

/** Street lamps along both kerbs, and round the plaza. `out` points from the pole over the street. */
export const LAMPS: { position: Vec3; out: [number, number] }[] = []
for (let i = 0; i < 8; i++) {
  const a = ((i + 0.5) / 8) * Math.PI * 2
  // Between the street mouths, just inside the plaza edge.
  LAMPS.push({ position: [Math.sin(a) * 13, 0, Math.cos(a) * 13], out: [-Math.sin(a), -Math.cos(a)] })
}
for (const street of Object.keys(STREETS) as StreetId[]) {
  const { dir, perp } = streetFrame(street)
  for (let along = 20, i = 0; along < STREETS[street].length - 2; along += 10, i++) {
    const side = i % 2 ? 1 : -1
    // Leave shop fronts and lane crossings open.
    if (Math.abs(along - RING_LANE) < 4) continue
    if (CATEGORIES.some((c) => c.street === street && c.side === side && Math.abs(c.along - along) < 7)) continue
    const lat = side * (STREET_HALF - 0.35)
    LAMPS.push({
      position: [dir[0] * along + perp[0] * lat, 0, dir[1] * along + perp[1] * lat],
      out: [-perp[0] * side, -perp[1] * side],
    })
  }
}

// ------------------------------------------------------------------ Sky-rail

/** The rail loop runs above the side lanes: a square with rounded corners. */
export const RAIL = { half: RING_LANE, corner: 9, height: 13.2 }
const RAIL_STRAIGHT = (RAIL.half - RAIL.corner) * 2
const RAIL_ARC = (Math.PI / 2) * RAIL.corner
export const RAIL_LENGTH = 4 * (RAIL_STRAIGHT + RAIL_ARC)

/** Point on the loop at distance s, written into `out`. yaw is the direction of travel (0 = +z). */
export function railAt(s: number, out: { x: number; z: number; yaw: number }) {
  const leg = RAIL_STRAIGHT + RAIL_ARC
  const u = ((s % RAIL_LENGTH) + RAIL_LENGTH) % RAIL_LENGTH
  const side = Math.floor(u / leg)
  const v = u - side * leg
  const inner = RAIL.half - RAIL.corner
  // Solve on the east side (travelling +z), then rotate by quarter turns.
  let x = RAIL.half
  let z = v - inner
  let yaw = 0
  if (v > RAIL_STRAIGHT) {
    const a = (v - RAIL_STRAIGHT) / RAIL.corner
    x = inner + Math.cos(a) * RAIL.corner
    z = inner + Math.sin(a) * RAIL.corner
    yaw = -a
  }
  const c = side === 0 ? 1 : side === 2 ? -1 : 0
  const n = side === 1 ? 1 : side === 3 ? -1 : 0
  out.x = x * c - z * n
  out.z = x * n + z * c
  out.yaw = yaw - (side * Math.PI) / 2
  return out
}

/** Pillar pairs straddle the lane, so the walking path runs between their legs. */
export const RAIL_PILLARS: Placement[] = []
for (const u of [-31, -20, -9.5, 9.5, 20, 31]) {
  for (const s of [1, -1]) {
    RAIL_PILLARS.push({ position: [s * RAIL.half, 0, u], rotationY: 0 }, { position: [u, 0, s * RAIL.half], rotationY: Math.PI / 2 })
  }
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
]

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

