// The only door between the screens and the data. Swap the insides for a real backend and
// nothing else has to change.

import { CITIES, distanceKm } from './cities'
import { INVENTED_FILMS } from './films'
import { withPreview } from './previews'
import { isoDate, parseShowId, showsFor } from './shows'
import { theatresIn } from './theatres'
import type { City, CitySummary, Movie, Show, Theatre, TheatreShows } from './types'

// Real films, when `npm run sync:tmdb` has downloaded them. The file is git-ignored, so this may match nothing.
const synced = import.meta.glob<{ default: Movie[] }>('./generated/tmdb.json')

let films: Promise<Movie[]> | null = null
function allMovies(): Promise<Movie[]> {
  films ??= (async () => {
    const load = synced['./generated/tmdb.json']
    const real = load ? (await load()).default : []
    // `status` is worked out again, since films come out after the last download.
    const today = isoDate(new Date())
    const all: Movie[] = real.length ? real.map((m) => ({ ...m, status: m.releaseDate > today ? 'upcoming' : 'now' })) : INVENTED_FILMS
    return all.map(withPreview)
  })()
  return films
}

const upcoming = (s: Show, now = new Date()) => new Date(s.start) > now

export const cinemaApi = {
  async cities(): Promise<CitySummary[]> {
    const movies = await allMovies()
    const today = isoDate(new Date())
    return CITIES.map((city) => {
      const theatres = theatresIn(city.id)
      let showsToday = 0
      for (const t of theatres) for (const m of movies) showsToday += showsFor(m, t, today).length
      return { ...city, cinemas: theatres.length, showsToday }
    })
  },

  async city(id: string): Promise<City | null> {
    return CITIES.find((c) => c.id === id) ?? null
  },

  /** Closest supported city to a position. The position never leaves the browser. */
  nearestCity(lat: number, lng: number): City {
    return CITIES.reduce((best, c) => (distanceKm(lat, lng, c.lat, c.lng) < distanceKm(lat, lng, best.lat, best.lng) ? c : best))
  },

  async movies(_cityId?: string): Promise<Movie[]> {
    return allMovies()
  },

  async movie(id: string): Promise<Movie | null> {
    return (await allMovies()).find((m) => m.id === id) ?? null
  },

  async theatres(cityId: string): Promise<Theatre[]> {
    return theatresIn(cityId)
  },

  /** Theatres playing a film on a date, nearest first, without shows that have already started. */
  async shows(cityId: string, movieId: string, date: string): Promise<TheatreShows[]> {
    const movie = (await allMovies()).find((m) => m.id === movieId)
    if (!movie) return []
    return theatresIn(cityId)
      .map((theatre) => ({ theatre, shows: showsFor(movie, theatre, date).filter((s) => upcoming(s)) }))
      .filter((t) => t.shows.length > 0)
  },

  async show(cityId: string, movieId: string, showId: string): Promise<{ movie: Movie; theatre: Theatre; show: Show } | null> {
    const parsed = parseShowId(showId)
    const movie = (await allMovies()).find((m) => m.id === movieId)
    const theatre = theatresIn(cityId).find((t) => t.id === parsed?.theatreId)
    if (!parsed || !movie || !theatre) return null
    const show = showsFor(movie, theatre, parsed.date).find((s) => s.id === showId)
    return show ? { movie, theatre, show } : null
  },
}
