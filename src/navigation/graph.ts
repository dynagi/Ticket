// Walkable waypoints through the bazaar and shortest-path search between them.
// Plain math only, so both the 3D camera and the HTML minimap can use it.

import { CATEGORIES, FLAGSHIP, STREETS, shopLocalToWorld, type CategoryId, type StreetId } from '../data/categories'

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

export const CHOWK_RING = 11
export const RING_LANE = 40
const STEP = 12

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

// Chowk: eight points around the fountain.
const RING_IDS = ['C_N', 'C_NE', 'C_E', 'C_SE', 'C_S', 'C_SW', 'C_W', 'C_NW']
RING_IDS.forEach((id, i) => {
  const a = (i / 8) * Math.PI * 2
  add(id, Math.sin(a) * CHOWK_RING, -Math.cos(a) * CHOWK_RING, { label: 'Chowk' })
})
RING_IDS.forEach((id, i) => link(id, RING_IDS[(i + 1) % 8]))

// Main streets: a waypoint every 12 m.
const PREFIX: Record<StreetId, string> = { north: 'N', east: 'E', south: 'S', west: 'W' }
const MOUTH: Record<StreetId, string> = { north: 'C_N', east: 'C_E', south: 'C_S', west: 'C_W' }
export const streetNodeIds: Record<StreetId, string[]> = { north: [], east: [], south: [], west: [] }

for (const street of Object.keys(STREETS) as StreetId[]) {
  const { dir, length, name } = STREETS[street]
  let prev = MOUTH[street]
  for (let along = 16; along <= length - 4; along += STEP) {
    const id = `${PREFIX[street]}${along}`
    add(id, dir[0] * along, dir[1] * along, { label: name })
    link(prev, id)
    streetNodeIds[street].push(id)
    prev = id
  }
}

// Ring lane: an L-shaped lane in each quadrant joining two main streets at 40 m.
for (const [sx, sz] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
  const q = `${sx > 0 ? 'E' : 'W'}${sz > 0 ? 'S' : 'N'}`
  const a = `L${q}a`
  const c = `L${q}c`
  const b = `L${q}b`
  add(a, sx * RING_LANE, sz * 20, { label: 'Bazaar lane' })
  add(c, sx * RING_LANE, sz * RING_LANE, { label: 'Bazaar lane' })
  add(b, sx * 20, sz * RING_LANE, { label: 'Bazaar lane' })
  link(`${sx > 0 ? 'E' : 'W'}40`, a)
  link(a, c)
  link(c, b)
  link(b, `${sz > 0 ? 'S' : 'N'}40`)
}

// Shop doors (on the street, in front of the shop) and a point just inside each shop.
export const doorId = (id: CategoryId) => `D_${id}`
export const insideId = (id: CategoryId) => `I_${id}`

for (const c of CATEGORIES) {
  // The cinema is seen from across the street, where its whole front and the card over the door fit in view.
  const [dx, , dz] = shopLocalToWorld(c, [0, 0, FLAGSHIP.front + (c.id === 'movies' ? 8.6 : 3.5)])
  // Just inside the arch, where the whole shop is in view.
  const [ix, , iz] = shopLocalToWorld(c, [0, 0, 4.4])
  add(doorId(c.id), dx, dz, { label: c.shopName })
  add(insideId(c.id), ix, iz, { inside: true, label: c.shopName, y: 1.7 + FLAGSHIP.floor })
  link(doorId(c.id), insideId(c.id))
  const nearest = streetNodeIds[c.street]
    .map((id) => nodes.get(id)!)
    .sort((p, q) => Math.hypot(p.x - dx, p.z - dz) - Math.hypot(q.x - dx, q.z - dz))
  link(doorId(c.id), nearest[0].id)
  if (nearest[1]) link(doorId(c.id), nearest[1].id)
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
