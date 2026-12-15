import type { Movie } from '../../data/cinema/types'
import type { Look, Section } from './hall'

// The trailer walls in the lobby's hall, and which film goes on which screen. Everything comes from
// the lobby's own sections, so a film shown on a wall can always be opened in the one-poster view.

export type ZoneId = 'trending' | 'soon' | 'action' | 'heart'
/** A wall to visit: one of the trailer walls, or the main screen at the end of the hall. */
export type Visit = ZoneId | 'main'

export interface Zone {
  id: ZoneId
  label: string
  /** -1 the left wall, 1 the right. */
  side: -1 | 1
  /** Middle of its bay, between two arches. */
  z: number
  /** Frame colour and how strongly it glows. */
  frame: string
  glow: number
  /** The section its films open in, when they are in it. */
  look: Look
}

export const ZONES: Zone[] = [
  { id: 'action', label: 'Action & thriller', side: -1, z: -14.5, frame: '#ff8a3d', glow: 1.3, look: 'now' },
  { id: 'trending', label: 'Popular now', side: -1, z: -21.5, frame: '#a98bff', glow: 1.1, look: 'trending' },
  { id: 'heart', label: 'Romance, drama & family', side: 1, z: -14.5, frame: '#ffb3a1', glow: 0.9, look: 'now' },
  { id: 'soon', label: 'Upcoming', side: 1, z: -21.5, frame: '#7fc8ff', glow: 1, look: 'soon' },
]

const ACTION = ['Action', 'Thriller', 'Crime', 'Adventure', 'Sci-Fi', 'Science Fiction', 'Horror', 'Mystery', 'War']
const HEART = ['Romance', 'Drama', 'Family', 'Animation', 'Comedy', 'Music']

/** Films with a video of their own first, then the most talked about. */
const byPicture = (a: Movie, b: Movie) => Number(Boolean(b.screenClip)) - Number(Boolean(a.screenClip)) || b.popularity - a.popularity

/**
 * The one place that decides what each wall shows. A film appears on one wall only, and only on the
 * wall it belongs to: upcoming films under Coming soon, the rest by their own genres, the most
 * talked about under Trending. A wall with nothing that fits stays dark rather than show the wrong film.
 */
export function mapScreens(sections: Section[], each: number): Record<ZoneId, Movie[]> {
  const pool = [...new Map(sections.flatMap((s) => s.films).map((m) => [m.id, m])).values()]
  const used = new Set<string>()
  const take = (films: Movie[]) => {
    const out = films.filter((m) => !used.has(m.id)).slice(0, each)
    out.forEach((m) => used.add(m.id))
    return out
  }
  const soon = take(pool.filter((m) => m.status === 'upcoming').sort(byPicture))
  const action = take(pool.filter((m) => m.status === 'now' && m.genres.some((g) => ACTION.includes(g))).sort(byPicture))
  const heart = take(pool.filter((m) => m.status === 'now' && m.genres.some((g) => HEART.includes(g))).sort(byPicture))
  const trending = take([...pool].sort((a, b) => b.popularity - a.popularity))
  return { soon, action, heart, trending }
}

/** The section a wall's film opens in: the wall's own if the film is there, otherwise the first that has it. */
export function lookFor(m: Movie, zone: Zone | null, sections: Section[]): Look {
  const has = (look: Look) => sections.some((s) => s.id === look && s.films.some((x) => x.id === m.id))
  if (zone && has(zone.look)) return zone.look
  return (['trending', 'now', 'soon', 'featured'] as Look[]).find(has) ?? 'trending'
}

/** Films with a wide video, to take turns on the main wall. */
export const featureList = (sections: Section[]) => [...new Map(sections.flatMap((s) => s.films).map((m) => [m.id, m])).values()].filter((m) => m.screenClip).sort((a, b) => b.popularity - a.popularity)

/** Where the walls stand: a little in from the vault, turned towards the visitor coming down the hall. */
export const WALL = { x: 10.3, turn: 1.07, eye: 3.0, centre: 3.0 }

/** Which way a wall faces, towards the middle of the hall. */
export const facing = (z: Zone) => {
  const a = -z.side * WALL.turn
  return { angle: a, x: Math.sin(a), z: Math.cos(a) }
}

/** Where to stand to see a wall whole, and which way to look: camera position, turn and lean. */
export function viewOf(zone: Zone, tall: boolean) {
  const n = facing(zone)
  const far = tall ? 12 : 8.8
  return { x: zone.side * WALL.x + n.x * far, z: zone.z + n.z * far, y: WALL.eye, yaw: n.angle, pitch: Math.atan2(WALL.centre - WALL.eye, far) }
}

/** Where to stand for the main screen: down the middle of the hall, past the posters, which part to let the visitor through. */
export const mainView = (tall: boolean) => ({ x: 0, z: tall ? -18 : -28, y: 3.4, yaw: 0, pitch: Math.atan2(4.6 - 3.4, tall ? 24 : 14) })

/** How much each wall screen's video matters right now (see runClips). Worked out by the walls, read by every screen. */
export const wallPlay = { ranks: new Map<string, number>() }
