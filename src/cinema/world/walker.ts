// Where the visitor is standing in the theatre district, and the touch pad that moves them.
// The 3D world writes the position; the minimap and the on-screen pad read and write it, so the
// interface outside the canvas and the walk inside it stay in step.

import { useSyncExternalStore } from 'react'
import type { CityPlan } from '../../city/theatreCity'

interface Walk {
  x: number
  z: number
  /** Which way they are looking, in radians; 0 looks north. */
  angle: number
  /** The on-screen pad: -1 to 1 each way. Untouched on a keyboard. */
  pad: { x: number; y: number }
  /** Turning from the on-screen pad: -1 to 1. */
  turn: number
  /** The district's layout, once the world has worked it out. */
  plan: CityPlan | null
  /**
   * Where to pick the walk up again, after a trip into a cinema and back out. Kept with the city
   * it belongs to, so another city always starts at its own plaza.
   */
  spot: { cityId: string; x: number; z: number; angle: number } | null
}

let state: Walk = { x: 0, z: 0, angle: 0, pad: { x: 0, y: 0 }, turn: 0, plan: null, spot: null }
const listeners = new Set<() => void>()

export const walker = {
  get: () => state,
  set(partial: Partial<Walk>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export function useWalker<T>(pick: (s: Walk) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}
