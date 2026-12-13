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
  /** Where the camera goes and what it looks at: a smooth curve through each list, however long. */
  path: P[]
  look: P[]
  fov?: [number, number]
  /** `rush` gathers speed, `land` arrives gently; otherwise close to steady. */
  pace?: 'rush' | 'land'
  /** Lens blur in front of and behind the subject. Off by default, as a wide view should be. */
  blur?: number
  /** Camera shake, in metres. */
  shake?: number
  /** Brightness of the light carried with the camera, for dim places. Shops have their own. */
  lamp?: number
  /** In the cinema hall under the multiplex. */
  hall?: boolean
  /** Fireworks over the palace, 0–1. */
  fireworks?: number
  category?: CategoryId
  /** The big word, and the line under it. Kept while following shots repeat it. */
  word?: string
  line?: string
}

/** Where the cinema hall set is built: out of sight, under the multiplex. */
export const HALL_AT: P = [-54, -90, -20]
const [hx, hy, hz] = HALL_AT

export const SHOTS: Shot[] = [
  // Out of the dark, past the airship, and down towards AURA Avenue.
  {
    for: 8.8,
    path: [[84, 196, 336], [58, 142, 240], [34, 116, 190], [4, 50, 138]],
    look: [[0, 40, -80], [24, 96, 100], [-4, 60, 0], [0, 14, -50]],
    fov: [40, 56],
    fireworks: 0.25,
  },
  // Between the lanes of traffic to the plaza, then up the light.
  { for: 4.2, path: [[0.2, 10, 128], [0, 3.1, 100], [0, 2.5, 74], [0, 4.4, 50], [1, 9, 36]], look: [[0, 3, 60], [0, 4, 40], [0, 7, 10], [0, 15, -10], [0, 25, -20]], fov: [62, 72], pace: 'rush', shake: 0.05 },

  { for: 3.3, path: [[270, 3.2, 76], [268, 5, 58], [263, 9, 38]], look: [[232, 5, -10], [226, 8, -14], [212, 14, -20]], fov: [56, 48], shake: 0.03, category: 'flights', word: 'Explore.', line: 'Flights' },
  { for: 2.2, path: [[177.2, 2.2, 1.5], [178.6, 2.35, 0.9], [179.8, 2.6, -0.2]], look: [[186, 3, -0.6], [186, 3.2, 0.2]], fov: [60, 48], blur: 1.6, category: 'flights', word: 'Explore.', line: 'Flights' },
  { for: 3.1, path: [[72, 2.3, 27.8], [62, 2.1, 28.9], [53, 2.5, 28.4]], look: [[48, 3, 30.8], [38, 2.8, 30.6], [29, 2.7, 30]], fov: [66, 54], lamp: 30, blur: 1.1, shake: 0.02, category: 'trains', word: 'Explore.', line: 'Trains' },
  { for: 3.0, path: [[101, 1.5, 58], [110, 2, 57.4], [120, 4, 55.5]], look: [[110, 2.6, 38], [122, 3, 39], [135, 4, 41]], fov: [60, 52], blur: 1, shake: 0.02, category: 'buses', word: 'Discover.', line: 'Buses' },
  { for: 3.1, path: [[2, 9, -66], [7, 14, -71], [15, 15.5, -75]], look: [[32, 10, -92], [37, 22, -96], [41, 36, -98]], fov: [50, 58], pace: 'land', category: 'hotels', word: 'Discover.', line: 'Hotels' },
  { for: 2.2, path: [[40, 2.3, -80.6], [41.5, 2, -81.8], [43, 2, -83]], look: [[43, 2, -90], [44.6, 1.8, -90]], fov: [62, 50], blur: 1.6, category: 'hotels', word: 'Discover.', line: 'Hotels' },
  // Under the strings of lights in Chai Lane, to the picture house at its end.
  { for: 2.8, path: [[-55.6, 1.6, 47], [-53.4, 2, 37], [-54, 3.1, 25]], look: [[-53, 3.6, 30], [-54.4, 4.2, 14], [-54, 7, -10]], fov: [66, 54], pace: 'rush', blur: 0.9, shake: 0.03, category: 'movies', word: 'Experience.', line: 'Movies' },
  { for: 3.8, path: [[hx + 7.4, hy + 7.4, hz + 13.4], [hx + 4, hy + 5.6, hz + 8], [hx + 0.2, hy + 4.5, hz + 4.5]], look: [[hx - 3, hy + 2.4, hz - 6], [hx - 1, hy + 3.8, hz - 12], [hx, hy + 4.8, hz - 16]], fov: [64, 50], pace: 'land', lamp: 240, hall: true, category: 'movies', word: 'Experience.', line: 'Movies' },
  { for: 4.0, path: [[-100, 22, -22], [-106, 14, -30], [-114, 7.6, -37]], look: [[-134, 4, -38], [-138, 5, -38], [-140, 7.4, -37.4]], fov: [64, 50], lamp: 40, shake: 0.03, category: 'events', word: 'Experience.', line: 'Concerts and events' },

  // Back to the heart of the city, rising until the palace has its fireworks behind it.
  { for: 4.4, path: [[13, 3.2, 34], [6, 14, 52], [0, 40, 88]], look: [[0, 12, 0], [0, 24, -40], [0, 46, -110]], fov: [60, 54], pace: 'land', fireworks: 1 },
]

const STARTS = SHOTS.reduce<number[]>((s, shot) => [...s, s[s.length - 1] + shot.for], [0])
/** The film's length, and when its last shot (with the way in) begins. */
export const FILM_LENGTH = STARTS[SHOTS.length]
export const FINALE = STARTS[SHOTS.length - 1]
/** The opening title leaves as the city appears. */
export const TITLE = { until: 4.1, fade: 1.5 }

export function shotAt(time: number) {
  let i = 0
  while (i < SHOTS.length - 1 && time >= STARTS[i + 1]) i++
  return { index: i, shot: SHOTS[i], start: STARTS[i], k: Math.min(1, (time - STARTS[i]) / SHOTS[i].for) }
}
/** Cuts between categories, where a band of that category's colour sweeps across. */
export const CUTS = SHOTS.flatMap((s, i) => (i > 1 && SHOTS[i - 1].category !== s.category ? [{ at: STARTS[i], category: s.category ?? null }] : []))
