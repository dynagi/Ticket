// Everything that stands in the city, generated once from the street plan so that nothing overlaps.

import { CATEGORIES, FLAGSHIP, shopLocalToWorld, shopPose, type CategoryId, type Vec3 } from '../data/categories'
import { inRingView, takenByFuture } from './future'
import { seededRandom } from './random'
import {
  AERIAL, AVENUES, CIRCLE, CROSS, districtAt, LANE_HALF, LANES, LINE, PALACE_Z, pavementX, PLAZA, SIGNAL, type DistrictId,
} from './plan'

const rand = seededRandom(2031)
const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
const between = (a: number, b: number) => a + rand() * (b - a)

// ------------------------------------------------------------------ Who is standing where

interface Rect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}
const rect = (x: number, z: number, hx: number, hz: number): Rect => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz })

/** Rectangles kept in a coarse grid, so testing one spot only looks at its neighbours. */
class Plot {
  private cells = new Map<string, Rect[]>()
  add(r: Rect) {
    for (let i = Math.floor(r.minX / 20); i <= Math.floor(r.maxX / 20); i++)
      for (let j = Math.floor(r.minZ / 20); j <= Math.floor(r.maxZ / 20); j++) {
        const key = `${i},${j}`
        const list = this.cells.get(key)
        if (list) list.push(r)
        else this.cells.set(key, [r])
      }
  }
  hits(r: Rect) {
    for (let i = Math.floor(r.minX / 20); i <= Math.floor(r.maxX / 20); i++)
      for (let j = Math.floor(r.minZ / 20); j <= Math.floor(r.maxZ / 20); j++)
        for (const o of this.cells.get(`${i},${j}`) ?? []) if (o.minX < r.maxX && o.maxX > r.minX && o.minZ < r.maxZ && o.maxZ > r.minZ) return true
    return false
  }
}
/** Taken ground while building; `solid` is only what you would bump into. */
const taken = new Plot()
const solid = new Plot()

const FAR = 420
for (const x of AVENUES) taken.add({ minX: x - LINE, maxX: x + LINE, minZ: x === 0 ? -150 : -FAR, maxZ: FAR })
for (const z of CROSS) taken.add({ minX: -FAR, maxX: FAR, minZ: z - LINE, maxZ: z + LINE })
taken.add({ minX: -190, maxX: 175, minZ: -LINE, maxZ: LINE })
taken.add(rect(0, 0, PLAZA.clearX, PLAZA.clearZ))
for (const l of LANES) taken.add({ minX: l.x - LANE_HALF, maxX: l.x + LANE_HALF, minZ: l.from, maxZ: l.to })
// The palace, its green, and the airport with its runway.
taken.add({ minX: -46, maxX: 46, minZ: PALACE_Z - 14, maxZ: -138 })
taken.add({ minX: 170, maxX: 330, minZ: -118, maxZ: 118 })
solid.add(rect(0, PALACE_Z, 31, 7))
for (const c of CATEGORIES) {
  const [a, , b] = shopLocalToWorld(c, [-c.site.half, 0, FLAGSHIP.front])
  const [d, , e] = shopLocalToWorld(c, [c.site.half, 0, -c.site.back])
  const site = { minX: Math.min(a, d), maxX: Math.max(a, d), minZ: Math.min(b, e), maxZ: Math.max(b, e) }
  // The forecourt belongs to the landmark too.
  taken.add(c.facing === 0 ? { ...site, maxZ: site.maxZ + 6 } : site)
  solid.add(site)
}

/** Can a person stand here? */
export const isOpen = (x: number, z: number, room = 0.5) => !solid.hits(rect(x, z, room, room))
/** Is there a clear line of sight along the ground between two points? */
export function inSight(ax: number, az: number, bx: number, bz: number) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4)
  for (let k = 1; k < n; k++) if (solid.hits(rect(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, 0.1, 0.1))) return false
  return true
}

// ------------------------------------------------------------------ Buildings

export type Style = 'glass' | 'fins' | 'brick' | 'stone' | 'homes' | 'round'
export interface Building {
  x: number
  z: number
  /** Which way the front faces. `w` runs along the front, `d` back from it. */
  rotY: number
  w: number
  d: number
  h: number
  style: Style
  tint: string
  /** Has shop windows and a name over them at street level. */
  shop: boolean
  sign: string
  roof: 'plain' | 'garden' | 'solar' | 'tank' | 'helipad' | 'mast' | 'dome' | 'board'
  crown: 'cyan' | 'saffron' | 'violet' | null
  district: DistrictId
  /** Past the last street: only ever seen from a distance. */
  far: boolean
}
export const BUILDINGS: Building[] = []

const TINT: Record<Style, string[]> = {
  glass: ['#c4d6ea', '#a9c4de', '#d5dde8', '#9fb8d4', '#b8d8dc', '#b7b4d8'],
  fins: ['#e4e8ee', '#cfd6e2', '#d9cfc0', '#b9c7d8', '#c9c0dc'],
  brick: ['#c98a66', '#b5714f', '#d8b08a', '#a8604a', '#cdb79c', '#8f6a5a'],
  stone: ['#f0c79a', '#e6b485', '#f5d8b2', '#e2a77c', '#efcfa6', '#dcae86'],
  homes: ['#f1e6d4', '#e7cdb4', '#d7dde0', '#eed9a8', '#cfe0da', '#e6c3b4'],
  round: ['#bcd3ea', '#cfd8ea', '#b8d8dc'],
}
const NEON = ['#3EE6D2', '#FFB547', '#FF5C7A', '#4FA8FF', '#B48CFF', '#FF8A3D']

/** What gets built in each district: styles (repeats make one likelier), heights, and widths of plots. */
const MIX: Record<DistrictId, { styles: Style[]; h: [number, number]; w: [number, number]; screens: number }> = {
  centre: { styles: ['glass', 'fins', 'brick', 'glass', 'fins'], h: [26, 58], w: [11, 17], screens: 0.95 },
  show: { styles: ['brick', 'fins', 'glass', 'brick', 'round'], h: [13, 34], w: [8, 14], screens: 0.55 },
  transit: { styles: ['glass', 'homes', 'fins', 'brick'], h: [11, 27], w: [9, 15], screens: 0.3 },
  royal: { styles: ['stone', 'glass', 'fins', 'stone', 'round'], h: [17, 46], w: [10, 16], screens: 0.25 },
  bazaar: { styles: ['stone', 'stone', 'stone', 'brick', 'homes'], h: [7, 13], w: [6, 9.5], screens: 0.16 },
  business: { styles: ['glass', 'fins', 'glass', 'round', 'fins'], h: [30, 74], w: [12, 18], screens: 0.3 },
  homes: { styles: ['homes', 'homes', 'brick', 'glass'], h: [9, 24], w: [10, 15], screens: 0 },
}

/** Tallest a building here may be without hiding the plaza or a shop front from the opening view. */
const EYE: Vec3 = [AERIAL.wide.target[0] + AERIAL.wide.offset[0], AERIAL.wide.target[1] + AERIAL.wide.offset[1], AERIAL.wide.target[2] + AERIAL.wide.offset[2]]
const KEEP_IN_VIEW: Vec3[] = [[0, 2, 4], [0, 2, 18], ...CATEGORIES.map((c): Vec3 => [c.at[0], 5, c.at[1] + (c.facing === 0 ? 6 : 0)])]
export function sightCap(x: number, z: number, room = 10) {
  let cap = Infinity
  for (const [px, py, pz] of KEEP_IN_VIEW) {
    const dx = EYE[0] - px
    const dz = EYE[2] - pz
    const len = Math.hypot(dx, dz)
    const along = ((x - px) * dx + (z - pz) * dz) / len
    const across = Math.abs((x - px) * dz - (z - pz) * dx) / len
    if (along > 5 && along < len && across < room) cap = Math.min(cap, Math.max(6.5, py + ((along - 7) / len) * (EYE[1] - py)))
  }
  return cap
}

function roofFor(style: Style, h: number, w: number): Building['roof'] {
  const r = rand()
  if (style === 'stone') return r < 0.55 ? 'dome' : r < 0.75 ? 'solar' : 'garden'
  if (style === 'brick') return r < 0.5 ? 'tank' : r < 0.7 ? 'garden' : 'plain'
  if (style === 'homes') return r < 0.35 ? 'garden' : r < 0.6 ? 'solar' : r < 0.8 ? 'tank' : 'plain'
  if (h > 34 && r < 0.45) return 'mast'
  if (r < 0.6 && w > 11 && h > 24) return 'helipad'
  return r < 0.8 ? 'garden' : 'plain'
}

function build(b: Omit<Building, 'tint' | 'sign' | 'roof' | 'crown'> & Partial<Building>) {
  const tall = b.h > 20
  BUILDINGS.push({
    tint: pick(TINT[b.style]),
    sign: pick(NEON),
    roof: roofFor(b.style, b.h, b.w),
    crown: b.style !== 'stone' && rand() < (tall ? 0.5 : 0.22) ? pick(['cyan', 'cyan', 'saffron', 'violet'] as const) : null,
    ...b,
  })
  const turned = Math.abs(Math.sin(b.rotY)) > 0.5
  const r = rect(b.x, b.z, (turned ? b.d : b.w) / 2, (turned ? b.w : b.d) / 2)
  taken.add(r)
  if (!b.far) solid.add(r)
}

// The four towers round the plaza come first: they carry the biggest screens in the city.
export const ICONS = [
  { x: -23, z: -47, w: 22, d: 13.6, h: 64, south: false },
  { x: 23, z: -47, w: 22, d: 13.6, h: 78, south: false },
  { x: -23, z: 47, w: 22, d: 13.6, h: 17, south: true },
  { x: 23, z: 47, w: 22, d: 13.6, h: 15, south: true },
]
for (const t of ICONS)
  build({ x: t.x, z: t.z, rotY: t.south ? 0 : Math.PI, w: t.w, d: t.d, h: t.h, style: 'glass', tint: '#8ea6c8', shop: true, district: 'centre', far: false, roof: t.south ? 'garden' : 'mast', crown: t.x < 0 ? 'violet' : 'cyan' })

// The hotel's own tower stands behind its palace front.
{
  const { at } = CATEGORIES.find((c) => c.id === 'hotels')!
  build({ x: at[0], z: at[1] - 13, rotY: 0, w: 31, d: 12, h: 60, style: 'homes', tint: '#fff0d6', shop: false, district: 'royal', far: false, roof: 'helipad', crown: 'saffron' })
}

const DEPTH = 12
/** Fills one straight frontage with buildings. The line runs from (ox, oz) along (dx, dz); `face` points at the street. */
function frontage(ox: number, oz: number, dx: number, dz: number, length: number, face: [number, number], depth = DEPTH) {
  let a = 0
  while (length - a >= 6) {
    const at = (v: number): [number, number] => [ox + dx * v, oz + dz * v]
    const [cx, cz] = at(Math.min(a + 5, length))
    const district = districtAt(cx, cz)
    const m = MIX[district]
    let w = between(...m.w)
    if (length - a - w < 6) w = length - a
    w = Math.min(w, 20)
    // Shrink to fit what is left between neighbours before giving up on the spot.
    let placed = false
    for (const width of [w, w * 0.75, 6]) {
      if (width < 5.9 || a + width > length + 0.01) continue
      const [mx, mz] = at(a + width / 2)
      const x = mx - face[0] * (depth / 2)
      const z = mz - face[1] * (depth / 2)
      const hx = Math.abs(dx) * (width / 2) + Math.abs(face[0]) * (depth / 2)
      const hz = Math.abs(dz) * (width / 2) + Math.abs(face[1]) * (depth / 2)
      if (taken.hits(rect(x, z, hx - 0.05, hz - 0.05))) continue
      const style = pick(m.styles)
      const h = Math.min(between(...m.h), sightCap(x, z))
      build({ x, z, rotY: Math.atan2(face[0], face[1]), w: width - 0.12, d: depth, h, style: h < 10 && style !== 'homes' && style !== 'brick' ? 'stone' : style, shop: district !== 'homes', district, far: false })
      a += width
      placed = true
      break
    }
    if (!placed) a += 1
  }
}

const COLUMNS: [number, number][] = [[-178, -170], ...AVENUES.slice(1).map((x, i): [number, number] => [AVENUES[i] + LINE, x - LINE]), [170, 184]]
const ROWS: [number, number][] = [[-150, -138], [-118, -74], [-54, -10], [10, 54], [74, 118], [138, 150]]
for (const [x0, x1] of COLUMNS) {
  for (const [z0, z1] of ROWS) {
    if (x1 - x0 > 20) {
      if (z1 < 130) frontage(x0, z1, 1, 0, x1 - x0, [0, 1])
      if (z0 > -130) frontage(x0, z0, 1, 0, x1 - x0, [0, -1])
    }
    if (z1 - z0 > 20) {
      if (x1 < 170 || x1 > 180) frontage(x0, z0, 0, 1, z1 - z0, [-1, 0], x1 - x0 < 20 ? 12 : DEPTH)
      if (x0 > -170) frontage(x1, z0, 0, 1, z1 - z0, [1, 0], x1 - x0 < 20 ? 12 : DEPTH)
    }
  }
}
// Both sides of the side streets.
for (const l of LANES) for (const s of [1, -1] as const) frontage(l.x + s * LANE_HALF, l.from, 0, 1, l.to - l.from, [-s, 0], 9)

export const TREES: { position: Vec3; scale: number }[] = []
// What is left inside the blocks: courtyard buildings and gardens.
for (let x = -176; x <= 176; x += 6) {
  for (let z = -148; z <= 148; z += 6) {
    const district = districtAt(x, z)
    const size = rand() < 0.5 ? 11 : 8
    if (taken.hits(rect(x, z, size / 2 + 0.6, size / 2 + 0.6))) continue
    if (rand() < 0.3) {
      taken.add(rect(x, z, 3, 3))
      TREES.push({ position: [x, 0, z], scale: between(1, 1.6) })
      continue
    }
    const m = MIX[district]
    const h = Math.min(between(...m.h) * 0.9, sightCap(x, z))
    build({ x, z, rotY: 0, w: size, d: size, h, style: h < 10 ? 'stone' : pick(m.styles), shop: false, district, far: false })
  }
}
// The city carries on into the haze, tallest in the north so the skyline rises behind the palace.
for (let x = -400; x <= 400; x += 17.5) {
  for (let z = -400; z <= 330; z += 17.5) {
    const px = x + between(-2.5, 2.5)
    const pz = z + between(-2.5, 2.5)
    const r = Math.hypot(px, pz)
    if (r > 405 || (Math.abs(px) < 186 && pz > -150 && pz < 152)) continue
    const size = between(9, 14)
    if (taken.hits(rect(px, pz, size / 2 + 0.5, size / 2 + 0.5)) || rand() < 0.1) continue
    const north = Math.min(1, Math.max(0, (40 - pz) / 340))
    const h = between(9, 24) + north * north * between(16, 92) * (rand() < 0.14 ? 1.4 : 1)
    build({ x: px, z: pz, rotY: 0, w: size, d: size, h: pz > 120 ? Math.min(h, 15) : h, style: h < 26 ? pick(['homes', 'brick', 'glass'] as const) : pick(['glass', 'fins', 'round'] as const), shop: false, district: 'homes', far: true })
  }
}

// Make room for the great ring and the mega-towers.
for (let i = BUILDINGS.length - 1; i >= 0; i--) {
  const b = BUILDINGS[i]
  if (!b.far) continue
  if (takenByFuture(b.x, b.z, b.w / 2)) BUILDINGS.splice(i, 1)
  else if (inRingView(b.x, b.z)) b.h = Math.min(b.h, 22 + (b.h % 9))
}

/** Glass walkways over the cross streets, between towers that face each other. */
export const SKY_BRIDGES: { x: number; y: number; z: number; length: number }[] = []
for (const z of CROSS) {
  const facing = (side: number) => BUILDINGS.filter((b) => !b.far && b.h > 24 && Math.abs(Math.cos(b.rotY)) > 0.9 && Math.abs(b.z - side * (b.d / 2 + LINE) - z) < 0.6)
  for (const n of facing(-1))
    for (const s of facing(1)) {
      const from = Math.max(n.x - n.w / 2, s.x - s.w / 2) + 2.2
      const to = Math.min(n.x + n.w / 2, s.x + s.w / 2) - 2.2
      const x = (from + to) / 2
      if (to < from || SKY_BRIDGES.some((b) => Math.abs(b.x - x) < 24 && b.z === z)) continue
      // Above the metro, below the flying cars.
      SKY_BRIDGES.push({ x, y: 19.4 + (SKY_BRIDGES.length % 2) * 2.4, z, length: LINE * 2 })
    }
}

// ------------------------------------------------------------------ Screens

export interface Screen {
  position: Vec3
  rotY: number
  w: number
  h: number
  /** Which picture sheet it plays: twice as wide as tall, or twice as tall as wide. */
  kind: 'wide' | 'tall'
  /** Where in the playlist it starts. */
  start: number
  /** Stands on its own posts (roofs) or a plinth (pavements) instead of hanging on a wall. */
  stand?: 'roof' | 'kiosk'
}
export const SCREENS: Screen[] = []
let playlist = 0
function screen(x: number, y: number, z: number, rotY: number, w: number, kind: Screen['kind'], stand?: Screen['stand']) {
  SCREENS.push({ position: [x, y, z], rotY, w, h: kind === 'wide' ? w / 2 : w * 2, kind, start: playlist++, stand })
}
for (const t of ICONS) {
  // Faces the plaza.
  const out = t.south ? -1 : 1
  const face = t.south ? Math.PI : 0
  const z = t.z + out * (t.d / 2 + 0.35)
  if (t.south) {
    screen(t.x, 10, z, face, 20, 'wide')
    // And the avenue behind, for the view from above.
    screen(t.x, t.h + 6.6, t.z, 0, 20, 'wide', 'roof')
  } else {
    screen(t.x, 11.5, z, face, 22, 'wide')
    screen(t.x - 5.8, 29.5, z, face, 10.4, 'tall')
    screen(t.x + 5.8, 29.5, z, face, 10.4, 'tall')
    if (t.h > 62) screen(t.x, 47.5, z - 0.3, face, 17, 'wide')
  }
}
/** Screens that belong to the landmarks, placed in their hall's own space. */
const hang = (id: CategoryId, at: Vec3, w: number, kind: Screen['kind'], turn = 0) => {
  const c = CATEGORIES.find((x) => x.id === id)!
  const [x, y, z] = shopLocalToWorld(c, at)
  screen(x, y, z, c.facing + turn, w, kind)
}
hang('movies', [0, 18.6, -6.5], 23, 'wide')
for (const s of [-1, 1]) hang('movies', [s * 13.2, 8.6, 3.45], 6.6, 'tall')
hang('events', [-17.7, 6.2, -22], 13, 'wide', Math.PI / 2)
for (const s of [-1, 1]) hang('flights', [s * 12.6, 6.6, 2.7], 8.6, 'wide')
hang('buses', [-14, 7.6, -8.7], 9, 'wide')

for (const b of BUILDINGS) {
  if (b.far || !b.shop || ICONS.some((t) => t.x === b.x && t.z === b.z)) continue
  const m = MIX[b.district]
  const fx = Math.sin(b.rotY)
  const fz = Math.cos(b.rotY)
  const at = (y: number, w: number, kind: Screen['kind'], y0 = 0) => screen(b.x + fx * (b.d / 2 + 0.3), y + y0, b.z + fz * (b.d / 2 + 0.3), b.rotY, w, kind)
  // Round towers have no flat wall to hang a screen on.
  if (b.style !== 'round' && rand() < m.screens) {
    const wide = Math.min(b.w * 0.86, 15)
    const tall = Math.min(b.w * 0.6, 7, (b.h - 6) / 2.2)
    if (b.h > 19 && tall > 3 && rand() < 0.62) {
      at(5.4 + tall, tall, 'tall')
      if (b.district === 'centre' && b.h > tall * 2 + wide / 2 + 10) at(7 + tall * 2 + wide / 4, wide, 'wide')
    } else if (b.h > wide / 2 + 5.5) at(5 + wide / 4, wide, 'wide')
  }
  // Boards on the lower roofs, turned to the opening view.
  if (b.h > 8 && b.h < 24 && b.roof !== 'dome' && Math.min(b.w, b.d) > 8 && rand() < (b.district === 'bazaar' ? 0.1 : 0.26)) {
    b.roof = 'board'
    const w = Math.min(Math.abs(fx) > 0.5 ? b.d : b.w, 14)
    if (b.h + 2.2 + w / 2 < sightCap(b.x, b.z) + 4) screen(b.x, b.h + 2.4 + w / 4, b.z, 0, w, 'wide', 'roof')
  }
}

// ------------------------------------------------------------------ Street furniture

export interface Placement {
  position: Vec3
  rotationY: number
}
/** Street lamps. `out` points from the pole over the ground it lights. */
export const LAMPS: { position: Vec3; out: [number, number] }[] = []
export const BENCHES: Placement[] = []
export const STALLS: Placement[] = []

/** Keep lamps, trees and kiosks away from shop doors. */
export const clearOfDoors = (x: number, z: number, room = 9) =>
  CATEGORIES.every((c) => {
    const [dx, , dz] = shopLocalToWorld(c, [0, 0, FLAGSHIP.front + 7])
    return Math.hypot(dx - x, dz - z) > room
  })
export const nearLane = (x: number, z: number) => LANES.some((l) => Math.abs(l.x - x) < 5 && (Math.abs(l.from - z) < 6 || Math.abs(l.to - z) < 6))

/** One pavement between two junctions: lamp, tree, lamp, tree, with the odd advert kiosk. */
function furnish(at: (v: number) => [number, number], a: number, b: number, out: [number, number]) {
  const n = Math.max(2, Math.round((b - a) / 9))
  for (let k = 0; k <= n; k++) {
    const [x, z] = at(a + ((b - a) * k) / n)
    if (!clearOfDoors(x, z) || nearLane(x, z)) continue
    if (k % 2 === 0) LAMPS.push({ position: [x, 0, z], out })
    else if (k % 4 === 1 || rand() < 0.5) TREES.push({ position: [x - out[0] * 0.3, 0, z - out[1] * 0.3], scale: between(0.75, 1) })
    else {
      const rotY = out[0] !== 0 ? 0 : Math.PI / 2
      screen(x - out[0] * 0.2, 1.75, z - out[1] * 0.2, rotY, 1.35, 'tall', 'kiosk')
    }
  }
}
export const SPANS_Z: [number, number][] = [[-115, -77], [-51, -13], [13, 51], [77, 115]]
export const SPANS_X: [number, number][] = [[-147, -97], [-71, -13], [13, 71], [97, 147]]
for (let i = 0; i < AVENUES.length; i++) {
  for (const s of [1, -1] as const) {
    for (const [a, b] of SPANS_Z) {
      if (AVENUES[i] === 0 && Math.abs(a + b) < 100) continue
      furnish((z) => [AVENUES[i] + s * 6.7, z], a, b, [-s, 0])
    }
  }
}
for (const z of CROSS) for (const s of [1, -1] as const) for (const [a, b] of SPANS_X) furnish((x) => [x, z + s * 6.7], a, b, [0, -s])

// The promenade: two rows of trees and lamps, with benches and stalls between them.
for (const [a, b] of [[-146, -98], [-70, -38], [38, 70], [98, 146]] as const) {
  for (const s of [1, -1] as const) {
    let k = 0
    for (let x = a; x <= b; x += 8, k++) {
      if (!clearOfDoors(x, s * 5.6, 12) || nearLane(x, s * 8)) continue
      if (k % 2 === 0) LAMPS.push({ position: [x, 0, s * 5.8], out: [0, -s] })
      else if (k % 4 === 1) {
        TREES.push({ position: [x, 0, s * 5.8], scale: 0.85 })
        BENCHES.push({ position: [x + 2.6, 0, s * 5.6], rotationY: s > 0 ? Math.PI : 0 })
      } else STALLS.push({ position: [x, 0, s * 5.7], rotationY: s > 0 ? Math.PI : 0 })
    }
  }
}
// The plaza: lamps and benches round its rim.
for (let k = 0; k < 10; k++) {
  const a = ((k + 0.5) / 10) * Math.PI * 2
  if (Math.abs(Math.cos(a)) < 0.2) continue
  const x = Math.sin(a) * 14.6
  const z = Math.cos(a) * 18.6
  LAMPS.push({ position: [x, 0, z], out: [-Math.sin(a), -Math.cos(a)] })
}
for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  BENCHES.push({ position: [sx * 13.2, 0, sz * 5.4], rotationY: -sx * (Math.PI / 2) })
  BENCHES.push({ position: [sx * 6.4, 0, sz * 18], rotationY: sz > 0 ? Math.PI : 0 })
  STALLS.push({ position: [sx * 11.6, 0, sz * 11.6], rotationY: Math.atan2(-sx, -sz) })
}
// The bazaar lanes are lined with stalls.
for (const l of LANES) {
  const bazaar = districtAt(l.x, (l.from + l.to) / 2) === 'bazaar'
  for (let z = l.from + 6, k = 0; z < l.to - 4; z += 9, k++) {
    const s = k % 2 ? 1 : -1
    if (bazaar && k % 2) STALLS.push({ position: [l.x + s * 2.4, 0, z], rotationY: -s * (Math.PI / 2) })
    else LAMPS.push({ position: [l.x + s * 2.7, 0, z], out: [-s, 0] })
  }
}
// The palace green.
for (let k = 0; k < 9; k++) {
  const a = (k / 9) * Math.PI * 2
  TREES.push({ position: [Math.sin(a) * 9.5, 0, CIRCLE.z + Math.cos(a) * 9.5], scale: 1.1 })
}
for (const s of [1, -1]) for (const z of [-148, -158, -186]) TREES.push({ position: [s * 34, 0, z], scale: 1.5 }, { position: [s * 41, 0, z - 4], scale: 1.3 })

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
  ...[-23, 23].map((x) => ({ top: [x, 22.6, PALACE_Z] as Vec3, pole: 1.9, color: '#ee7b22', scale: 1.7 })),
  ...[-12.5, 12.5].map((x) => ({ top: [x, 17.8, PALACE_Z] as Vec3, pole: 1.7, color: '#f2a922', scale: 1.4 })),
]

// ------------------------------------------------------------------ People

/**
 * Where people walk. `stroll` goes back and forth, `ring` goes round the plaza, `stand` stays put,
 * and `cross` waits at the kerb and crosses only while the traffic is stopped.
 */
export type WalkPath =
  | { kind: 'stroll'; a: [number, number]; b: [number, number]; weight: number; spread: number }
  | { kind: 'ring'; rx: number; rz: number; weight: number }
  | { kind: 'cross'; a: [number, number]; b: [number, number]; weight: number; spread: number; start: number }
  | { kind: 'stand'; at: [number, number]; heading: number; weight: number }
export const WALKS: WalkPath[] = []

/** Busier towards the plaza and along the promenade. */
const busy = (x: number, z: number) => 0.35 + 1.9 * Math.exp(-Math.hypot(x, z) / 70)
const stroll = (a: [number, number], b: [number, number], spread: number, boost = 1) => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  WALKS.push({ kind: 'stroll', a, b, spread, weight: len * boost * busy((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) })
}
AVENUES.forEach((x, i) => {
  for (const s of [1, -1] as const) {
    for (const [a, b] of SPANS_Z) {
      if (x === 0 && Math.abs(a + b) < 100) {
        // Alongside the plaza the pavement bends with the road.
        const [n, f] = a < 0 ? [-13, -40] : [13, 40]
        stroll([pavementX(i, s, n) + s * 1.5, n], [pavementX(i, s, n) + s * 1.5, n * 1.9], 1.6, 2)
        stroll([pavementX(i, s, f) + s * 0.6, f], [pavementX(i, s, f) + s * 0.6, f * 1.35], 1, 1.5)
      } else stroll([x + s * 8.6, a], [x + s * 8.6, b], 0.8)
    }
  }
})
for (const z of CROSS) for (const s of [1, -1] as const) for (const [a, b] of SPANS_X) stroll([a, z + s * 8.6], [b, z + s * 8.6], 0.8)
for (const [a, b] of SPANS_X) {
  stroll([Math.abs(a) < 20 ? 31 : a, 0], [Math.abs(b) < 20 ? -31 : b, 0], 3.2, 2.4)
  for (const s of [1, -1]) stroll([Math.abs(a) < 20 ? 37 : a, s * 8.5], [Math.abs(b) < 20 ? -37 : b, s * 8.5], 0.9, 1)
}
for (const l of LANES) stroll([l.x, l.from], [l.x, l.to], 1, 1.1)
for (const [rx, rz, w] of [[6, 6, 40], [8.6, 9, 60], [12.4, 15.5, 90]]) WALKS.push({ kind: 'ring', rx, rz, weight: w })
for (const s of STALLS) {
  const fx = Math.sin(s.rotationY)
  const fz = Math.cos(s.rotationY)
  WALKS.push({ kind: 'stand', at: [s.position[0] + fx * 1.1, s.position[2] + fz * 1.1], heading: s.rotationY + Math.PI, weight: 9 })
}
// Small groups looking up at the screens.
for (const [x, z, h] of [[-9, -15, Math.PI], [-7.6, -15.6, Math.PI], [9, -14.6, Math.PI], [10.2, -15.4, Math.PI], [4, 16.4, 0], [5.3, 16.9, 0.3], [-12.6, 9, -1.6], [-12.9, 7.7, -1.2], [-57, -6.6, Math.PI], [-51, -6.2, Math.PI], [-119, -6.4, Math.PI], [-125.5, -6, Math.PI]])
  WALKS.push({ kind: 'stand', at: [x, z], heading: h, weight: 14 })

/** Zebra crossings: centre, length across the road, and which way the bars run. */
export const ZEBRAS: { x: number; z: number; length: number; alongX: boolean; depth: number }[] = []
AVENUES.forEach((x) => {
  CROSS.forEach((z) => {
    for (const s of [1, -1]) {
      // Over the avenue, then over the cross street.
      ZEBRAS.push({ x, z: z + s * 8, length: 12, alongX: true, depth: 2.6 }, { x: x + s * 8, z, length: 12, alongX: false, depth: 2.6 })
      WALKS.push({ kind: 'cross', a: [x - 6.8, z + s * 8], b: [x + 6.8, z + s * 8], spread: 0.9, start: SIGNAL.crossGo, weight: 22 * busy(x, z) })
      WALKS.push({ kind: 'cross', a: [x + s * 8, z - 6.8], b: [x + s * 8, z + 6.8], spread: 0.9, start: 0, weight: 22 * busy(x, z) })
    }
  })
  for (const cx of x === 0 ? [-PLAZA.bow, PLAZA.bow] : [x]) {
    const len = x === 0 ? 6 : 12
    ZEBRAS.push({ x: cx, z: 0, length: len, alongX: true, depth: 8 })
    WALKS.push({ kind: 'cross', a: [cx - len / 2 - 0.9, 0], b: [cx + len / 2 + 0.9, 0], spread: 3.4, start: SIGNAL.crossGo, weight: 70 * busy(x, 0) })
  }
})

/** Traffic lights: at the stop line, facing the drivers. */
export const SIGNALS: { position: Vec3; rotationY: number; group: 'avenue' | 'cross' }[] = []
for (const x of AVENUES) {
  for (const z of CROSS) {
    SIGNALS.push(
      { position: [x - 6.5, 0, z - 6.4], rotationY: 0, group: 'avenue' },
      { position: [x + 6.5, 0, z + 6.4], rotationY: Math.PI, group: 'avenue' },
      { position: [x + 6.4, 0, z - 6.5], rotationY: -Math.PI / 2, group: 'cross' },
      { position: [x - 6.4, 0, z + 6.5], rotationY: Math.PI / 2, group: 'cross' },
    )
  }
  const bows = x === 0 ? [-27.4, 27.4] : [x - 6.5, x + 6.5]
  SIGNALS.push({ position: [bows[0], 0, -5.4], rotationY: 0, group: 'avenue' }, { position: [bows[1], 0, 5.4], rotationY: Math.PI, group: 'avenue' })
}

/** Centre of each entrance hall, for effects that follow the visitor. */
export const HALLS = CATEGORIES.map((c) => ({ id: c.id, pose: shopPose(c) }))
