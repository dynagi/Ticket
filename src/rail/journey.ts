// The journey through the station, as rules rather than screens: which part of CSMT comes next,
// what each one needs before it will let you past, and what the ticket adds up to.
// Nothing here knows about React or three.js, so it can be checked on its own.

import { CLASSES, fareFor, type ClassId, type Train } from './data/trains'

export type Step = 'forecourt' | 'booking' | 'chai' | 'payment' | 'board' | 'platform' | 'coach'

export const STEPS: Step[] = ['forecourt', 'booking', 'chai', 'payment', 'board', 'platform', 'coach']

export const STEP_NAMES: Record<Step, string> = {
  forecourt: 'Forecourt',
  booking: 'Star Chamber',
  chai: 'Chai stall',
  payment: 'Payment window',
  board: 'Departure board',
  platform: 'Platform',
  coach: 'On board',
}

export interface Snack {
  id: string
  name: string
  note: string
  rupees: number
}

/** What the stall sells, for now or for the journey. */
export const SNACKS: Snack[] = [
  { id: 'chai', name: 'Cutting chai', note: 'Half a glass, strong and sweet', rupees: 15 },
  { id: 'vadapav', name: 'Vada pav', note: 'With dry garlic chutney', rupees: 25 },
  { id: 'samosa', name: 'Samosa', note: 'Two, with tamarind', rupees: 30 },
  { id: 'poha', name: 'Kanda poha', note: 'Onion, peanuts, a lemon wedge', rupees: 40 },
  { id: 'water', name: 'Rail Neer', note: 'A litre, sealed', rupees: 15 },
  { id: 'chips', name: 'Banana chips', note: 'A packet for the ghats', rupees: 50 },
  { id: 'thali', name: 'Journey thali', note: 'Packed: dal, sabzi, rice, chapatis', rupees: 150 },
  { id: 'biryani', name: 'Veg biryani', note: 'Packed, with raita', rupees: 170 },
]

export const snackBy = (id: string) => SNACKS.find((s) => s.id === id) ?? null

/** Booking fee on every ticket. */
export const BOOKING_FEE = 20
/** GST on the fare of an air-conditioned class. */
export const AC_GST = 0.05

/** Everything the visitor has chosen so far. */
export interface Choices {
  /** The date of travel, as a key. */
  day: string
  to: string | null
  train: Train | null
  klass: ClassId | null
  snacks: string[]
  paid: boolean
  coach: string | null
  berth: number | null
}

export const emptyChoices = (day = ''): Choices => ({
  day, to: null, train: null, klass: null, snacks: [], paid: false, coach: null, berth: null,
})

export interface Line {
  label: string
  rupees: number
}

/** The ticket, line by line, in the order it is printed. */
export function bill(c: Choices): { lines: Line[]; total: number } {
  const lines: Line[] = []
  if (c.train && c.klass) {
    const fare = fareFor(c.train, c.klass, c.train.km)
    lines.push({ label: `Fare · ${c.train.number} · ${c.klass}`, rupees: fare })
    if (CLASSES[c.klass].ac) lines.push({ label: 'GST on AC fare', rupees: Math.round(fare * AC_GST) })
    lines.push({ label: 'Booking fee', rupees: BOOKING_FEE })
  }
  for (const id of c.snacks) {
    const s = snackBy(id)
    if (s) lines.push({ label: s.name, rupees: s.rupees })
  }
  return { lines, total: lines.reduce((n, l) => n + l.rupees, 0) }
}

/** Whether a class can still be booked on a train. */
export const hasRoom = (t: Train, k: ClassId) => t.classes.includes(k) && (t.left[k] ?? 0) > 0

/** What is still missing before a step can be left behind. */
export function blocking(step: Step, c: Choices): string | null {
  switch (step) {
    case 'forecourt':
      return c.day ? null : 'Pick a day to travel'
    case 'booking':
      if (!c.train) return 'Choose a train at the window'
      if (!c.klass) return 'Choose a class'
      return hasRoom(c.train, c.klass) ? null : `${c.klass} is full on this train`
    case 'chai':
      return null
    case 'payment':
      return c.paid ? null : 'Pay at the window'
    case 'board':
    case 'platform':
      return null
    case 'coach':
      return c.berth ? null : 'Choose a berth'
  }
}

/** Steps open in order; a step is open once everything before it is settled. */
export function reachable(step: Step, c: Choices): boolean {
  return STEPS.slice(0, STEPS.indexOf(step)).every((s) => blocking(s, c) === null)
}

/** The next place to go, or null while this one still wants something, or at the end. */
export function nextStep(step: Step, c: Choices): Step | null {
  if (blocking(step, c)) return null
  return STEPS[STEPS.indexOf(step) + 1] ?? null
}

/** Changing the trip undoes what was built on it: a new train means a new ticket and berth. */
export function choose(c: Choices, change: Partial<Pick<Choices, 'day' | 'to' | 'train' | 'klass'>>): Choices {
  const next = { ...c, ...change }
  const trainChanged = 'train' in change && change.train?.id !== c.train?.id
  const placeChanged = ('day' in change && change.day !== c.day) || ('to' in change && change.to !== c.to)
  if (placeChanged && !('train' in change)) next.train = null
  if (placeChanged || trainChanged) next.klass = 'klass' in change ? change.klass ?? null : null
  // A class the new train does not carry is dropped.
  if (next.train && next.klass && !next.train.classes.includes(next.klass)) next.klass = null
  if (placeChanged || trainChanged || ('klass' in change && change.klass !== c.klass)) {
    next.paid = false
    next.coach = null
    next.berth = null
  }
  return next
}
