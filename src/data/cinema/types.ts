// What the cinema screens work with. Any backend only has to produce these shapes.

export type Format = '2D' | '3D' | 'IMAX 3D' | '4DX' | '4DX Screen' | 'Dolby Atmos'
export const FORMATS: Format[] = ['2D', '3D', 'IMAX 3D', '4DX', '4DX Screen', 'Dolby Atmos']
/** A film released in 4DX also plays in 4DX Screen halls (4DX with side-wall screens). */
export const withScreenX = (formats: Format[]): Format[] => (formats.includes('4DX') && !formats.includes('4DX Screen') ? [...formats, '4DX Screen'] : formats)

/** soldout shows are listed but can't be picked. */
export type Availability = 'available' | 'fast' | 'almost' | 'soldout'

export type Landmark =
  | 'gateway' | 'indiagate' | 'vidhana' | 'charminar' | 'gopuram' | 'bridge' | 'wada' | 'minarets' | 'hawamahal' | 'nets' | 'skyline'

export interface City {
  id: string
  name: string
  state: string
  lat: number
  lng: number
  popular: boolean
  landmark: Landmark
}

/** A city with the counts shown on its tile. */
export interface CitySummary extends City {
  cinemas: number
  showsToday: number
}

export interface Person {
  name: string
  /** Character for cast, job for crew. */
  role: string
  photoUrl: string | null
}

export interface Review {
  id: string
  author: string
  date: string
  /** Out of 10. */
  score: number | null
  text: string
  /** Null when the source doesn't report it. */
  helpful: number | null
}

export interface Trailer {
  id: string
  title: string
  youtubeId: string | null
  clipUrl: string | null
  kind?: 'trailer' | 'teaser'
  /** Who released it, checked against YouTube. */
  publisher?: string
}

/** A video as the big screen on the film's page shows it: wide, so it can need other parts and another crop than the upright poster. */
export interface ScreenClip {
  url: string
  parts?: [from: number, to: number][]
  frame?: [x: number, y: number, w: number, h: number]
  focus?: [number, number]
}

export interface Movie {
  id: string
  title: string
  tagline: string
  posterUrl: string
  /** Short muted loop. Null when there is only a still poster. */
  clipUrl: string | null
  /** What to keep in view when the clip is cropped to the poster, 0 to 1 across and down. */
  clipFocus?: [number, number]
  /** The parts of the clip to play, one after another, in seconds. The whole clip when left out. */
  clipParts?: [from: number, to: number][]
  /** The area of the clip that holds the picture, when it has black bars or captions: left, top, width, height, 0 to 1. */
  clipFrame?: [x: number, y: number, w: number, h: number]
  /** The same video for the big screen. */
  screenClip?: ScreenClip
  backdropUrl: string
  durationMin: number
  genres: string[]
  certificate: string | null
  formats: Format[]
  languages: string[]
  /** Out of 10. */
  rating: number
  votes: number
  /** Null when the source doesn't report it. */
  interested: number | null
  releaseDate: string
  summary: string
  cast: Person[]
  crew: Person[]
  reviews: Review[]
  /** Share of votes for 5, 4, 3, 2 and 1 stars, adding up to 100. Null when not reported. */
  starShares: number[] | null
  hashtags: string[]
  trailers: Trailer[]
  /** upcoming: not out yet, so shows only start on its release date. */
  status: 'now' | 'upcoming'
  /** Higher is more talked about; only used for ordering. */
  popularity: number
  source: 'aura' | 'tmdb'
}

export interface Theatre {
  id: string
  cityId: string
  name: string
  area: string
  distanceKm: number
  lat: number
  lng: number
  amenities: string[]
  /** Out of 5. Real when it came from Google, otherwise demo data. */
  rating: number
  formats: Format[]
  cancellable: boolean
  /** Where the place itself came from: a real map, or invented for the demo. */
  source?: 'google' | 'osm' | 'demo'
  /** Street address, when the map knew one. */
  address?: string
  /** How many people rated it, when the map knew. */
  reviews?: number | null
}

export interface Show {
  id: string
  theatreId: string
  movieId: string
  /** Local time, e.g. 2026-12-12T19:15. */
  start: string
  format: Format
  availability: Availability
  price: number
}

export interface TheatreShows {
  theatre: Theatre
  shows: Show[]
}
