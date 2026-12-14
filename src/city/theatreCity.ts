// The walkable theatre district: a small city laid out from the real positions of a city's
// cinemas. Real latitudes and longitudes are projected to metres and scaled down until the
// furthest cinema is a short walk away, so bearings and relative distances stay true to the map —
// north is north, and a cinema that is east of the centre stands east of the plaza here too.
//
// Plain numbers only (no three.js), so the 3D world, the minimap and the walking rules all read
// the same plan.
// Coordinates: x east, z south, metres. The plaza is at the origin.

import { seeded } from '../data/cinema/random'
import type { Theatre } from '../data/cinema/types'

export type Point = [x: number, z: number]

/** How far the furthest cinema stands from the plaza, in metres: the district's walking radius. */
export const REACH = 132
/** Ground beyond the furthest cinema, so the district has an edge rather than a cliff. */
export const EDGE = 44
export const SIZE = REACH + EDGE
/** Distance between streets. */
export const STREET = 33
/** Half the carriageway, and the pavement beyond it. */
export const ROAD_HALF = 5.5
export const PAVEMENT = 3.2
/** How much room a person needs to squeeze past a wall. */
export const ROOM = 0.9

export interface Plot {
  /** The theatre this belongs to, or null for an ordinary building. */
  id: string | null
  x: number
  z: number
  /** Which way the front faces: 0 looks towards -z (north), as in three.js. */
  rotY: number
  w: number
  d: number
  h: number
  /** Plain buildings only: which of the filler looks to use. */
  look: number
}

export interface Road {
  /** Along x (`h`) or along z (`v`). */
  axis: 'h' | 'v'
  /** Where it sits on the other axis. */
  at: number
  from: number
  to: number
  /** The widest roads get a centre line and more traffic. */
  main: boolean
  name: string
}

export interface Rect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface CityPlan {
  /** Where the visitor starts: the plaza, or their own position when the browser shared it. */
  start: Point
  /** True if `start` is the visitor's real position rather than the city centre. */
  located: boolean
  roads: Road[]
  /** One per theatre, in the order given. */
  theatres: (Plot & { id: string })[]
  /** Everything else that stands in the streets. */
  fill: Plot[]
  trees: { x: number; z: number; r: number }[]
  /** Everything you would bump into. */
  solid: Rect[]
  /** Metres per degree of latitude after scaling: lets the minimap share the projection. */
  scale: number
}

const ROAD_NAMES = ['Marine Road', 'Station Road', 'Mahatma Marg', 'Garden Road', 'Bazaar Street', 'Temple Street', 'Lake Road', 'Mill Street', 'Canal Road', 'Palm Avenue', 'Fort Road', 'Gandhi Chowk']

const rectOf = (x: number, z: number, hx: number, hz: number): Rect => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz })
const grow = (r: Rect, by: number): Rect => ({ minX: r.minX - by, maxX: r.maxX + by, minZ: r.minZ - by, maxZ: r.maxZ + by })
const overlap = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ
/** The ground a building stands on, turned the way it faces. */
function footprint(p: { x: number; z: number; w: number; d: number; rotY: number }): Rect {
  const sideways = Math.abs(Math.sin(p.rotY)) > 0.5
  return rectOf(p.x, p.z, (sideways ? p.d : p.w) / 2, (sideways ? p.w : p.d) / 2)
}

/** The grid lines the district is built on. */
const GRID = (() => {
  const n = Math.floor(SIZE / STREET)
  return Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) * STREET)
})()

/** Is this spot on a road or its pavement? */
export function onRoad(x: number, z: number, slack = 0) {
  const clear = ROAD_HALF + PAVEMENT + slack
  return GRID.some((l) => Math.abs(x - l) < clear || Math.abs(z - l) < clear)
}

/**
 * Lays out the district. Everything is decided from the city's id and the theatres' own ids, so
 * the same city is the same city on every visit and filters never move a building.
 */
export function planCity(
  city: { id: string; lat: number; lng: number },
  theatres: Theatre[],
  here: { lat: number; lng: number } | null,
): CityPlan {
  const rand = seeded(`district:${city.id}`)
  // Buildings must not move when the list is re-sorted, so lay out by id and look up by id after.
  const fixed = [...theatres].sort((a, b) => a.id.localeCompare(b.id))

  // ---------------------------------------------------------------- Real map to metres
  const shrink = Math.cos((city.lat * Math.PI) / 180)
  const raw = (p: { lat: number; lng: number }): Point => [(p.lng - city.lng) * shrink, p.lat - city.lat]
  const far = Math.max(0.012, ...[...fixed, ...(here ? [here] : [])].map((p) => Math.hypot(...raw(p))))
  const scale = REACH / far
  // Latitude grows north, so it becomes -z.
  const place = (p: { lat: number; lng: number }): Point => {
    const [ex, nz] = raw(p)
    return [ex * scale, -nz * scale]
  }

  // ---------------------------------------------------------------- Streets
  const grid = GRID
  const roads: Road[] = GRID.flatMap((at, i) => {
    const main = Math.abs(at) < 1 || Math.abs(Math.abs(at) - STREET * 2) < 1
    return [
      { axis: 'h' as const, at, from: -SIZE, to: SIZE, main, name: ROAD_NAMES[(i * 2) % ROAD_NAMES.length] },
      { axis: 'v' as const, at, from: -SIZE, to: SIZE, main, name: ROAD_NAMES[(i * 2 + 1) % ROAD_NAMES.length] },
    ]
  })

  // ---------------------------------------------------------------- The cinemas
  /** Brings a cinema up to the nearest street, so its doors open onto a pavement. */
  const toFrontage = (at: Point, d: number) => {
    const gap = ROAD_HALF + PAVEMENT + d / 2 + 1.5
    let best = { x: at[0], z: at[1], rotY: 0, moved: Infinity }
    for (const line of grid) {
      for (const axis of ['v', 'h'] as const) {
        const along = axis === 'v' ? at[1] : at[0]
        const across = axis === 'v' ? at[0] : at[1]
        if (Math.abs(along) > SIZE - 10) continue
        const side = across >= line ? 1 : -1
        const set = line + side * gap
        const moved = Math.abs(set - across)
        if (moved >= best.moved) continue
        // Face the road it fronts: the front looks towards -z when rotY is 0.
        const rotY = axis === 'v' ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI
        best = axis === 'v' ? { x: set, z: along, rotY, moved } : { x: along, z: set, rotY, moved }
      }
    }
    return { x: best.x, z: best.z, rotY: best.rotY }
  }

  const cinemas: (Plot & { id: string })[] = fixed.map((t, i) => {
    // Bigger halls get bigger buildings, so a landmark multiplex reads as one.
    const big = t.formats.includes('IMAX 3D') || (t.reviews ?? 0) > 4000
    const w = big ? 26 : 20 + rand() * 3
    const d = big ? 20 : 16 + rand() * 2
    const h = 13 + (big ? 6 : 0) + rand() * 4
    const front = toFrontage(place(t), d)
    return { id: t.id, ...front, w, d, h, look: i }
  })

  // Two cinemas may snap to the same frontage: slide them apart along their own street.
  for (let round = 0; round < 60; round++) {
    let moved = false
    for (let i = 0; i < cinemas.length; i++) {
      for (let j = i + 1; j < cinemas.length; j++) {
        const a = cinemas[i]
        const b = cinemas[j]
        if (!overlap(grow(footprint(a), 5), footprint(b))) continue
        // Slide along the street they front, never across it, so both keep their doors on a road.
        const along = Math.abs(Math.sin(a.rotY)) > 0.5 ? 'z' : 'x'
        const push = (a[along] <= b[along] ? -1 : 1) * 4
        a[along] += push
        b[along] -= push
        moved = true
      }
    }
    if (!moved) break
  }
  // Keep them inside the district.
  for (const c of cinemas) {
    c.x = Math.max(-SIZE + 12, Math.min(SIZE - 12, c.x))
    c.z = Math.max(-SIZE + 12, Math.min(SIZE - 12, c.z))
  }

  // ---------------------------------------------------------------- Everything else in the blocks
  const solid: Rect[] = cinemas.map(footprint)
  const taken = solid.map((r) => grow(r, 4))
  // The plaza stays open: it is where the visitor arrives.
  taken.push(rectOf(0, 0, 14, 14))

  const fill: Plot[] = []
  const trees: { x: number; z: number; r: number }[] = []
  const blockHalf = STREET / 2 - ROAD_HALF - PAVEMENT
  for (const bx of grid) {
    for (const bz of grid) {
      // The middle of each block, between four streets.
      const cx = bx + STREET / 2
      const cz = bz + STREET / 2
      if (Math.abs(cx) > SIZE || Math.abs(cz) > SIZE) continue
      const rows = 2
      for (let a = 0; a < rows; a++) {
        for (let b = 0; b < rows; b++) {
          const w = 9 + rand() * 4
          const d = 8 + rand() * 3.5
          const x = cx + (a - (rows - 1) / 2) * blockHalf
          const z = cz + (b - (rows - 1) / 2) * blockHalf
          if (Math.hypot(x, z) > SIZE - 4) continue
          const p: Plot = {
            id: null,
            x: x + (rand() - 0.5) * 2,
            z: z + (rand() - 0.5) * 2,
            rotY: (Math.round(rand() * 3) * Math.PI) / 2,
            w,
            d,
            // Taller nearer the middle, like a real centre, and never tall enough to hide a cinema.
            h: 7 + rand() * 9 + Math.max(0, 1 - Math.hypot(x, z) / REACH) * 14,
            look: Math.floor(rand() * 6),
          }
          const foot = footprint(p)
          if (taken.some((t) => overlap(t, foot))) {
            // A cinema's neighbour: plant a tree in the gap instead of crowding it.
            if (rand() < 0.45 && !solid.some((s) => overlap(grow(s, 1.5), foot))) trees.push({ x: p.x, z: p.z, r: 1.6 + rand() * 0.9 })
            continue
          }
          taken.push(grow(foot, 1))
          solid.push(foot)
          fill.push(p)
        }
      }
      // A few trees on the pavements.
      if (rand() < 0.7) trees.push({ x: bx + ROAD_HALF + 1.8, z: bz + 6 + rand() * (STREET - 12), r: 1.5 + rand() * 1 })
      if (rand() < 0.7) trees.push({ x: bx + 6 + rand() * (STREET - 12), z: bz + ROAD_HALF + 1.8, r: 1.5 + rand() * 1 })
    }
  }

  const start = here ? place(here) : ([0, 0] as Point)
  return { start, located: Boolean(here), roads, theatres: cinemas, fill, trees, solid, scale }
}

/** Can a person stand here, or is a building in the way? */
export function isOpen(plan: CityPlan, x: number, z: number, room = ROOM) {
  if (Math.abs(x) > SIZE || Math.abs(z) > SIZE) return false
  const me = rectOf(x, z, room, room)
  return !plan.solid.some((r) => overlap(r, me))
}

/** Slides a move along a wall instead of stopping dead against it. */
export function walk(plan: CityPlan, from: Point, dx: number, dz: number): Point {
  const [x, z] = from
  if (isOpen(plan, x + dx, z + dz)) return [x + dx, z + dz]
  if (isOpen(plan, x + dx, z)) return [x + dx, z]
  if (isOpen(plan, x, z + dz)) return [x, z + dz]
  return from
}

/** The cinema whose doors you are standing at, if any. */
export function doorstep(plan: CityPlan, x: number, z: number, reach = 13) {
  let best: { id: string; away: number } | null = null
  for (const c of plan.theatres) {
    // In front of the doors, not round the back.
    const ahead = -Math.sin(c.rotY) * (x - c.x) - Math.cos(c.rotY) * (z - c.z)
    const away = Math.hypot(x - c.x, z - c.z)
    if (ahead < 1 || away > reach + c.d / 2) continue
    if (!best || away < best.away) best = { id: c.id, away }
  }
  return best?.id ?? null
}
