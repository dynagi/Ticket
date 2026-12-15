import { useSyncExternalStore } from 'react'
import type { Movie } from '../../data/cinema/types'
import type { Look } from './hall'
import type { Visit, ZoneId } from './zones'

// The meeting point between the 3D poster gallery and the page over it. The page decides which
// films are shown and when the show starts; the scene says which posters have landed and which one
// is under the pointer.

/** intro: the welcome. count: the screen counts down. launch: posters fly in. done: all in place. */
export type Phase = 'intro' | 'count' | 'launch' | 'done'

export interface Gallery {
  /** The gallery is showing. */
  on: boolean
  films: Movie[]
  look: Look
  /** Changes with the films; a new set launches again. */
  key: string
  phase: Phase
  /** This run opens with the welcome and the countdown. */
  welcome: boolean
  /** Skipped or calm: the posters still to come appear in place instead of flying. */
  quick: boolean
  /** The film whose details show, and that the arrows move from. */
  sel: string | null
  /** The film under the pointer. */
  over: string | null
  /** The film chosen, while its poster flies to the visitor. */
  picked: string | null
  /** How many posters have arrived. */
  landed: number
  /** The wall being visited, or null in the middle of the hall. */
  zone: Visit | null
  /** What each trailer wall shows. */
  screens: Record<ZoneId, Movie[]>
  /** The film on the main wall. */
  feature: Movie | null
  /** A wall's film in focus (pointed at, or chosen on a visited wall); the panel shows it instead of the poster. */
  wall: Movie | null
}

let state: Gallery = { on: false, films: [], look: 'trending', key: '', phase: 'done', welcome: false, quick: false, sel: null, over: null, picked: null, landed: 0, zone: null, screens: { trending: [], soon: [], action: [], heart: [] }, feature: null, wall: null }
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const gallery = {
  get: () => state,
  set(partial: Partial<Gallery>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
  /** What the scene asks of the page: a film to open. */
  acts: { open: (_id: string) => {}, openWall: (_m: Movie) => {}, visit: (_z: Visit | null) => {} },
}
export function useGallery<T>(pick: (s: Gallery) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}

/** Kept between visits within the session: which sets have already flown in, and where the visitor was. */
export const galleryPlace = { look: 'trending' as Look, sel: null as string | null, flown: new Set<string>(), back: false, zone: null as Visit | null, wall: null as string | null }

/** The posters fly in from the lowest rank up, so number one arrives last. */
export const launchOrder = (i: number, n: number) => n - 1 - i
/** Seconds between one launch and the next, and how long a flight takes. */
export const GAP = 0.62
export const FLY = 1.35
