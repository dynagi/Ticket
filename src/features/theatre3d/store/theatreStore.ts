// What the panels over the theatre show: which step you are at, which seat is yours, the
// tier in focus, the lights, the sound. Changed by clicks and by the camera finishing a move,
// never every frame. One store per theatre on screen, shared through context like the site's
// other stores (no zustand: the site uses useSyncExternalStore throughout).

import { createContext, useContext, useSyncExternalStore } from 'react'
import type { TierKey } from '../config/theatreLayout'

export type Mode = 'lobby' | 'walk' | 'fly' | 'overview' | 'seated'

export interface TheatreState {
  mode: Mode
  /** The seat you are flying to or sitting in, by index; -1 for none. */
  selected: number
  /** The seat held for you after booking; -1 for none. */
  held: number
  focusTier: TierKey | null
  /** Lights turned up by hand while seated. */
  lightsUp: boolean
  muted: boolean
  speakerView: boolean
  spinning: boolean
  /** The question over the theatre before you go in. */
  intro: boolean
  bookOpen: boolean
  hint: string | null
  toast: { text: string; id: number } | null
  /** The first frame has been drawn. */
  ready: boolean
  /** A trailer file you picked, as an object URL; null shows the film's own. */
  ownTrailer: string | null
  /** The auditorium's name, such as Audi 3. */
  hallName: string
}

export const initialTheatre: TheatreState = {
  mode: 'lobby',
  selected: -1,
  held: -1,
  focusTier: null,
  lightsUp: false,
  muted: false,
  speakerView: false,
  spinning: false,
  intro: true,
  bookOpen: false,
  hint: null,
  toast: null,
  ready: false,
  ownTrailer: null,
  hallName: 'Audi 3',
}

export type TheatreStore = ReturnType<typeof createTheatreStore>

export function createTheatreStore() {
  let state = initialTheatre
  const listeners = new Set<() => void>()
  let toasts = 0
  const store = {
    get: () => state,
    set(partial: Partial<TheatreState>) {
      state = { ...state, ...partial }
      listeners.forEach((l) => l())
    },
    toast(text: string) {
      store.set({ toast: { text, id: ++toasts } })
    },
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => void listeners.delete(fn)
    },
  }
  return store
}

export const TheatreStoreContext = createContext<TheatreStore | null>(null)

export function useTheatreStore(): TheatreStore {
  const s = useContext(TheatreStoreContext)
  if (!s) throw new Error('useTheatreStore must be used inside the theatre')
  return s
}

/** Reads one part of the theatre state and re-renders when it changes. */
export function useTheatre<T>(pick: (s: TheatreState) => T): T {
  const store = useTheatreStore()
  return useSyncExternalStore(store.subscribe, () => pick(store.get()))
}
