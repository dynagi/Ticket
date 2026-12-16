// A hall from a format: rows, seats, aisles, the doors, the projection booth and every speaker,
// with the same maths as the reference, so the 3D room, the seat maths and the flat seat map
// agree to the centimetre.

import { AISLE, MOTION_LIFT, type FormatConfig, type TierConfig } from '../config/formats'

export type Vec3 = [number, number, number]

export interface Row {
  letter: string
  tier: string
  index: number
  z: number
  /** Floor height of the row. */
  y: number
  pitch: number
  seatWidth: number
  blocks: number[]
  /** Left and right ends of the row, aisles included. */
  x0: number
  x1: number
  /** Centres of the aisles between blocks. */
  aisles: number[]
  /** First and last seat index in the hall's seat list. */
  first: number
  last: number
}

export interface Seat {
  /** Index in the hall's seat list; also the instance index in the 3D seats. */
  index: number
  id: string
  row: number
  /** Seat number along the row, from 1 at the left. */
  number: number
  block: number
  /** Place in its block, from 0. */
  pos: number
  x: number
  /** Floor height. */
  y: number
  z: number
  tier: string
  width: number
  /** How far the seat is raised off its floor: 22 cm for 4DX motion seats. */
  lift: number
  booked: boolean
  /** On the end of its block, next to an aisle. */
  edge: boolean
}

export interface Speaker {
  name: string
  /** L, C, R, S (subwoofer), T (top of an IMAX screen). */
  key?: 'L' | 'C' | 'R' | 'S' | 'T'
  /** Which wall, for side and rear surrounds. */
  side?: -1 | 0 | 1
  at: Vec3
}

export interface HallSpeakers {
  /** Screen speakers and the subwoofer. */
  main: Speaker[]
  /** Side wall surrounds. */
  walls: Speaker[]
  rear: Speaker[]
  overhead: Speaker[]
}

export interface Hall {
  cfg: FormatConfig
  tiers: Record<string, TierConfig>
  rows: Row[]
  seats: Seat[]
  /** Floor height of the back row. */
  topY: number
  /** The wall behind the screen. */
  frontZ: number
  door: { z0: number; z1: number; height: number }
  /** The projection booth windows: one, or two for laser. */
  booth: { y: number; xs: number[]; z: number }
  speakers: HallSpeakers
  /** 4DX Screen's side-wall screens, or null in halls without them. */
  sides: SideScreens | null
}

/** The two side-wall screens: from the front screen's corners back along both walls. */
export interface SideScreens {
  /** Where they start and end along the room. */
  z0: number
  z1: number
  length: number
  /** Bottom edge and height: the same as the front screen's, so they join at the corners. */
  y0: number
  height: number
}

/** The side screens of a hall with them, as in the reference. */
export function sideScreensOf(cfg: FormatConfig): SideScreens | null {
  if (!cfg.screenx) return null
  const S = cfg.screen
  const z0 = S.z + 0.01
  const length = Math.min(11, cfg.backZ - S.z - 4)
  return { z0, z1: z0 + length, length, y0: S.centreY - S.height / 2, height: S.height }
}

/** Whether a point along the side walls is taken by a side screen (with a little margin either end). */
export const onSideScreen = (sides: SideScreens | null, z: number) => !!sides && z > sides.z0 - 1 && z < sides.z1 + 0.9

/** Every speaker in the hall, placed as in the reference. */
function speakersOf(cfg: FormatConfig, topY: number): HallSpeakers {
  const { screen: S, roomX: X, roomHeight: RH, backZ: ZB } = cfg
  const sides = sideScreensOf(cfg)
  const sx = S.width * 0.36
  const sz = S.z - 0.5
  const main: Speaker[] = [
    { name: 'Left screen', key: 'L', at: [-sx, S.centreY - 0.2, sz] },
    { name: 'Centre screen', key: 'C', at: [0, S.centreY - 0.2, sz] },
    { name: 'Right screen', key: 'R', at: [sx, S.centreY - 0.2, sz] },
    { name: 'Subwoofer', key: 'S', at: [0, 1, sz] },
  ]
  if (cfg.key === 'imax') main.push({ name: 'Top of screen', key: 'T', at: [0, S.centreY + S.height / 2 - 1.2, sz] })
  const walls: Speaker[] = []
  const step = cfg.atmos ? 2.2 : 3.4
  const wallY = Math.max(RH * 0.6, topY + 3)
  for (let z = cfg.atmos ? S.z + 2 : S.z + 6; z <= ZB - 1.6; z += step)
    for (const s of [-1, 1] as const) walls.push({ name: s < 0 ? 'Left wall' : 'Right wall', side: s, at: [s * (X - 0.3), onSideScreen(sides, z) ? RH - 1.15 : wallY, z] })
  const rear: Speaker[] = (cfg.atmos ? [-8, -4, 0, 4, 8] : [-6, -2, 2, 6])
    .filter((x) => Math.abs(x) < X - 1)
    .map((x) => ({ name: 'Rear', side: Math.sign(x) as -1 | 0 | 1, at: [x, RH * 0.62, ZB - 0.3] }))
  const overhead: Speaker[] = []
  if (cfg.overhead === 'atmos') for (let z = S.z + 4; z <= ZB - 1.5; z += 2.6) for (const x of [-4.2, 4.2]) overhead.push({ name: 'Overhead', at: [x, RH - 0.62, z] })
  if (cfg.overhead === 'imax') for (const z of [-3, 3]) for (const x of [-5, 5]) overhead.push({ name: 'Overhead', at: [x, RH - 0.62, z] })
  return { main, walls, rear, overhead }
}

/** Builds the hall. `booked` holds the ids already sold. */
export function buildHall(cfg: FormatConfig, booked: ReadonlySet<string> = new Set()): Hall {
  const tiers = Object.fromEntries(cfg.tiers.map((t) => [t.key, t]))
  const rows: Row[] = []
  let z = cfg.frontRowZ
  let y = 0
  let lastPitch: number | null = null
  for (const t of cfg.tiers)
    for (const letter of t.rows) {
      if (lastPitch !== null) {
        z += (lastPitch + t.pitch) / 2
        y += t.step
      }
      lastPitch = t.pitch
      rows.push({ letter, tier: t.key, index: rows.length, z, y, pitch: t.pitch, seatWidth: t.width, blocks: t.blocks, x0: 0, x1: 0, aisles: [], first: 0, last: 0 })
    }

  const seats: Seat[] = []
  for (const r of rows) {
    const t = tiers[r.tier]
    const n = r.blocks.reduce((a, b) => a + b, 0)
    const total = n * r.seatWidth + 2 * AISLE
    let x = -total / 2 + r.seatWidth / 2
    let number = 1
    r.x0 = -total / 2
    r.x1 = total / 2
    r.first = seats.length
    r.blocks.forEach((count, block) => {
      for (let j = 0; j < count; j++) {
        const id = `${r.letter}${number}`
        seats.push({ index: seats.length, id, row: r.index, number, block, pos: j, x, y: r.y, z: r.z, tier: r.tier, width: r.seatWidth, lift: t.motion ? MOTION_LIFT : 0, booked: booked.has(id), edge: j === 0 || j === count - 1 })
        number++
        x += r.seatWidth
      }
      if (block < r.blocks.length - 1) {
        r.aisles.push(x - r.seatWidth / 2 + AISLE / 2)
        x += AISLE
      }
    })
    r.last = seats.length - 1
  }
  const topY = rows[rows.length - 1]?.y ?? 0
  return {
    cfg,
    tiers,
    rows,
    seats,
    topY,
    frontZ: cfg.screen.z - 1.6,
    door: { z0: cfg.backZ - 2.2, z1: cfg.backZ - 0.6, height: 2.5 },
    booth: { y: Math.min(cfg.roomHeight - 1.9, topY + 4.2), xs: cfg.laser ? [-0.9, 0.9] : [0], z: cfg.backZ - 0.05 },
    speakers: speakersOf(cfg, topY),
    sides: sideScreensOf(cfg),
  }
}

/** The seat in a row nearest to `x`, if one is close enough to count as straight ahead or behind. */
export function seatNear(hall: Hall, rowIndex: number, x: number): Seat | null {
  const r = hall.rows[rowIndex]
  if (!r) return null
  let best: Seat | null = null
  let gap = Infinity
  for (let i = r.first; i <= r.last; i++) {
    const d = Math.abs(hall.seats[i].x - x)
    if (d < gap) {
      gap = d
      best = hall.seats[i]
    }
  }
  return best && gap < best.width * 0.75 ? best : null
}

/** The seat beside this one in the same block, or null at an aisle. `dir` is -1 left, 1 right. */
export function seatBeside(hall: Hall, seat: Seat, dir: -1 | 1): Seat | null {
  const n = hall.seats[seat.index + dir]
  return n && n.row === seat.row && n.block === seat.block ? n : null
}

/** The nine places around a seat: back row, its own row, front row, each left to right. */
export function seatsAround(hall: Hall, seat: Seat): (Seat | null)[] {
  const front = seatNear(hall, seat.row - 1, seat.x)
  const back = seatNear(hall, seat.row + 1, seat.x)
  const side = (s: Seat | null, dir: -1 | 1) => (s ? seatBeside(hall, s, dir) : null)
  return [side(back, -1), back, side(back, 1), seatBeside(hall, seat, -1), seat, seatBeside(hall, seat, 1), side(front, -1), front, side(front, 1)]
}

/** The seats that share a 4DX motion base with this one. */
export function motionBase(hall: Hall, seat: Seat): Seat[] {
  const g0 = seat.index - (seat.pos % 4)
  return [0, 1, 2, 3].map((k) => hall.seats[g0 + k]).filter((q): q is Seat => !!q && q.row === seat.row && q.block === seat.block)
}
