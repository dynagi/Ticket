import type { TheatreMovie, TheatreShow } from '../types'

/** "Tonight, 9:30 PM", "Tomorrow, 1:15 PM" or "Sat 19 Dec, 6:00 PM". */
export function showWhen(startsAt: string, now = new Date()): string {
  const d = new Date(startsAt)
  if (Number.isNaN(d.getTime())) return startsAt
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(d) - day(now)) / 86400000)
  if (diff === 0) return `${d.getHours() >= 17 ? 'Tonight' : 'Today'}, ${time}`
  if (diff === 1) return `Tomorrow, ${time}`
  return `${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`
}

export const runtime = (min: number | null) => (min ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : null)

export const formatOf = (show: TheatreShow) => show.format ?? '2D'

/** The tags under the film's title. */
export const movieTags = (movie: TheatreMovie, show: TheatreShow) =>
  [formatOf(show), movie.language, movie.certificate, runtime(movie.durationMin), movie.genre].filter((x): x is string => Boolean(x))
