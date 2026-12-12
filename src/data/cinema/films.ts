import { isoDate } from './shows'
import type { Movie } from './types'
import films from './films.json'

const inDays = (n: number) => isoDate(new Date(Date.now() + n * 86_400_000))
/** The last three haven't come out yet; their dates move so that is always true. */
const COMING: Record<string, number> = { 'deep-blue-kochi': 4, 'neon-nagar': 11, 'jungle-raag': 24 }

/** Twelve invented films with AURA's own artwork. People, reviews and numbers are made up too. */
export const INVENTED_FILMS: Movie[] = (films as Omit<Movie, 'status' | 'popularity'>[]).map((m) => {
  const wait = COMING[m.id]
  return wait
    ? { ...m, status: 'upcoming', popularity: m.interested ?? 0, releaseDate: inDays(wait), rating: 0, votes: 0, starShares: null, reviews: [], hashtags: [] }
    : { ...m, status: 'now', popularity: m.votes }
})
