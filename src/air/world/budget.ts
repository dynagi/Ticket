// What the machine can afford. The airport is one scene on every device, but a phone or an old
// laptop gets fewer of everything and smaller textures, so the world still arrives rather than
// stalling halfway through loading it.

import { createContext, useContext } from 'react'

export type AirBudget = {
  /** True on anything but a desktop: the thrifty settings. */
  lite: boolean
  /** How much of a texture's full size to draw, 1 being full. */
  texture: number
  /** Travellers crossing the hall. */
  crowd: number
  /** Parked aircraft along the pier, the visitor's always among them. */
  stands: number
  /** Chandeliers down the hall. */
  rings: number
  /** Shadow map side, or 0 for no shadows at all. */
  shadow: number
  /** Whether to build the reflected environment, which costs a cube render on first frame. */
  env: boolean
  /** Whether the floor holds a reflection of the hall. */
  polish: boolean
  /** Decks of cloud under the cabin windows. */
  clouds: number
}

export const FULL: AirBudget = {
  lite: false, texture: 1, crowd: 14, stands: 6, rings: 5, shadow: 2048, env: true, polish: true, clouds: 2,
}
const TABLET: AirBudget = {
  lite: true, texture: 0.5, crowd: 8, stands: 4, rings: 3, shadow: 1024, env: true, polish: false, clouds: 2,
}
const MOBILE: AirBudget = {
  lite: true, texture: 0.25, crowd: 4, stands: 2, rings: 2, shadow: 0, env: false, polish: false, clouds: 1,
}

export const budgetFor = (tier: 'desktop' | 'tablet' | 'mobile'): AirBudget =>
  tier === 'desktop' ? FULL : tier === 'tablet' ? TABLET : MOBILE

const Budget = createContext<AirBudget>(FULL)
export const BudgetProvider = Budget.Provider
export const useBudget = () => useContext(Budget)
