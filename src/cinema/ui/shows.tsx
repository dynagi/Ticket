import { ChevronDown, Flame, Zap } from 'lucide-react'
import { useMemo } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { distanceKm } from '../../data/cinema/cities'
import { isoDate, nextDays } from '../../data/cinema/shows'
import { FORMATS, type Availability, type City, type Movie, type Show, type TheatreShows } from '../../data/cinema/types'
import { hereIn } from '../here'
import { useShows } from '../queries'
import { clock, Skeleton } from './kit'

// Showtimes, shared by the 3D theatre district and the simple list.

export const PRICES = [
  { id: 'low', label: 'Under ₹250', ok: (s: Show) => s.price < 250 },
  { id: 'mid', label: '₹250 to ₹400', ok: (s: Show) => s.price >= 250 && s.price <= 400 },
  { id: 'high', label: 'Over ₹400', ok: (s: Show) => s.price > 400 },
]
const hour = (s: Show) => Number(s.start.slice(11, 13))
export const TIMES = [
  { id: 'morning', label: 'Before 12 pm', ok: (s: Show) => hour(s) < 12 },
  { id: 'afternoon', label: '12 to 5 pm', ok: (s: Show) => hour(s) >= 12 && hour(s) < 17 },
  { id: 'evening', label: '5 to 9 pm', ok: (s: Show) => hour(s) >= 17 && hour(s) < 21 },
  { id: 'night', label: 'After 9 pm', ok: (s: Show) => hour(s) >= 21 },
]
const cheapest = (t: TheatreShows) => Math.min(...t.shows.map((s) => s.price))
export const SORTS = [
  { id: 'near', label: 'Nearest', by: (a: TheatreShows, b: TheatreShows) => a.theatre.distanceKm - b.theatre.distanceKm },
  { id: 'price', label: 'Lowest price', by: (a: TheatreShows, b: TheatreShows) => cheapest(a) - cheapest(b) },
  { id: 'early', label: 'Earliest show', by: (a: TheatreShows, b: TheatreShows) => a.shows[0].start.localeCompare(b.shows[0].start) },
]

// Each state has a mark as well as a colour.
export const STATES: Record<Exclude<Availability, 'soldout'>, { label: string; look: string; Icon: typeof Zap | null }> = {
  available: { label: 'Available', look: 'bg-ok-bg text-ok', Icon: null },
  fast: { label: 'Filling fast', look: 'bg-warn-bg text-warn', Icon: Zap },
  almost: { label: 'Almost full', look: 'bg-bad-bg text-bad', Icon: Flame },
}

export function Choice({ label, any, options, value, onPick }: { label: string; any?: string; options: { id: string; label: string }[]; value: string; onPick: (v: string) => void }) {
  return (
    <label className="relative shrink-0">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onPick(e.target.value)}
        className={`h-11 cursor-pointer appearance-none rounded-full border bg-white pl-4 pr-10 text-[15px] font-medium text-navy transition hover:border-grape ${value && any ? 'border-grape bg-lav' : 'border-lav-2'}`}
      >
        {any && <option value="">{any}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {any ? o.label : `${label}: ${o.label}`}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-grape" aria-hidden="true" />
    </label>
  )
}

export function DateStrip({ days, value, onPick }: { days: string[]; value: string; onPick: (d: string) => void }) {
  return (
    <div role="group" aria-label="Date" className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-3 pt-3 [scrollbar-width:none] sm:mx-0 sm:px-1">
      {days.map((d) => {
        const date = new Date(`${d}T12:00`)
        const on = d === value
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(d)}
            className={`w-[76px] shrink-0 rounded-[20px] border py-2.5 text-center transition duration-200 motion-safe:hover:-translate-y-1.5 ${
              on ? 'border-grape bg-grape text-white shadow-soft' : 'border-lav-2 bg-white hover:border-grape'
            }`}
          >
            <span className={`block text-sm font-medium ${on ? '' : 'text-muted'}`}>{d === isoDate(new Date()) ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
            <span className="block font-sora text-2xl font-bold leading-tight">{date.getDate()}</span>
            <span className={`block text-sm ${on ? '' : 'text-muted'}`}>{date.toLocaleDateString('en-IN', { month: 'short' })}</span>
          </button>
        )
      })}
    </div>
  )
}

export function ShowChip({ show, onPick }: { show: Show; onPick: () => void }) {
  const time = clock(show.start)
  if (show.availability === 'soldout')
    return (
      <button type="button" disabled className="min-h-14 cursor-not-allowed rounded-2xl border border-dashed border-muted/50 bg-white px-4 text-left text-muted">
        <span className="block font-semibold line-through">{time}</span>
        <span className="block text-[13px]">Sold out</span>
      </button>
    )
  const { label, look, Icon } = STATES[show.availability]
  return (
    <button
      type="button"
      onClick={onPick}
      className={`min-h-14 rounded-2xl border border-current/25 px-4 text-left transition hover:border-current motion-safe:hover:-translate-y-0.5 ${look}`}
    >
      <span className="flex items-center gap-1.5 font-bold">
        {time}
        {Icon && <Icon className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
      </span>
      <span className="block text-[13px] font-medium">
        {show.format}, ₹{show.price}
        <span className="sr-only">, {label.toLowerCase()}</span>
      </span>
    </button>
  )
}

export function Cards() {
  return (
    <div className="grid gap-5" role="status" aria-label="Loading showtimes">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-5 rounded-[28px] border border-lav-2 p-4 sm:flex-row">
          <Skeleton className="h-36 sm:w-44" />
          <div className="grid flex-1 content-start gap-3">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-14" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Legend() {
  return (
    <ul aria-label="What the colours mean" className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium">
      {Object.values(STATES).map(({ label, look, Icon }) => (
        <li key={label} className="flex items-center gap-2">
          <span className={`grid h-6 w-6 place-items-center rounded-lg border border-current/25 ${look}`}>{Icon && <Icon className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}</span>
          {label}
        </li>
      ))}
    </ul>
  )
}

/** Can seats be booked yet? They open a week ahead. */
export const bookable = (movie: Movie) => movie.releaseDate <= nextDays().at(-1)!

/** Reads date, filters and sorting from the address and applies them, so a link or a refresh keeps them. */
export function useShowList(city: City, movie: Movie) {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  // Nothing plays before a film's release date.
  const days = useMemo(() => {
    const week = nextDays()
    const open = week.filter((d) => d >= movie.releaseDate)
    return open.length ? open : week
  }, [movie.releaseDate])
  const here = useMemo(() => hereIn(city), [city])

  const one = <T extends { id: string }>(key: string, all: T[]) => all.find((x) => x.id === params.get(key))
  const date = days.find((d) => d === params.get('date')) ?? days[0]
  const formats = FORMATS.filter((f) => movie.formats.includes(f))
  const format = formats.find((f) => f === params.get('format')) ?? null
  const price = one('price', PRICES)
  const time = one('time', TIMES)
  const sort = one('sort', SORTS) ?? SORTS[0]
  const set = (key: string, v: string | null) =>
    setParams(
      (p) => {
        if (v) p.set(key, v)
        else p.delete(key)
        return p
      },
      { replace: true, state, preventScrollReset: true },
    )

  const { data, isPending } = useShows(city.id, movie.id, date)
  const list = (data ?? [])
    .map((t) => ({
      theatre: here ? { ...t.theatre, distanceKm: distanceKm(here.lat, here.lng, t.theatre.lat, t.theatre.lng) } : t.theatre,
      shows: t.shows.filter((s) => (!format || s.format === format) && (!price || price.ok(s)) && (!time || time.ok(s))),
    }))
    .filter((t) => t.shows.length > 0)
    .sort(sort.by)
  const filtered = Boolean(format || price || time)
  const clear = () => setParams(date === days[0] ? {} : { date }, { replace: true, state })
  return { params, days, date, formats, format, price, time, sort, set, clear, filtered, data, isPending, list, here, nextDay: days[days.indexOf(date) + 1] as string | undefined }
}
