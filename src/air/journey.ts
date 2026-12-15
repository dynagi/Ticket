// The journey through the terminal, as rules rather than screens: which counter comes next, what
// each one needs before it will let you past, and what the whole trip adds up to.
// Nothing here knows about React or three.js, so it can be checked on its own.

import type { Flight } from './data/flights'

export type Step = 'ticket' | 'baggage' | 'food' | 'coupons' | 'payment' | 'gate' | 'bus' | 'cabin'

export const STEPS: Step[] = ['ticket', 'baggage', 'food', 'coupons', 'payment', 'gate', 'bus', 'cabin']

export const STEP_NAMES: Record<Step, string> = {
  ticket: 'Ticket counter',
  baggage: 'Baggage drop',
  food: 'Food counter',
  coupons: 'Coupons desk',
  payment: 'Payment counter',
  gate: 'Boarding gate',
  bus: 'Apron bus',
  cabin: 'On board',
}

/** Checked baggage included with every fare, in kilograms. */
export const BAG_ALLOWANCE = 15

export interface BagBand {
  /** Extra kilograms this band buys. */
  extra: number
  rupees: number
}

export const BAG_BANDS: BagBand[] = [
  { extra: 5, rupees: 1200 },
  { extra: 10, rupees: 2100 },
  { extra: 20, rupees: 3600 },
]

/** What it costs at the gate instead, per kilogram, if the bag is still over. */
export const EXCESS_PER_KG = 525

export interface Meal {
  id: string
  name: string
  note: string
  rupees: number
  veg: boolean
}

export const MEALS: Meal[] = [
  { id: 'thali', name: 'Veg thali', note: 'Dal, two sabzi, rice, four rotis', rupees: 520, veg: true },
  { id: 'biryani', name: 'Chicken biryani', note: 'Hyderabadi, with raita', rupees: 680, veg: false },
  { id: 'paneer', name: 'Paneer wrap', note: 'Kathi roll, mint chutney', rupees: 340, veg: true },
  { id: 'idli', name: 'Idli sambar', note: 'Three idli, coconut chutney', rupees: 260, veg: true },
  { id: 'sandwich', name: 'Grilled sandwich', note: 'Cheese and chilli', rupees: 290, veg: true },
  { id: 'chai', name: 'Masala chai', note: 'Served hot in a cup', rupees: 90, veg: true },
  { id: 'coffee', name: 'Filter coffee', note: 'Strong, with a dash', rupees: 140, veg: true },
  { id: 'sweet', name: 'Gulab jamun', note: 'Two pieces, warm', rupees: 180, veg: true },
]

export const mealBy = (id: string) => MEALS.find((m) => m.id === id) ?? null

export interface Coupon {
  code: string
  blurb: string
  /** Taken off as a fraction of the fare and extras. */
  cut: number
  /** The most it can take off. */
  cap: number
  /** The bill has to reach this before the coupon works. */
  from: number
}

export const COUPONS: Coupon[] = [
  { code: 'FIRSTFLY', blurb: '12% off your first trip', cut: 0.12, cap: 1500, from: 2500 },
  { code: 'MONSOON25', blurb: '25% off, up to ₹900', cut: 0.25, cap: 900, from: 4000 },
  { code: 'AURA500', blurb: 'Flat ₹500 off above ₹6,000', cut: 1, cap: 500, from: 6000 },
  { code: 'LOUNGE10', blurb: '10% off food and bags', cut: 0.1, cap: 700, from: 1200 },
]

export const couponBy = (code: string) => COUPONS.find((c) => c.code === code) ?? null

/** Everything the visitor has chosen so far. */
export interface Choices {
  from: string | null
  to: string | null
  flight: Flight | null
  /** What the bag weighed on the scale. */
  bagKg: number
  /** Extra kilograms bought at the baggage counter. */
  bagExtra: number
  meals: string[]
  coupon: string | null
  paid: boolean
  seat: string | null
  /** What the seat costs, which depends on its class. */
  seatRupees: number
}

export const emptyChoices = (): Choices => ({
  from: null, to: null, flight: null, bagKg: 12, bagExtra: 0, meals: [], coupon: null, paid: false, seat: null, seatRupees: 0,
})

/** Kilograms over the allowance after any band bought. */
export const overweight = (c: Choices) => Math.max(0, Math.round((c.bagKg - BAG_ALLOWANCE - c.bagExtra) * 10) / 10)

export interface Line {
  label: string
  rupees: number
}

/** The bill, line by line, in the order it is printed on the receipt. */
export function bill(c: Choices): { lines: Line[]; discount: number; total: number } {
  const lines: Line[] = []
  if (c.flight) lines.push({ label: `Fare · ${c.flight.number}`, rupees: c.seatRupees || c.flight.fare })
  if (c.bagExtra) lines.push({ label: `Extra baggage · ${c.bagExtra} kg`, rupees: BAG_BANDS.find((b) => b.extra === c.bagExtra)?.rupees ?? 0 })
  const over = overweight(c)
  if (over > 0) lines.push({ label: `Excess at the gate · ${over} kg`, rupees: Math.round(over * EXCESS_PER_KG) })
  for (const id of c.meals) {
    const meal = mealBy(id)
    if (meal) lines.push({ label: meal.name, rupees: meal.rupees })
  }
  const before = lines.reduce((n, l) => n + l.rupees, 0)
  const coupon = c.coupon ? couponBy(c.coupon) : null
  const discount = coupon && before >= coupon.from ? Math.min(coupon.cap, Math.round(before * coupon.cut)) : 0
  const tax = Math.round((before - discount) * 0.05)
  if (tax) lines.push({ label: 'Taxes and airport fees', rupees: tax })
  return { lines, discount, total: Math.max(0, before - discount + tax) }
}

/** Whether a coupon can be used on this bill, and why not when it cannot. */
export function couponFits(c: Choices, code: string): { ok: boolean; why: string } {
  const coupon = couponBy(code)
  if (!coupon) return { ok: false, why: 'No such code' }
  const before = bill({ ...c, coupon: null }).lines.reduce((n, l) => n + l.rupees, 0)
  if (before < coupon.from) return { ok: false, why: `Spend ₹${coupon.from.toLocaleString('en-IN')} to use this` }
  return { ok: true, why: `Saves ₹${Math.min(coupon.cap, Math.round(before * coupon.cut)).toLocaleString('en-IN')}` }
}

/** What is still missing before a step can be left behind. */
export function blocking(step: Step, c: Choices): string | null {
  switch (step) {
    case 'ticket':
      return c.flight ? null : 'Pick a flight at the desk'
    case 'baggage':
      return overweight(c) > 0 ? `Your bag is ${overweight(c)} kg over — add weight or pay at the gate` : null
    case 'food':
    case 'coupons':
      return null
    case 'payment':
      return c.paid ? null : 'Tap your card on the terminal'
    case 'gate':
    case 'bus':
      return null
    case 'cabin':
      return c.seat ? null : 'Choose a seat'
  }
}

/** Steps are opened in order; a step is open once everything before it is settled. */
export function reachable(step: Step, c: Choices): boolean {
  const upto = STEPS.slice(0, STEPS.indexOf(step))
  // Overweight baggage is a warning, not a wall: you may pay for it at the gate.
  return upto.every((s) => (s === 'baggage' ? true : blocking(s, c) === null))
}

/** The next counter to walk to, or null at the end of the journey. */
export function nextStep(step: Step, c: Choices): Step | null {
  if (blocking(step, c) && step !== 'baggage') return null
  return STEPS[STEPS.indexOf(step) + 1] ?? null
}

export const stepAt = (path: string): Step | null => {
  const last = path.split('/').filter(Boolean)[1]
  return STEPS.includes(last as Step) ? (last as Step) : null
}
