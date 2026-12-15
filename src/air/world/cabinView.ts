// Where the camera stands while a seat is being chosen: high above the aircraft with its roof
// turned to glass, down over one class, or in the seat itself looking out of the window.
// Pure, so the flight between those three places can be checked without a screen.

import type { AirSeat, CabinClass, CabinPlan } from '../data/cabin'

export type CabinView = 'above' | 'class' | 'seat' | 'walk'

export interface Shot {
  pos: [number, number, number]
  look: [number, number, number]
  fov: number
}

/** How far down the cabin a class runs, and the middle of it. */
export function zoneOf(plan: CabinPlan, klass: CabinClass['id']) {
  const mine = plan.seats.filter((s) => s.klass === klass)
  if (!mine.length) return null
  const pitch = plan.classes.find((k) => k.id === klass)?.pitch ?? 0.8
  const from = Math.min(...mine.map((s) => s.z)) - pitch * 0.6
  const to = Math.max(...mine.map((s) => s.z)) + pitch * 0.6
  return { from, to, mid: (from + to) / 2, deep: to - from }
}

/** The whole aircraft from above and off to one side, the way it is first shown. */
export function aboveShot(plan: CabinPlan): Shot {
  const mid = plan.length / 2
  const L = plan.length
  // Far enough off the nose that nose and tail both sit inside the frame.
  return {
    pos: [L * 0.45, L * 0.5, mid - L * 0.95],
    look: [0, 0.8, mid],
    fov: 55,
  }
}

/** Over one class, close enough to read its seats but still outside the roof. */
export function classShot(plan: CabinPlan, klass: CabinClass['id']): Shot {
  const zone = zoneOf(plan, klass)
  if (!zone) return aboveShot(plan)
  return {
    pos: [plan.width * 1.15, 5.2 + zone.deep * 0.2, zone.mid - zone.deep * 0.75],
    look: [0, 0.6, zone.mid],
    fov: 52,
  }
}

/** In the seat, looking out of its window: what you would really see from it. */
export function seatShot(plan: CabinPlan, seat: AirSeat): Shot {
  const side = seat.x < 0 ? -1 : 1
  const wall = (plan.width / 2) * side
  return {
    // Over the traveller's shoulder: behind the seat, a little above it and off the aisle side, so
    // you see them sitting there with the window beyond.
    pos: [seat.x - side * 0.46, 1.52, seat.z - 1.05],
    look: [wall * 1.9, 0.95, seat.z + 1.35],
    fov: 62,
  }
}

/** The shot for the view the cabin is in. */
export function shotFor(plan: CabinPlan, view: CabinView, klass: CabinClass['id'] | null, seat: AirSeat | null): Shot {
  if (view === 'seat' && seat) return seatShot(plan, seat)
  if (view === 'class' && klass) return classShot(plan, klass)
  return aboveShot(plan)
}

/** How see-through the roof is in each view: glass from outside, solid once you are inside. */
export const roofGlass = (view: CabinView) => (view === 'seat' || view === 'walk' ? 1 : view === 'class' ? 0.1 : 0.06)

/** The cheapest free seat in a class, which is the price its label shows. */
export function fromPrice(plan: CabinPlan, klass: CabinClass['id']) {
  const free = plan.seats.filter((s) => s.klass === klass && !s.taken)
  const any = free.length ? free : plan.seats.filter((s) => s.klass === klass)
  return any.length ? Math.min(...any.map((s) => s.rupees)) : 0
}

/** How many seats are left in a class. */
export const freeIn = (plan: CabinPlan, klass: CabinClass['id']) =>
  plan.seats.filter((s) => s.klass === klass && !s.taken).length
