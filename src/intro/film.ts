// The welcome film, shot by shot. It is filmed live in the 3D city, so there is nothing to download.
// To use a real video instead, fill in INTRO_VIDEO: the overlay then plays it in place of the 3D film.

import type { CategoryId } from '../data/categories'

type P = [number, number, number]

export interface IntroVideo {
  /** At least one of the two; browsers take the first they can play. */
  webm?: string
  mp4?: string
  /** Still shown while it loads. */
  poster?: string
  /** WebVTT captions, if it has speech. */
  captions?: string
}
/** Example: { mp4: '/intro/aura-welcome.mp4', webm: '/intro/aura-welcome.webm', poster: '/intro/aura-welcome.webp' } */
export const INTRO_VIDEO: IntroVideo | null = null

export interface Shot {
  /** Seconds it lasts. */
  for: number
  /** Camera path and what it looks at, from start to end. */
  from: P
  to: P
  look: [P, P]
  fov?: [number, number]
  /** Brightness of the light carried with the camera, for dim places. Shops have their own. */
  lamp?: number
  /** In the cinema hall under the multiplex. */
  hall?: boolean
  category?: CategoryId
  /** The big word, and the line under it. Kept while following shots repeat it. */
  word?: string
  line?: string
}

/** Where the cinema hall set is built: out of sight, under the multiplex. */
export const HALL_AT: P = [-54, -90, -20]
const [hx, hy, hz] = HALL_AT

export const SHOTS: Shot[] = [
  // Out of the dark, high over the whole city.
  { for: 9.6, from: [150, 330, 470], to: [26, 118, 214], look: [[0, 0, -120], [-4, 22, -40]], fov: [42, 50] },
  // Down AURA Avenue towards the light.
  { for: 4.2, from: [3, 34, 118], to: [1.5, 15, 46], look: [[0, 20, -20], [0, 18, -60]], fov: [56, 60] },

  { for: 3.6, from: [268, 5, 74], to: [262, 9, 34], look: [[232, 5, -10], [214, 14, -20]], category: 'flights', word: 'Explore.', line: 'Flights' },
  { for: 2.5, from: [177.4, 2.3, 0.9], to: [179.6, 2.5, 0.4], look: [[186, 3.1, 0], [186, 3.2, 0]], fov: [58, 52], category: 'flights', word: 'Explore.', line: 'Flights' },
  { for: 3.3, from: [71, 2.5, 28.5], to: [54, 2.3, 28.6], look: [[46, 3, 30.6], [30, 2.7, 30.2]], fov: [64, 58], lamp: 30, category: 'trains', word: 'Explore.', line: 'Trains' },
  { for: 3.2, from: [103, 2.2, 57], to: [119, 3.4, 56.5], look: [[112, 3, 38], [134, 4, 40]], fov: [58, 54], category: 'buses', word: 'Discover.', line: 'Buses' },
  { for: 3.3, from: [7, 17, -70], to: [13, 13.2, -75], look: [[32, 12, -92], [40, 34, -98]], fov: [52, 56], category: 'hotels', word: 'Discover.', line: 'Hotels' },
  { for: 2.5, from: [40.4, 2.2, -81], to: [42.4, 2.1, -82.6], look: [[43, 2, -90], [44.4, 1.8, -90]], fov: [60, 54], category: 'hotels', word: 'Discover.', line: 'Hotels' },
  { for: 2.7, from: [-54, 3.2, 8], to: [-54, 2.4, -4.6], look: [[-54, 9, -14], [-54, 4.6, -14]], fov: [56, 50], category: 'movies', word: 'Experience.', line: 'Movies' },
  { for: 3.6, from: [hx + 6, hy + 8.2, hz + 14], to: [hx + 0.5, hy + 5.2, hz + 6], look: [[hx - 1, hy + 3.2, hz - 9], [hx, hy + 4.6, hz - 14]], fov: [62, 54], lamp: 260, hall: true, category: 'movies', word: 'Experience.', line: 'Movies' },
  { for: 4.2, from: [-104, 18, -26], to: [-113, 9.5, -36], look: [[-136, 3, -38], [-139, 7, -37.5]], fov: [60, 52], lamp: 40, category: 'events', word: 'Experience.', line: 'Concerts and events' },

  // Back to the heart of the city, rising round the light until the visitor is ready.
  { for: 4.6, from: [34, 5, 40], to: [44, 30, 74], look: [[0, 12, 0], [0, 17, -8]], fov: [58, 52] },
]

const STARTS = SHOTS.reduce<number[]>((s, shot) => [...s, s[s.length - 1] + shot.for], [0])
/** The film's length, and when its last shot (with the way in) begins. */
export const FILM_LENGTH = STARTS[SHOTS.length]
export const FINALE = STARTS[SHOTS.length - 1]
/** The opening title leaves as the city appears. */
export const TITLE = { until: 4.6, fade: 1.6 }

export function shotAt(time: number) {
  let i = 0
  while (i < SHOTS.length - 1 && time >= STARTS[i + 1]) i++
  return { index: i, shot: SHOTS[i], start: STARTS[i], k: Math.min(1, (time - STARTS[i]) / SHOTS[i].for) }
}
/** Cuts between categories, where a band of that category's colour sweeps across. */
export const CUTS = SHOTS.flatMap((s, i) => (i > 1 && SHOTS[i - 1].category !== s.category ? [{ at: STARTS[i], category: s.category ?? null }] : []))
