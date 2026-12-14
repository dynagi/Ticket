// The seat plan of one show: rows, classes, prices and which seats are already taken.
// Worked out from the show's own id, so the same show always has the same plan and the same
// seats are gone — a link to a show keeps meaning the same thing.
// Plain numbers only, so the 3D auditorium and the plain list both read it.

import { seeded } from './random'
import type { Availability, Show } from './types'

export type SeatClass = 'classic' | 'prime' | 'recliner'

export interface Seat {
  /** A2, H14, and so on. */
  id: string
  row: string
  /** Seat number along the row, from 1 at the left. */
  number: number
  /** Which row, counted from the screen. */
  rowAt: number
  /** Which place across the hall, counted from the left, aisles included. */
  colAt: number
  kind: SeatClass
  price: number
  taken: boolean
  /** A pair kept together: a couple seat on the back row. */
  couple: boolean
}

export interface SeatRow {
  name: string
  rowAt: number
  kind: SeatClass
  seats: Seat[]
}

export interface SeatPlan {
  rows: SeatRow[]
  /** Where the gangways run, as places across the hall. */
  aisles: number[]
  /** Widest row, in places. */
  width: number
  classes: { kind: SeatClass; label: string; price: number; note: string }[]
  /** Seats left, and how many there are in all. */
  free: number
  total: number
}

const LETTERS = 'ABCDEFGHJKLMNPQRS'
/** Rows from the screen back: the class each belongs to. The last row is couple seats. */
const SHAPE: { kind: SeatClass; rows: number; wide: number }[] = [
  { kind: 'classic', rows: 5, wide: 18 },
  { kind: 'prime', rows: 6, wide: 20 },
  { kind: 'recliner', rows: 3, wide: 14 },
]
/** What each class costs, against the show's own price. */
const COST: Record<SeatClass, number> = { classic: 0, prime: 70, recliner: 190 }
const LABEL: Record<SeatClass, string> = { classic: 'Classic', prime: 'Prime', recliner: 'Recliner' }
const NOTE: Record<SeatClass, string> = {
  classic: 'Near the screen',
  prime: 'The middle of the hall',
  recliner: 'Reclining, at the back',
}

/** How full the hall is, from how the show is selling. */
const BUSY: Record<Availability, number> = { available: 0.22, fast: 0.46, almost: 0.74, soldout: 1 }

/** Seats either side of the middle are wanted first, so a hall fills from the centre out. */
function wanted(rowAt: number, colAt: number, width: number, rows: number) {
  const across = 1 - Math.abs(colAt - (width - 1) / 2) / (width / 2)
  // The best seats are two thirds of the way back.
  const along = 1 - Math.abs(rowAt - rows * 0.62) / rows
  return across * 0.55 + along * 0.45
}

export function seatPlan(show: Pick<Show, 'id' | 'price' | 'availability'>): SeatPlan {
  const rand = seeded(`seats:${show.id}`)
  const width = Math.max(...SHAPE.map((s) => s.wide))
  const rowCount = SHAPE.reduce((n, s) => n + s.rows, 0)
  // Two gangways, a third of the way in from each side.
  const aisles = [Math.round(width / 3), Math.round((width * 2) / 3)]
  const full = BUSY[show.availability]

  const rows: SeatRow[] = []
  let rowAt = 0
  let free = 0
  let total = 0
  for (const part of SHAPE) {
    for (let i = 0; i < part.rows; i++, rowAt++) {
      const name = LETTERS[rowAt]
      const couple = part.kind === 'recliner' && i === part.rows - 1
      // Narrower rows are centred, so the hall keeps its shape.
      const indent = Math.round((width - part.wide) / 2)
      const seats: Seat[] = []
      let number = 1
      for (let c = 0; c < width; c++) {
        if (c < indent || c >= indent + part.wide) continue
        if (aisles.includes(c)) continue
        // A couple row has half as many, each twice as wide.
        if (couple && (c - indent) % 2 === 1) continue
        const price = show.price + COST[part.kind] + (couple ? 120 : 0)
        const taken = show.availability === 'soldout' || rand() < full * (0.45 + wanted(rowAt, c, width, rowCount) * 1.15)
        seats.push({ id: `${name}${number}`, row: name, number, rowAt, colAt: c, kind: part.kind, price, taken, couple })
        number++
        total++
        if (!taken) free++
      }
      rows.push({ name, rowAt, kind: part.kind, seats })
    }
  }

  const classes = SHAPE.map((s) => ({ kind: s.kind, label: LABEL[s.kind], price: show.price + COST[s.kind], note: NOTE[s.kind] }))
  return { rows, aisles, width, classes, free, total }
}

/** Every seat of a plan, as one list. */
export const allSeats = (plan: SeatPlan): Seat[] => plan.rows.flatMap((r) => r.seats)

/**
 * Finds a run of free seats side by side, for "pick the best for me". `score` says what best
 * means; the 3D hall passes how well each seat sees the screen, which is what a visitor means.
 */
export function bestSeats(plan: SeatPlan, howMany: number, score?: (seat: Seat) => number): Seat[] {
  const rowCount = plan.rows.length
  const rate = score ?? ((s: Seat) => wanted(s.rowAt, s.colAt, plan.width, rowCount))
  let best: { seats: Seat[]; score: number } | null = null
  for (const row of plan.rows) {
    for (let i = 0; i + howMany <= row.seats.length; i++) {
      const run = row.seats.slice(i, i + howMany)
      // Side by side means no gangway in between.
      if (run.some((s) => s.taken)) continue
      if (run[run.length - 1].colAt - run[0].colAt !== howMany - 1) continue
      const total = run.reduce((n, s) => n + rate(s), 0) / howMany
      if (!best || total > best.score) best = { seats: run, score: total }
    }
  }
  return best?.seats ?? []
}
