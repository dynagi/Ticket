// Walkable waypoints along the city's pavements and crossings, and shortest-path search between them.
// Plain math only, so both the 3D camera and the HTML minimap can use it.

import { AVENUE_NAMES, AVENUES, CIRCLE, CROSS, CROSS_NAMES, LANES, LINE, PAVEMENT, pavementX, PROMENADE } from '../city/plan'
import { CATEGORIES, FLAGSHIP, shopLocalToWorld, type CategoryId } from '../data/categories'

export interface NavNode {
  id: string
  x: number
  z: number
  /** Inside-shop nodes aren't offered as "step forward" targets. */
  inside?: boolean
  /** Camera height here, if not the usual street eye height (shop floors are raised). */
  y?: number
  label?: string
}

/** Waypoints are about this far apart along a pavement. */
const STEP = 15

const nodes = new Map<string, NavNode>()
const adjacency = new Map<string, Set<string>>()

function add(id: string, x: number, z: number, extra: Partial<NavNode> = {}) {
  nodes.set(id, { id, x, z, ...extra })
  adjacency.set(id, new Set())
}
function link(a: string, b: string) {
  adjacency.get(a)!.add(b)
  adjacency.get(b)!.add(a)
}

// ------------------------------------------------------------------ The plaza

const PLAZA_RING = 11
const RING_IDS = ['C_N', 'C_NE', 'C_E', 'C_SE', 'C_S', 'C_SW', 'C_W', 'C_NW']
RING_IDS.forEach((id, i) => {
  const a = (i / 8) * Math.PI * 2
  add(id, Math.sin(a) * PLAZA_RING, -Math.cos(a) * PLAZA_RING, { label: 'AURA Plaza' })
})
RING_IDS.forEach((id, i) => link(id, RING_IDS[(i + 1) % 8]))
/** Where a walk from above begins: at the foot of the plaza, facing the light. */
export const START = 'PL_S'
add('PL_S', 0, 19.5, { label: 'AURA Plaza' })
add('PL_N', 0, -19.5, { label: 'AURA Plaza' })
link('PL_S', 'C_S')
link('PL_N', 'C_N')

// ------------------------------------------------------------------ Pavements

/**
 * Links a run of pavement from one node to another, with waypoints in between.
 * `must` are distances where a lane or a shop door joins; the ids of those nodes are returned.
 */
let serial = 0
function chain(from: string, to: string, at: (v: number) => [number, number], a: number, b: number, label: string, must: number[] = []) {
  const stops = must.filter((v) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1).sort((p, q) => (a < b ? p - q : q - p))
  const made = new Map<number, string>()
  let prev = from
  let here = a
  for (const target of [...stops, b]) {
    const n = Math.max(1, Math.round(Math.abs(target - here) / STEP))
    for (let k = 1; k <= n; k++) {
      const v = here + ((target - here) * k) / n
      if (v === b && k === n && target === b) break
      const id = `n${serial++}`
      const [x, z] = at(v)
      add(id, x, z, { label })
      link(prev, id)
      if (k === n) made.set(target, id)
      prev = id
    }
    here = target
  }
  link(prev, to)
  return made
}

type Side = 1 | -1
const SIDES: Side[] = [-1, 1]
const corner = (i: number, j: number, sx: Side, sz: Side) => `K${i}${j}${sx}${sz}`
const prom = (i: number, sx: Side) => `P${i}${sx}`

AVENUES.forEach((x, i) => {
  CROSS.forEach((z, j) => {
    for (const sx of SIDES) for (const sz of SIDES) add(corner(i, j, sx, sz), x + sx * PAVEMENT, z + sz * PAVEMENT, { label: `${AVENUE_NAMES[i]} at ${CROSS_NAMES[j]}` })
    // Zebra crossings on all four sides.
    for (const s of SIDES) {
      link(corner(i, j, -1, s), corner(i, j, 1, s))
      link(corner(i, j, s, -1), corner(i, j, s, 1))
    }
  })
  for (const sx of SIDES) add(prom(i, sx), pavementX(i, sx, 0), 0, { label: PROMENADE })
  if (x === 0) {
    link(prom(i, -1), 'C_W')
    link(prom(i, 1), 'C_E')
  } else link(prom(i, -1), prom(i, 1))
})

// Along the avenues, between one crossing and the next.
AVENUES.forEach((x, i) => {
  // Extra waypoints where AURA Avenue bends round the plaza.
  const bend = x === 0 ? [-42, -38, -33, 33, 38, 42] : []
  for (const sx of SIDES) {
    const at = (z: number): [number, number] => [pavementX(i, sx, z), z]
    chain(corner(i, 0, sx, 1), corner(i, 1, sx, -1), at, CROSS[0] + PAVEMENT, CROSS[1] - PAVEMENT, AVENUE_NAMES[i])
    chain(corner(i, 1, sx, 1), prom(i, sx), at, CROSS[1] + PAVEMENT, 0, AVENUE_NAMES[i], bend)
    chain(prom(i, sx), corner(i, 2, sx, -1), at, 0, CROSS[2] - PAVEMENT, AVENUE_NAMES[i], bend)
    chain(corner(i, 2, sx, 1), corner(i, 3, sx, -1), at, CROSS[2] + PAVEMENT, CROSS[3] - PAVEMENT, AVENUE_NAMES[i])
  }
})

/** Where lanes and shop doors join each side of a cross street, and the promenade. */
const joins = new Map<string, string>()
const doorX = (side: number, z: number) => CATEGORIES.filter((c) => c.facing === 0 && Math.abs(c.at[1] + 21.5 - z) < 1 && side < 0).map((c) => c.at[0])
CROSS.forEach((z, j) => {
  for (const sz of SIDES) {
    const line = z + sz * LINE
    const must = [...LANES.filter((l) => l.from === line || l.to === line).map((l) => l.x), ...doorX(sz, z)]
    for (let i = 0; i < AVENUES.length - 1; i++) {
      const made = chain(corner(i, j, 1, sz), corner(i + 1, j, -1, sz), (x) => [x, z + sz * PAVEMENT], AVENUES[i] + PAVEMENT, AVENUES[i + 1] - PAVEMENT, CROSS_NAMES[j], must)
      made.forEach((id, x) => joins.set(`${x}:${line}`, id))
    }
  }
})
{
  const must = [...LANES.filter((l) => Math.min(Math.abs(l.from), Math.abs(l.to)) === LINE).map((l) => l.x), ...CATEGORIES.filter((c) => c.facing === 0 && Math.abs(c.at[1]) < 20).map((c) => c.at[0])]
  for (let i = 0; i < AVENUES.length - 1; i++) {
    const a = pavementX(i, 1, 0)
    const b = pavementX(i + 1, -1, 0)
    const made = chain(prom(i, 1), prom(i + 1, -1), (x) => [x, 0], a, b, PROMENADE, must)
    made.forEach((id, x) => {
      joins.set(`${x}:${LINE}`, id)
      joins.set(`${x}:${-LINE}`, id)
    })
  }
}
for (const l of LANES) chain(joins.get(`${l.x}:${l.from}`)!, joins.get(`${l.x}:${l.to}`)!, (z) => [l.x, z], l.from, l.to, l.name)

// North of Palace Road: up both pavements and round the green to the palace steps.
for (const sx of SIDES) {
  const pts: [number, number][] = [[sx * 8, -148], [sx * 23, -162], [sx * 23, -178], [sx * 12, -193]]
  let prev = corner(2, 0, sx, -1)
  pts.forEach(([x, z], k) => {
    add(`R${k}${sx}`, x, z, { label: k > 2 ? 'Palace steps' : 'Palace Green' })
    link(prev, `R${k}${sx}`)
    prev = `R${k}${sx}`
  })
}
add('PALACE', 0, CIRCLE.z - 23, { label: 'Palace steps' })
link('R3-1', 'PALACE')
link('R31', 'PALACE')

// ------------------------------------------------------------------ Shops

// Doors (on the street, in front of the shop) and a point just inside each shop.
export const doorId = (id: CategoryId) => `D_${id}`
export const insideId = (id: CategoryId) => `I_${id}`
/** How far in front of the doorway you stop. The cinema is seen from further back, where its whole front fits in view. */
export const doorGap = (id: CategoryId) => (id === 'movies' ? 8.6 : 5)

for (const c of CATEGORIES) {
  const [dx, , dz] = shopLocalToWorld(c, [0, 0, FLAGSHIP.front + doorGap(c.id)])
  // Just inside the arch, where the whole shop is in view.
  const [ix, , iz] = shopLocalToWorld(c, [0, 0, 4.4])
  const near = [...nodes.values()].filter((n) => !n.inside).sort((p, q) => Math.hypot(p.x - dx, p.z - dz) - Math.hypot(q.x - dx, q.z - dz))
  add(doorId(c.id), dx, dz, { label: c.shopName })
  add(insideId(c.id), ix, iz, { inside: true, label: c.shopName, y: 1.7 + FLAGSHIP.floor })
  link(doorId(c.id), insideId(c.id))
  link(doorId(c.id), near[0].id)
}

export function getNode(id: string): NavNode {
  return nodes.get(id)!
}

export function allNodes(): NavNode[] {
  return [...nodes.values()]
}

export function neighbours(id: string): NavNode[] {
  return [...(adjacency.get(id) ?? [])].map((n) => nodes.get(n)!)
}

const dist = (a: NavNode, b: NavNode) => Math.hypot(a.x - b.x, a.z - b.z)

/** Dijkstra over the waypoint graph. Returns node ids from `from` to `to`, inclusive. */
export function shortestPath(from: string, to: string): string[] {
  if (from === to) return [from]
  const best = new Map<string, number>([[from, 0]])
  const prev = new Map<string, string>()
  const open = new Set<string>([from])
  while (open.size) {
    let current = ''
    let currentCost = Infinity
    for (const id of open) {
      const cost = best.get(id)!
      if (cost < currentCost) {
        current = id
        currentCost = cost
      }
    }
    open.delete(current)
    if (current === to) break
    for (const next of adjacency.get(current) ?? []) {
      const cost = currentCost + dist(nodes.get(current)!, nodes.get(next)!)
      if (cost < (best.get(next) ?? Infinity)) {
        best.set(next, cost)
        prev.set(next, current)
        open.add(next)
      }
    }
  }
  const path = [to]
  while (path[0] !== from) {
    const p = prev.get(path[0])
    if (!p) return [from]
    path.unshift(p)
  }
  return path
}

/** Closest walkable street node to a point (shop interiors excluded). */
export function nearestNode(x: number, z: number): NavNode {
  let best: NavNode | null = null
  let bestD = Infinity
  for (const n of nodes.values()) {
    if (n.inside) continue
    const d = Math.hypot(n.x - x, n.z - z)
    if (d < bestD) {
      bestD = d
      best = n
    }
  }
  return best!
}

/** Live camera position for the minimap; written by the 3D camera rig every frame. */
export const navLive = {
  x: 0,
  z: 0,
  yaw: 0,
  /** true at street level, false in the aerial overview. */
  street: false,
  /** Where the camera is looking, on the ground: shadows and fog are centred on it. */
  focusX: 0,
  focusZ: 0,
}
