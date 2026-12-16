// The inside of the aircraft: which classes it carries, where every seat sits in metres, and
// which seats have gone. Pure, so the 3D cabin and the seat list agree down to the centimetre.

import type { Flight } from './flights'

export interface CabinClass {
  id: 'first' | 'business' | 'premium' | 'economy'
  name: string
  /** Row pitch in metres: how far apart the rows are. */
  pitch: number
  /** Seat width in metres. */
  wide: number
  /** What a seat costs against the economy fare. */
  times: number
  /** The row numbers this class fills, both ends included. */
  rows: [number, number]
  /** Seat letters across the cabin; a space is an aisle. */
  layout: string
  /** How full this class tends to be. */
  busy: number
}

/** Aisle width in metres. */
export const AISLE = 0.52

const NARROW: CabinClass[] = [
  { id: 'business', name: 'Business', pitch: 1.12, wide: 0.56, times: 3.1, rows: [1, 3], layout: 'AC DF', busy: 0.42 },
  { id: 'premium', name: 'Premium', pitch: 0.92, wide: 0.47, times: 1.65, rows: [5, 8], layout: 'ABC DEF', busy: 0.55 },
  { id: 'economy', name: 'Economy', pitch: 0.79, wide: 0.45, times: 1, rows: [10, 32], layout: 'ABC DEF', busy: 0.72 },
]

/**
 * The jumbo's main deck, as a 747-200 flew it: first class in the nose, then business, a short
 * premium cabin, and economy ten abreast — three, four, three — with two aisles. There is no seat
 * I, as on the real aircraft, where it reads too much like a one.
 */
const WIDE: CabinClass[] = [
  { id: 'first', name: 'First', pitch: 1.95, wide: 0.78, times: 6.4, rows: [1, 2], layout: 'A DG K', busy: 0.3 },
  { id: 'business', name: 'Business', pitch: 1.3, wide: 0.6, times: 3.4, rows: [4, 9], layout: 'AC DEG JK', busy: 0.46 },
  { id: 'premium', name: 'Premium', pitch: 0.97, wide: 0.5, times: 1.8, rows: [11, 14], layout: 'AC DEFG JK', busy: 0.58 },
  { id: 'economy', name: 'Economy', pitch: 0.81, wide: 0.45, times: 1, rows: [16, 44], layout: 'ABC DEFG HJK', busy: 0.76 },
]

/** Room between the window seats and the curve of the wall: a jumbo's cabin is wide, and feels it. */
const SIDE_ROOM = { narrow: 0.5, wide: 0.6 }

export const classesOf = (flight: Flight) => (flight.cabin === 'wide' ? WIDE : NARROW)

export interface AirSeat {
  id: string
  row: number
  letter: string
  klass: CabinClass['id']
  /** Across the cabin in metres, 0 at the centre line. */
  x: number
  /** Down the cabin in metres from the forward bulkhead, growing aft. */
  z: number
  taken: boolean
  /** Against a wall, so there is something to look at. */
  window: boolean
  /** Next to an aisle, so you can get out without asking. */
  aisle: boolean
  /** In front of a bulkhead or an exit, so there is room to stretch. */
  legroom: boolean
  rupees: number
}

export interface CabinPlan {
  flight: Flight
  classes: CabinClass[]
  seats: AirSeat[]
  /** Inside width and length of the tube, in metres. */
  width: number
  length: number
  /** Rows where an over-wing exit interrupts the cabin. */
  exits: number[]
}

/** Seat letters and their distance from the centre line, for one layout string. */
export function acrossCabin(layout: string, wide: number) {
  const slots = [...layout]
  const total = slots.reduce((n, c) => n + (c === ' ' ? AISLE : wide), 0)
  let at = -total / 2
  const out: { letter: string; x: number; window: boolean; aisle: boolean }[] = []
  slots.forEach((c, i) => {
    const w = c === ' ' ? AISLE : wide
    if (c !== ' ') {
      out.push({
        letter: c,
        x: at + w / 2,
        window: i === 0 || i === slots.length - 1,
        aisle: slots[i - 1] === ' ' || slots[i + 1] === ' ',
      })
    }
    at += w
  })
  return out
}

function rng(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return ((h >>> 0) % 100000) / 100000
  }
}

/** Every seat on a flight, with the ones already gone marked. */
export function cabinPlan(flight: Flight): CabinPlan {
  const classes = classesOf(flight)
  const exits = flight.cabin === 'wide' ? [15, 28] : [9, 22]
  const seats: AirSeat[] = []
  let z = 0
  let widest = 0
  for (const klass of classes) {
    const across = acrossCabin(klass.layout, klass.wide)
    widest = Math.max(widest, across[across.length - 1].x - across[0].x + klass.wide + SIDE_ROOM[flight.cabin])
    const [first, last] = klass.rows
    // A step back between classes, so the divider has somewhere to stand.
    z += klass.pitch * 0.9
    for (let row = first; row <= last; row++) {
      const roomy = row === first || exits.includes(row)
      for (const seat of across) {
        const r = rng(`${flight.id}-${row}${seat.letter}`)
        const rupees = Math.round((flight.fare * klass.times * (seat.window || seat.aisle ? 1.04 : 1) + (roomy ? 420 : 0)) / 10) * 10
        seats.push({
          id: `${row}${seat.letter}`,
          row,
          letter: seat.letter,
          klass: klass.id,
          x: seat.x,
          z,
          taken: r() < klass.busy,
          window: seat.window,
          aisle: seat.aisle,
          legroom: roomy,
          rupees,
        })
      }
      z += klass.pitch + (exits.includes(row) ? 0.38 : 0)
    }
  }
  return { flight, classes, seats, width: widest, length: z + 1.2, exits }
}

export const seatBy = (plan: CabinPlan, id: string) => plan.seats.find((s) => s.id === id) ?? null
export const freeSeats = (plan: CabinPlan) => plan.seats.filter((s) => !s.taken)

/** How good a seat is to sit in, 0 to 1: a window with legroom and no neighbour at the aisle. */
export function seatQuality(seat: AirSeat) {
  const klass = seat.klass === 'first' ? 1 : seat.klass === 'business' ? 0.82 : seat.klass === 'premium' ? 0.6 : 0.38
  return Math.min(1, klass + (seat.window ? 0.12 : 0) + (seat.aisle ? 0.07 : 0) + (seat.legroom ? 0.1 : 0))
}

/** The best free seats of a class, kept together in a row where that is possible. */
export function bestSeats(plan: CabinPlan, klass: CabinClass['id'], howMany: number) {
  const free = freeSeats(plan).filter((s) => s.klass === klass)
  const byRow = new Map<number, AirSeat[]>()
  for (const s of free) byRow.set(s.row, [...(byRow.get(s.row) ?? []), s])
  let best: AirSeat[] = []
  let score = -1
  for (const row of byRow.values()) {
    const run = [...row].sort((a, b) => a.x - b.x)
    for (let i = 0; i + howMany <= run.length; i++) {
      const group = run.slice(i, i + howMany)
      // Only count them as together if they really touch.
      const touching = group.every((s, k) => k === 0 || Math.abs(s.x - group[k - 1].x) < 0.9)
      if (!touching) continue
      const worth = group.reduce((n, s) => n + seatQuality(s), 0) / howMany
      if (worth > score) [best, score] = [group, worth]
    }
  }
  if (best.length) return best
  return [...free].sort((a, b) => seatQuality(b) - seatQuality(a)).slice(0, howMany)
}
