// The only door between the screens and the data. Swap the insides for a real backend and
// nothing else has to change.

import { CITIES, distanceKm } from './cities'
import { soldSeats } from './hallSeats'
import { INVENTED_FILMS } from './films'
import { withPreview } from './previews'
import { isoDate, parseShowId, showsFor } from './shows'
import { theatresIn } from './theatres'
import { type City, type CitySummary, type Movie, type Show, type Theatre, type TheatreShows, withScreenX } from './types'

// Real films, when `npm run sync:tmdb` has downloaded them. The file is git-ignored, so this may match nothing.
const synced = import.meta.glob<{ default: Movie[] }>('./generated/tmdb.json')
// The trailer map that `npm run sync:trailers` makes: official videos only, each one checked.
interface TrailerMap {
  films: { movieId: string; trailers: { youtubeKey: string; name: string; kind: 'trailer' | 'teaser'; publisher: string }[] }[]
}
const mapped = import.meta.glob<{ default: TrailerMap }>('./generated/trailers.json')

let films: Promise<Movie[]> | null = null
function allMovies(): Promise<Movie[]> {
  films ??= (async () => {
    const load = synced['./generated/tmdb.json']
    const real = load ? (await load()).default : []
    const trailers = new Map((await mapped['./generated/trailers.json']?.())?.default.films.map((f) => [f.movieId, f.trailers]))
    const official = (id: string) => (trailers.get(id) ?? []).map((t) => ({ id: t.youtubeKey, title: t.name, youtubeId: t.youtubeKey, clipUrl: null, kind: t.kind, publisher: t.publisher }))
    // `status` is worked out again, since films come out after the last download.
    const today = isoDate(new Date())
    const all: Movie[] = real.length ? real.map((m) => ({ ...m, trailers: official(m.id), status: m.releaseDate > today ? 'upcoming' : 'now' })) : INVENTED_FILMS
    return all.map((m) => withPreview({ ...m, formats: withScreenX(m.formats) }))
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

  /** Seat ids already sold for a show. */
  async bookedSeats(cityId: string, movieId: string, showId: string): Promise<string[]> {
    const found = await cinemaApi.show(cityId, movieId, showId)
    return found ? soldSeats(found.show) : []
  },
}
