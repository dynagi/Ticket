// Everything the station journey holds: what has been chosen, where the visitor is standing, and
// what the window in front of them is doing. One store, read by the 3D station and the panels over
// it, so clicking a pin on the route map and choosing from the list are the same act.

import { useSyncExternalStore } from 'react'
import { choose, emptyChoices, type Choices, type Step } from './journey'
import { dayKey, trainBy, type ClassId, type Train } from './data/trains'

export type CoachView = 'above' | 'berth'

interface Rail extends Choices {
  /** Where in the station the visitor is. */
  step: Step
  /** Where they are standing, and which way they face (0 faces +z, out to the street). */
  x: number
  z: number
  angle: number
  /** The on-screen thumb pad: -1 to 1 each way, and turning. */
  pad: { x: number; y: number }
  turn: number
  /** A guided walk is running to this place; the camera is driving itself. */
  walkingTo: Step | null
  /** The window or stall the visitor is close enough to use. */
  at: Step | null
  /** What is under the pointer, for the label that follows it. */
  over: string | null
  /** The world has drawn its first frame. */
  ready: boolean
  /** The UPI machine is waiting for the bank, then has said yes. */
  tapping: boolean
  /** How the coach is being looked at: from above with its roof off, or from the berth. */
  coachView: CoachView
  /** The berth under the pointer in the coach. */
  overBerth: number | null
  /** The berth is taken and the journey is done; the train pulls out. */
  booked: boolean
}

const start: Rail = {
  ...emptyChoices(dayKey()),
  step: 'forecourt',
  x: 0, z: 36, angle: Math.PI,
  pad: { x: 0, y: 0 }, turn: 0,
  walkingTo: null, at: null, over: null, ready: false,
  tapping: false, coachView: 'above', overBerth: null, booked: false,
}

let state: Rail = start
const listeners = new Set<() => void>()

export const rail = {
  get: () => state,
  set(partial: Partial<Rail>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
  /** Start again from the forecourt, as a new visitor would. */
  reset() {
    rail.set({ ...start, day: dayKey(), ready: state.ready })
  },
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export function useRail<T>(pick: (s: Rail) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}

/** Change the trip; whatever was built on the old one is let go. */
export function plan(change: Partial<Pick<Choices, 'day' | 'to' | 'train' | 'klass'>>) {
  const s = rail.get()
  rail.set({ ...choose(s, change), coachView: 'above', overBerth: null })
}

export const takeTrain = (train: Train, klass?: ClassId | null) =>
  plan({ to: train.to, train, klass: klass ?? (train.classes.find((k) => (train.left[k] ?? 0) > 0) ?? null) })

/** Take a berth: the camera goes down into it. */
export const takeBerth = (coach: string, berth: number) =>
  rail.set({ coach, berth, coachView: 'berth', overBerth: null })

export function toggleSnack(id: string) {
  const snacks = state.snacks.includes(id) ? state.snacks.filter((m) => m !== id) : [...state.snacks, id]
  rail.set({ snacks, paid: false })
}

// While developing, the journey can be driven from the browser console:
// `takeTrain(trainBy('22221', rail.get().day), '3A')`, `rail.set({ walkingTo: 'board' })`.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { rail, takeTrain, takeBerth, trainBy })
}
