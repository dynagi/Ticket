import { useSyncExternalStore } from 'react'
import type { CitySummary, Movie, Theatre } from '../../data/cinema/types'

// The meeting point between the cinema pages and the 3D worlds behind them. Pages say what to
// show; worlds call back through `acts` when something in the scene is clicked.

export interface GalleryRow {
  id: string
  label: string
  films: Movie[]
}

interface Stage {
  cities: CitySummary[]
  cityAt: number
  rows: GalleryRow[]
  row: number
  filmAt: number
  movie: Movie | null
  theatres: Theatre[]
  theatre: string | null
  lit: string | null
  /** The cinema whose doors the visitor is standing at, while walking the district. */
  near: string | null
  /** Walking the theatre district on foot, instead of looking at it from above. */
  walk: boolean
  /** A cinema whose doors are opening while the camera walks in. */
  entering: string | null
  /** The cinema you are standing inside: its foyer is showing. */
  inside: string | null
  here: { lat: number; lng: number } | null
  /** Playing the goodbye move before the next stage. */
  leaving: boolean
  /** The current world has drawn its first frame. */
  ready: boolean
  /** A trailer is playing on the big screen, so everything else makes room. */
  watching: boolean
  /** Covered by page content, so there is nothing to draw. */
  covered: boolean
}

let state: Stage = {
  cities: [], cityAt: 0, rows: [], row: 0, filmAt: 0, movie: null, theatres: [], theatre: null, lit: null, near: null, walk: false, entering: null, inside: null, here: null, leaving: false, ready: false, watching: false, covered: false,
}
const listeners = new Set<() => void>()

export const stage = {
  get: () => state,
  set(partial: Partial<Stage>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export function useStage<T>(pick: (s: Stage) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}

const nothing = () => undefined
/** What the current page does when the visitor acts on the 3D scene. */
export const acts = {
  turn: nothing as (by: number) => void,
  pick: nothing as (id: string) => void,
  hover: nothing as (id: string | null) => void,
}
export function listen(next: Partial<typeof acts>) {
  Object.assign(acts, next)
  return () => void Object.assign(acts, { turn: nothing, pick: nothing, hover: nothing })
}

/** The film clicked in the lobby, so the gallery can open on it after a city is chosen. */
export const wish: {
  film: string | null
  /** It was chosen, not just looked at: once there is a city, go straight to its page. */
  open: boolean
  /** Straight on to its theatres, as the visitor asked to book. */
  book?: boolean
} = { film: null, open: false }
