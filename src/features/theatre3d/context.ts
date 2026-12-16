import { createContext, useContext } from 'react'
import type { Director } from './camera/director'
import type { FormatKey } from './config/formats'

/** Draw less on weaker devices: no bloom or fog sprites, fewer dust motes, lower resolution. */
export type Quality = 'high' | 'low'

export interface TheatreRuntime {
  director: Director
  quality: Quality
  /** The format the show itself is in; you can only book in that hall. */
  showFormat: FormatKey
  /** Rebuilds the theatre as another format's hall. `enter` skips the intro. */
  switchFormat: (format: FormatKey, enter: boolean) => void
}

export const TheatreContext = createContext<TheatreRuntime | null>(null)

export function useRuntime(): TheatreRuntime {
  const r = useContext(TheatreContext)
  if (!r) throw new Error('useRuntime must be used inside the theatre')
  return r
}
