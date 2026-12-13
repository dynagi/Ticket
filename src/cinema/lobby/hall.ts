import { useSyncExternalStore } from 'react'
import type { Movie } from '../../data/cinema/types'
import { bookable } from '../ui/shows'

// The meeting point between the lobby's page and its 3D hall: the page says which films to show,
// the hall says which one is being pointed at.

export type Look = 'featured' | 'trending' | 'now' | 'soon'

export interface Section {
  id: Look
  label: string
  /** One line about what is in it. */
  note: string
  films: Movie[]
}

const byTalk = (a: Movie, b: Movie) => b.popularity - a.popularity
/** More than this is a long way to turn. The gallery shows every film. */
const MOST = 10

/** The four parts of the lobby. Films with their own preview video come first in the featured six. */
export function makeSections(films: Movie[]): Section[] {
  const now = films.filter((m) => m.status === 'now')
  const soon = films.filter((m) => m.status === 'upcoming').sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))
  const open = [...now, ...soon.filter(bookable)].sort(byTalk)
  const alive = [...films].sort(byTalk).filter((m) => m.clipUrl)
  return [
    { id: 'featured', label: 'Featured', note: 'Six to start with', films: [...new Set([...alive, ...open])].slice(0, 6) },
    { id: 'trending', label: 'Trending', note: 'What everyone is talking about', films: [...films].sort(byTalk).slice(0, MOST) },
    { id: 'now', label: 'Now showing', note: 'Newest first', films: now.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)).slice(0, MOST) },
    { id: 'soon', label: 'Coming soon', note: 'Opening next', films: soon.slice(0, MOST) },
  ]
}

interface Hall {
  /** Changes whenever a different group of posters should come in. */
  key: string
  look: Look
  films: Movie[]
  /** The film in front. */
  at: number
  /** The film under the pointer. */
  over: string | null
  /** The film that was chosen, while its poster flies to the visitor. */
  picked: string | null
  /** The welcome is over and the posters may come in. */
  open: boolean
  /** The menu is out. */
  menu: boolean
}

let state: Hall = { key: '', look: 'featured', films: [], at: 0, over: null, picked: null, open: false, menu: false }
const listeners = new Set<() => void>()

export const hall = {
  get: () => state,
  set(partial: Partial<Hall>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
  /** Calls back on every change, with the state before it. Returns a function that stops it. */
  watch(tell: (now: Hall, was: Hall) => void) {
    let was = state
    return subscribe(() => {
      const before = was
      was = state
      tell(state, before)
    })
  },
  /** Kept between visits, so coming back finds the hall as it was left. */
  introDone: false,
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export function useHall<T>(pick: (s: Hall) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}
