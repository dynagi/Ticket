import { createContext, useContext } from 'react'
import type { Director } from './camera/director'

/** Draw less on weaker devices: no bloom, fewer dust motes, lower resolution. */
export type Quality = 'high' | 'low'

export interface TheatreRuntime {
  director: Director
  quality: Quality
}

export const TheatreContext = createContext<TheatreRuntime | null>(null)

export function useRuntime(): TheatreRuntime {
  const r = useContext(TheatreContext)
  if (!r) throw new Error('useRuntime must be used inside the theatre')
  return r
}
