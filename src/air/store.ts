// Everything the terminal journey holds: what has been chosen, where the visitor is standing, and
// what the counter in front of them is doing. One store, read by the 3D world and the panels over
// it, so touching a thing in the scene and ticking it in a list are the same act.

import { useSyncExternalStore } from 'react'
import type { Flight } from './data/flights'
import type { CabinClass } from './data/cabin'
import { emptyChoices, type Choices, type Step } from './journey'
import type { CabinView } from './world/cabinView'

interface Air extends Choices {
  /** The counter the visitor is at. */
  step: Step
  /** Walking between counters on foot, rather than being carried there. */
  walking: boolean
  /** Where they are standing in the concourse, and which way they face (0 looks aft). */
  x: number
  z: number
  angle: number
  /** The on-screen thumb pad: -1 to 1 each way, and turning. */
  pad: { x: number; y: number }
  turn: number
  /** A guided walk is running to this counter; the camera is driving itself. */
  walkingTo: Step | null
  /** The counter the visitor is close enough to use. */
  at: Step | null
  /** What the thing under the pointer is, for the label that follows it. */
  over: string | null
  /** The world has drawn its first frame. */
  ready: boolean
  /** The bag is riding the belt away: the baggage counter's goodbye. */
  belt: boolean
  /** The card terminal is thinking, then has said yes. */
  tapping: boolean
  /** The bus is at the gate and its doors are open. */
  busHere: boolean
  /** While walking the aisle: the free seat you are standing beside. */
  beside: string | null
  /** Which day's flights are showing. */
  day: string
  /** Seats being looked at from inside the cabin rather than along it. */
  sitting: string | null
  /** The seat is paid for and the journey is done. */
  booked: boolean
  /** How the cabin is being looked at: the whole aircraft, one class, or from the seat. */
  cabinView: CabinView
  /** The class under the pointer, whose price is lit. */
  overClass: CabinClass['id'] | null
  /** The class being looked down into. */
  klass: CabinClass['id'] | null
}

const start: Air = {
  ...emptyChoices(),
  step: 'ticket',
  walking: true,
  x: 0, z: 26, angle: Math.PI,
  pad: { x: 0, y: 0 }, turn: 0,
  walkingTo: null, at: null, over: null, ready: false,
  belt: false, tapping: false, busHere: false, beside: null,
  day: '', sitting: null, booked: false, cabinView: 'above', overClass: null, klass: null,
}

let state: Air = start
const listeners = new Set<() => void>()

export const air = {
  get: () => state,
  set(partial: Partial<Air>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
  /** Start again, keeping where the visitor is standing. */
  reset() {
    air.set({ ...emptyChoices(), step: 'ticket', walkingTo: null, belt: false, tapping: false, busHere: false, beside: null, sitting: null, booked: false, cabinView: 'above', overClass: null, klass: null })
  },
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export function useAir<T>(pick: (s: Air) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}

/** Take a flight at the ticket desk, which fixes the fare the rest of the bill is built on. */
export function takeFlight(flight: Flight) {
  air.set({ flight, from: flight.from.code, to: flight.to.code, seatRupees: flight.fare, seat: null, paid: false, cabinView: 'above', klass: null, sitting: null })
}

/** Take a seat: the camera flies down into it, and the fare follows its class. */
export function takeSeat(id: string, rupees: number, klass: CabinClass['id']) {
  air.set({ seat: id, seatRupees: rupees, klass, cabinView: 'seat', sitting: id, paid: false })
}

export function toggleMeal(id: string) {
  const meals = state.meals.includes(id) ? state.meals.filter((m) => m !== id) : [...state.meals, id]
  air.set({ meals, paid: false })
}

// While developing, the journey is reachable from the browser console: `air.set({ step: 'gate' })`,
// `takeFlight(...)` and so on, so a late step can be looked at without walking the whole terminal.
// Vite drops this branch from a production build.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { air, takeFlight, takeSeat })
}
