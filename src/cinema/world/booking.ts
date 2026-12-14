// Which seats you have chosen, and where you are looking from. Shared by the 3D auditorium and
// the panel over it, so clicking a seat in the room and ticking it in the list are the same act.

import { useSyncExternalStore } from 'react'
import type { Seat, SeatPlan } from '../../data/cinema/seats'

/** Most seats one booking may hold. */
export const MOST_SEATS = 10

interface Booking {
  /** The show these seats belong to; chosen seats are dropped when it changes. */
  showId: string | null
  plan: SeatPlan | null
  /** Seat ids, in the order they were chosen. */
  chosen: string[]
  /** The seat under the pointer. */
  over: string | null
  /** Sitting in this seat and looking at the screen, instead of seeing the whole hall. */
  sitting: string | null
  /** The hall's lights are down and the trailer is playing. */
  dark: boolean
  /** Paid for. */
  booked: boolean
}

let state: Booking = { showId: null, plan: null, chosen: [], over: null, sitting: null, dark: false, booked: false }
const listeners = new Set<() => void>()

export const booking = {
  get: () => state,
  set(partial: Partial<Booking>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
  /** Starts again for a different show. */
  open(showId: string, plan: SeatPlan) {
    state = { showId, plan, chosen: [], over: null, sitting: null, dark: false, booked: false }
    listeners.forEach((l) => l())
  },
  /** Adds or removes a seat. Taken seats and a full basket are ignored. */
  toggle(seat: Seat) {
    if (seat.taken) return
    const has = state.chosen.includes(seat.id)
    if (!has && state.chosen.length >= MOST_SEATS) return
    booking.set({ chosen: has ? state.chosen.filter((s) => s !== seat.id) : [...state.chosen, seat.id] })
  },
  /** Replaces the choice outright, for "pick the best for me". */
  choose(seats: Seat[]) {
    booking.set({ chosen: seats.map((s) => s.id), sitting: seats[0]?.id ?? null })
  },
  clear() {
    booking.set({ chosen: [], sitting: null })
  },
  /** Calls back on every change, for the 3D hall, which repaints seats without re-rendering. */
  watch(tell: () => void) {
    listeners.add(tell)
    return () => void listeners.delete(tell)
  },
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export function useBooking<T>(pick: (s: Booking) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}

/** The chosen seats themselves, in row order, and what they cost. */
export function chosenSeats(plan: SeatPlan | null, chosen: string[]) {
  if (!plan) return { seats: [], total: 0 }
  const want = new Set(chosen)
  const seats = plan.rows.flatMap((r) => r.seats).filter((s) => want.has(s.id))
  return { seats, total: seats.reduce((n, s) => n + s.price, 0) }
}
