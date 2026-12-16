// A week of invented showtimes. A show's id carries its date, theatre, time and format,
// so a link to a show still works after a refresh.

import { pick, seeded } from './random'
import type { Availability, Format, Movie, Show, Theatre } from './types'

export const DAYS_AHEAD = 7

const CODES: Record<Format, string> = { '2D': '2d', '3D': '3d', 'IMAX 3D': 'imax', '4DX': '4dx', '4DX Screen': 'screenx4', 'Dolby Atmos': 'atmos' }
const EXTRA: Record<Format, number> = { '2D': 0, '3D': 60, 'IMAX 3D': 220, '4DX': 260, '4DX Screen': 460, 'Dolby Atmos': 110 }
const SLOTS = [9.25, 10.5, 12.25, 13.75, 15.5, 16.75, 18.25, 19.5, 21, 22.25]

const two = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD. */
export const isoDate = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

export function nextDays(now = new Date()): string[] {
  return Array.from({ length: DAYS_AHEAD }, (_, i) => isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)))
}

/** Every show of a film at one theatre on one day, earliest first. */
export function showsFor(movie: Pick<Movie, 'id' | 'formats' | 'releaseDate'>, theatre: Theatre, date: string): Show[] {
  if (movie.releaseDate > date) return []
  const rand = seeded(`${movie.id}|${theatre.id}|${date}`)
  // Not every theatre plays every film.
  if (rand() < 0.18 && !theatre.id.endsWith('-1')) return []
  const formats = movie.formats.filter((f) => theatre.formats.includes(f))
  if (!formats.length) return []
  const weekend = [0, 6].includes(new Date(`${date}T12:00`).getDay())
  const shows: Show[] = []
  for (const slot of SLOTS) {
    if (rand() < 0.45) continue
    const minutes = Math.round(slot * 60) + pick(rand, [0, 5, 10])
    const format = pick(rand, formats)
    const hhmm = `${two(Math.floor(minutes / 60))}${two(minutes % 60)}`
    const r = rand()
    const busy = (slot > 17 ? 0.25 : 0) + (weekend ? 0.15 : 0)
    const availability: Availability = r + busy < 0.6 ? 'available' : r + busy < 0.9 ? 'fast' : r + busy < 1.12 ? 'almost' : 'soldout'
    shows.push({
      id: `${date}.${theatre.id}.${hhmm}.${CODES[format]}`,
      theatreId: theatre.id,
      movieId: movie.id,
      start: `${date}T${hhmm.slice(0, 2)}:${hhmm.slice(2)}`,
      format,
      availability,
      price: 160 + EXTRA[format] + (slot > 17 ? 60 : 0) + (weekend ? 40 : 0),
    })
  }
  return shows
}

export function parseShowId(id: string) {
  const [date, theatreId] = id.split('.')
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && theatreId ? { date, theatreId } : null
}
