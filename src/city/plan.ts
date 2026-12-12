// The street plan of AURA city, in one place. Roads, buildings, traffic, pedestrians, walking
// routes and the maps are all generated from it, so they always agree.
// Plain numbers only (no three.js), so the HTML maps can use it too.
// Coordinates: x east, z south, metres. The plaza is at the origin. Traffic keeps left, as in India.

export type Point = [number, number]

export const AVENUES = [-160, -84, 0, 84, 160]
export const CROSS = [-128, -64, 64, 128]
export const AVENUE_NAMES = ['Arena Avenue', 'Talkies Avenue', 'AURA Avenue', 'Station Avenue', 'Airport Road']
export const CROSS_NAMES = ['Palace Road', 'Royal Street', 'Transit Street', 'Garden Street']
export const PROMENADE = 'The Promenade'

/** Half the carriageway, and the distance from a road's centre to the buildings. */
export const ROAD_HALF = 6
export const LINE = 10
/** Where people walk: the middle of the pavement. */
export const PAVEMENT = 8
/** Roads run on past the last buildings and into the haze. */
export const ROAD_END = 330
/** Where the mapped city stops. */
export const CITY = { minX: -178, maxX: 190, minZ: -204, maxZ: 142 }

/** AURA Avenue splits round the plaza: each side bows out to `bow` between the `from` and `to` distances. */
export const PLAZA = { rx: 17, rz: 22, bow: 23.5, from: 44, to: 24, clearX: 34, clearZ: 40 }
export const PALACE_Z = -206
/** The avenue ends by turning round this green in front of the palace. */
export const CIRCLE = { z: -172, r: 15 }

/** Narrow side streets through the blocks, for people only: x, and the z they run between. */
export const LANE_HALF = 3.2
export const LANES: { x: number; from: number; to: number; name: string }[] = [
  { x: -54, from: 10, to: 54, name: 'Chai Lane' },
  { x: 54, from: -54, to: -10, name: 'Lotus Lane' },
  { x: -122, from: 10, to: 54, name: 'Silk Lane' },
  { x: 122, from: -54, to: -10, name: 'Peacock Lane' },
  { x: -42, from: -118, to: -74, name: 'Garland Lane' },
  { x: 122, from: -118, to: -74, name: 'Jasmine Lane' },
  { x: -122, from: 74, to: 118, name: 'Mango Lane' },
  { x: 42, from: 74, to: 118, name: 'Kite Lane' },
]

// ------------------------------------------------------------------ Districts

export type DistrictId = 'centre' | 'show' | 'transit' | 'royal' | 'bazaar' | 'business' | 'homes'
export interface District {
  id: DistrictId
  name: string
  /** Where its name goes on the map. */
  at: Point
  color: string
}
export const DISTRICTS: Record<DistrictId, District> = {
  centre: { id: 'centre', name: 'AURA Central', at: [0, -31], color: '#3EE6D2' },
  show: { id: 'show', name: 'Show District', at: [-122, -84], color: '#FF5C7A' },
  transit: { id: 'transit', name: 'Transit District', at: [122, 92], color: '#4FA8FF' },
  royal: { id: 'royal', name: 'Royal Quarter', at: [0, -146], color: '#FFB547' },
  bazaar: { id: 'bazaar', name: 'Bazaar District', at: [-122, 94], color: '#FF8A3D' },
  business: { id: 'business', name: 'Skyline District', at: [122, -84], color: '#B48CFF' },
  homes: { id: 'homes', name: 'Garden Homes', at: [0, 136], color: '#7ED08A' },
}
export function districtAt(x: number, z: number): DistrictId {
  if (Math.abs(x) < 78 && Math.abs(z) < 58) return 'centre'
  if (z > 124 || Math.abs(x) > 176 || z < -210) return 'homes'
  if (z < -58 && x > -84 && x < 84) return 'royal'
  if (z < 10) return x < 0 ? 'show' : x > 150 ? 'transit' : 'business'
  return x < 0 ? 'bazaar' : 'transit'
}

// ------------------------------------------------------------------ AURA Avenue's bend

const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}
/** 0 on the straight, 1 alongside the plaza. */
const bend = (z: number) => ease((PLAZA.from - Math.abs(z)) / (PLAZA.from - PLAZA.to))
/** Centre of one side of AURA Avenue (always positive; mirror it for the west side). */
export const carriageX = (z: number) => 3.15 + bend(z) * (PLAZA.bow - 3.15)
/** Pavement line along avenue `i`, on its `side`, at height z. */
export function pavementX(i: number, side: 1 | -1, z: number) {
  const off = AVENUES[i] === 0 ? Math.max(PAVEMENT, carriageX(z) + 5) : PAVEMENT
  return AVENUES[i] + side * off
}

// ------------------------------------------------------------------ Signals

/** Every junction shares one clock: avenues, then cross streets, with a pause to clear between them. */
export const SIGNAL = { cycle: 28, avenueStop: 11.5, crossGo: 14, crossStop: 25.5 }
export type SignalGroup = 'avenue' | 'cross'
export function signalAt(group: SignalGroup, time: number): 'go' | 'slow' | 'stop' {
  const t = time % SIGNAL.cycle
  const [a, b] = group === 'avenue' ? [0, SIGNAL.avenueStop] : [SIGNAL.crossGo, SIGNAL.crossStop]
  if (t < a || t >= b) return 'stop'
  return t > b - 1.8 ? 'slow' : 'go'
}

// ------------------------------------------------------------------ Traffic lanes

export interface TrafficLane {
  points: Point[]
  group: SignalGroup
  /** Runs round and round, instead of leaving the city at one end and coming back at the other. */
  loop: boolean
  /** Distance along the lane of each stop line. */
  stops: number[]
  length: number
}

const STOP_BACK = 10.8
const PROMENADE_STOP = 6.4

function lane(points: Point[], group: SignalGroup, stopAt: (p: Point, next: Point) => boolean, loop = false): TrafficLane {
  const stops: number[] = []
  let s = 0
  for (let i = 1; i < points.length; i++) {
    if (stopAt(points[i - 1], points[i])) stops.push(s)
    s += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  }
  return { points, group, loop, stops, length: s }
}

const crossesLine = (a: number, b: number, line: number, back: number) => {
  // Travelling up (b > a): stop short of the junction; travelling down: the mirror image.
  const at = b > a ? line - back : line + back
  return b > a ? a < at && b >= at : a > at && b <= at
}
const range = (from: number, to: number, step = 1.5) => {
  const n = Math.ceil(Math.abs(to - from) / step)
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
}

function buildTraffic(): TrafficLane[] {
  const out: TrafficLane[] = []
  const atAvenueStop = (p: Point, q: Point) =>
    CROSS.some((z) => crossesLine(p[1], q[1], z, STOP_BACK)) || crossesLine(p[1], q[1], 0, PROMENADE_STOP)
  for (const x of AVENUES) {
    if (x === 0) continue
    // Keep left: northbound on the west side, southbound on the east.
    for (const [side, from, to] of [[-1, ROAD_END, -ROAD_END], [1, -ROAD_END, ROAD_END]] as const) {
      for (const off of [1.85, 4.45]) out.push(lane(range(from, to).map((z): Point => [x + side * off, z]), 'avenue', atAvenueStop))
    }
  }
  // AURA Avenue: up one side of the plaza, round the palace green, and back down the other.
  for (const d of [-1.25, 1.25]) {
    const r = CIRCLE.r + 3 + d
    // Where the straight meets the circle.
    const join = CIRCLE.z + Math.sqrt(Math.max(0, r * r - (3.15 + d) ** 2))
    const up = range(ROAD_END, join).map((z): Point => [-(carriageX(z) + d), z])
    const start = Math.atan2(-(3.15 + d), join - CIRCLE.z)
    const round: Point[] = []
    for (let k = 1; k < 64; k++) {
      const a = start - (k / 64) * (Math.PI * 2 + 2 * start)
      round.push([Math.sin(a) * r, CIRCLE.z + Math.cos(a) * r])
    }
    const down = up.map(([x, z]): Point => [-x, z]).reverse()
    out.push(lane([...up, ...round, ...down], 'avenue', (p, q) => Math.abs(p[0]) < 30 && p[1] > CIRCLE.z + 24 && atAvenueStop(p, q)))
  }
  for (const z of CROSS) {
    for (const [side, from, to] of [[-1, -ROAD_END, ROAD_END], [1, ROAD_END, -ROAD_END]] as const) {
      // Eastbound keeps to the north side.
      for (const off of [1.85, 4.45]) {
        out.push(lane(range(from, to).map((x): Point => [x, z + side * off]), 'cross', (p, q) => AVENUES.some((x) => crossesLine(p[0], q[0], x, STOP_BACK))))
      }
    }
  }
  return out
}
export const TRAFFIC = buildTraffic()

/** The opening view from above: over the gardens in the south, looking up AURA Avenue to the palace. */
export const AERIAL = {
  wide: { target: [-34, 24, -26], offset: [74, 90, 240] },
  portrait: { target: [0, 6, -10], offset: [0, 190, 225] },
} as const
