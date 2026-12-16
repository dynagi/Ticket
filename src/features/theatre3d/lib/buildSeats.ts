// Rows and seats from a layout: where every seat stands, which block and row it is in, and
// which neighbours it has. Pure functions with the same maths as the reference, so the 3D
// room, the seat maths and the plain seat map agree to the centimetre.

import type { TheatreLayout, TierKey } from '../config/theatreLayout'

export interface Row {
  letter: string
  tier: TierKey
  /** Index from the screen. */
  index: number
  z: number
  /** Floor height of the row. */
  y: number
  pitch: number
  seatWidth: number
  blocks: [number, number, number]
  /** Left and right ends of the row, aisles included. */
  x0: number
  x1: number
  /** Centres of the two aisles. */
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
  /** 0 left, 1 middle, 2 right. */
  block: number
  x: number
  y: number
  z: number
  tier: TierKey
  width: number
  booked: boolean
  /** On the end of its block, next to an aisle. */
  edge: boolean
}

export interface Hall {
  rows: Row[]
  seats: Seat[]
  /** Floor height of the back row. */
  topY: number
}

/** Builds the rows and seats. `booked` holds the ids already sold. */
export function buildHall(layout: TheatreLayout, booked: ReadonlySet<string> = new Set()): Hall {
  const rows: Row[] = []
  let z = layout.firstRowZ
  let y = 0
  let lastPitch: number | null = null
  for (const tier of layout.tierOrder) {
    const t = layout.tiers[tier]
    for (const letter of t.rows) {
      if (lastPitch !== null) {
        z += (lastPitch + t.pitch) / 2
        y += rows.length < layout.rise.flatRows ? layout.rise.front : tier === 'recliner' ? layout.rise.reclinerStep : layout.rise.step
      }
      lastPitch = t.pitch
      rows.push({ letter, tier, index: rows.length, z, y, pitch: t.pitch, seatWidth: t.width, blocks: t.blocks, x0: 0, x1: 0, aisles: [], first: 0, last: 0 })
    }
  }

  const seats: Seat[] = []
  for (const r of rows) {
    const n = r.blocks.reduce((a, b) => a + b, 0)
    const total = n * r.seatWidth + 2 * layout.aisle
    let x = -total / 2 + r.seatWidth / 2
    let number = 1
    r.x0 = -total / 2
    r.x1 = total / 2
    r.first = seats.length
    r.blocks.forEach((count, block) => {
      for (let j = 0; j < count; j++) {
        const id = `${r.letter}${number}`
        seats.push({ index: seats.length, id, row: r.index, number, block, x, y: r.y, z: r.z, tier: r.tier, width: r.seatWidth, booked: booked.has(id), edge: j === 0 || j === count - 1 })
        number++
        x += r.seatWidth
      }
      if (block < 2) {
        r.aisles.push(x - r.seatWidth / 2 + layout.aisle / 2)
        x += layout.aisle
      }
    })
    r.last = seats.length - 1
  }
  return { rows, seats, topY: rows[rows.length - 1]?.y ?? 0 }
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
