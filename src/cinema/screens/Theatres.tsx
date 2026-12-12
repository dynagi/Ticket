import { ChevronDown, Flame, Heart, RefreshCcw, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { distanceKm } from '../../data/cinema/cities'
import { nextDays } from '../../data/cinema/shows'
import { FORMATS, type Availability, type City, type Format, type Movie, type Show, type TheatreShows } from '../../data/cinema/types'
import { hereIn } from '../here'
import { useGo } from '../nav'
import { useShows } from '../queries'
import { useSavedSet } from '../saved'
import HallPreview from '../ui/HallPreview'
import { InMovie } from '../ui/InCity'
import { btn, clock, FilterPill, Page, runtime, Skeleton } from '../ui/kit'
import TheatreMap from '../ui/TheatreMap'

const PRICES = [
  { id: 'low', label: 'Under ₹250', ok: (s: Show) => s.price < 250 },
  { id: 'mid', label: '₹250 to ₹400', ok: (s: Show) => s.price >= 250 && s.price <= 400 },
  { id: 'high', label: 'Over ₹400', ok: (s: Show) => s.price > 400 },
]
const hour = (s: Show) => Number(s.start.slice(11, 13))
const TIMES = [
  { id: 'morning', label: 'Before 12 pm', ok: (s: Show) => hour(s) < 12 },
  { id: 'afternoon', label: '12 to 5 pm', ok: (s: Show) => hour(s) >= 12 && hour(s) < 17 },
  { id: 'evening', label: '5 to 9 pm', ok: (s: Show) => hour(s) >= 17 && hour(s) < 21 },
  { id: 'night', label: 'After 9 pm', ok: (s: Show) => hour(s) >= 21 },
]
const cheapest = (t: TheatreShows) => Math.min(...t.shows.map((s) => s.price))
const SORTS = [
  { id: 'near', label: 'Nearest', by: (a: TheatreShows, b: TheatreShows) => a.theatre.distanceKm - b.theatre.distanceKm },
  { id: 'price', label: 'Lowest price', by: (a: TheatreShows, b: TheatreShows) => cheapest(a) - cheapest(b) },
  { id: 'early', label: 'Earliest show', by: (a: TheatreShows, b: TheatreShows) => a.shows[0].start.localeCompare(b.shows[0].start) },
]

// Each state has a mark as well as a colour.
const STATES: Record<Exclude<Availability, 'soldout'>, { label: string; look: string; Icon: typeof Zap | null }> = {
  available: { label: 'Available', look: 'bg-ok-bg text-ok', Icon: null },
  fast: { label: 'Filling fast', look: 'bg-warn-bg text-warn', Icon: Zap },
  almost: { label: 'Almost full', look: 'bg-bad-bg text-bad', Icon: Flame },
}

function Choice({ label, any, options, value, onPick }: { label: string; any?: string; options: { id: string; label: string }[]; value: string; onPick: (v: string) => void }) {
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

function DateStrip({ days, value, onPick }: { days: string[]; value: string; onPick: (d: string) => void }) {
  return (
    <div role="group" aria-label="Date" className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-3 pt-3 [scrollbar-width:none] sm:mx-0 sm:px-1">
      {days.map((d, i) => {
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
            <span className={`block text-sm font-medium ${on ? '' : 'text-muted'}`}>{i === 0 ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
            <span className="block font-sora text-2xl font-bold leading-tight">{date.getDate()}</span>
            <span className={`block text-sm ${on ? '' : 'text-muted'}`}>{date.toLocaleDateString('en-IN', { month: 'short' })}</span>
          </button>
        )
      })}
    </div>
  )
}

function ShowChip({ show, onPick }: { show: Show; onPick: () => void }) {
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
      aria-label={`${time}, ${show.format}, ${show.price} rupees, ${label.toLowerCase()}`}
      className={`min-h-14 rounded-2xl border border-current/25 px-4 text-left transition hover:border-current motion-safe:hover:-translate-y-0.5 ${look}`}
    >
      <span className="flex items-center gap-1.5 font-bold">
        {time}
        {Icon && <Icon className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
      </span>
      <span className="block text-[13px] font-medium">
        {show.format}, ₹{show.price}
      </span>
    </button>
  )
}

function Cards() {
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

function Listing({ city, movie }: { city: City; movie: Movie }) {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const go = useGo()
  const days = useMemo(() => nextDays(), [])
  const [lit, setLit] = useState<string | null>(null)
  const favourites = useSavedSet('theatres')
  const here = hereIn(city)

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

  const base = `/cinema/${city.id}/movie/${movie.id}`
  const toCard = (id: string) => {
    const card = document.getElementById(id)
    card?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    card?.focus({ preventScroll: true })
  }
  const filtered = Boolean(format || price || time)
  const nextDay = days[days.indexOf(date) + 1]

  return (
    <div className="bg-gradient-to-b from-lav to-white to-[620px]">
      <Page>
        <div className="flex items-center gap-5 sm:gap-7">
          <div className="w-20 shrink-0 perspective-[500px] sm:w-28">
            <img src={movie.posterUrl} alt="" className="aspect-[2/3] w-full rotate-y-[20deg] rounded-2xl bg-lav-2 object-cover shadow-[14px_22px_30px_-14px_rgba(40,20,110,0.7)]" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-sora text-2xl font-extrabold leading-tight sm:text-4xl">{movie.title}</h1>
            <p className="mt-1.5 text-muted">{[movie.durationMin > 0 && runtime(movie.durationMin), movie.certificate, movie.genres.join(', ')].filter(Boolean).join(' • ')}</p>
            <p className="mt-0.5 text-muted">Theatres in {city.name}</p>
            <button type="button" onClick={() => go(`/cinema/${city.id}/movies`)} className="mt-1 min-h-11 font-semibold text-grape-dark underline decoration-2 underline-offset-4 hover:text-grape">
              Change movie
            </button>
          </div>
        </div>

        <div className="mt-5">
          <DateStrip days={days} value={date} onPick={(d) => set('date', d === days[0] ? null : d)} />
        </div>
        <div className="-mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-1">
          <div role="group" aria-label="Format" className="flex shrink-0 gap-2">
            <FilterPill active={!format} onClick={() => set('format', null)} aria-label="All formats">
              All
            </FilterPill>
            {formats.map((f: Format) => (
              <FilterPill key={f} active={format === f} onClick={() => set('format', f)}>
                {f}
              </FilterPill>
            ))}
          </div>
          <Choice label="Price" any="Any price" options={PRICES} value={price?.id ?? ''} onPick={(v) => set('price', v)} />
          <Choice label="Show time" any="Any time" options={TIMES} value={time?.id ?? ''} onPick={(v) => set('time', v)} />
          <Choice label="Sort" options={SORTS} value={sort.id} onPick={(v) => set('sort', v === 'near' ? null : v)} />
        </div>

        <div className="mt-6 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(340px,27rem)]">
          <section aria-label="Theatres and showtimes">
            <ul aria-label="What the colours mean" className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium">
              {Object.values(STATES).map(({ label, look, Icon }) => (
                <li key={label} className="flex items-center gap-2">
                  <span className={`grid h-6 w-6 place-items-center rounded-lg border border-current/25 ${look}`}>{Icon && <Icon className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}</span>
                  {label}
                </li>
              ))}
            </ul>
            {isPending ? (
              <Cards />
            ) : list.length ? (
              <ol className="grid gap-5">
                {list.map(({ theatre: t, shows }, i) => {
                  const liked = favourites.has(t.id)
                  return (
                    <li
                      key={t.id}
                      id={t.id}
                      tabIndex={-1}
                      aria-labelledby={`${t.id}-name`}
                      onMouseEnter={() => setLit(t.id)}
                      onMouseLeave={() => setLit(null)}
                      className={`group/hall flex flex-col gap-4 rounded-[28px] border bg-white p-4 shadow-soft transition-colors sm:flex-row sm:gap-5 ${lit === t.id ? 'border-grape' : 'border-lav-2'}`}
                    >
                      <div className="relative shrink-0 self-start max-sm:w-full">
                        <HallPreview theatre={t} posterUrl={movie.posterUrl} />
                        <span aria-hidden="true" className={`absolute left-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full font-sora text-sm font-bold ${lit === t.id ? 'bg-sun text-navy' : 'bg-white text-grape-dark'}`}>
                          {i + 1}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h2 id={`${t.id}-name`} className="font-sora text-xl font-bold leading-snug">
                              {t.name}
                            </h2>
                            <p className="text-[15px] text-muted">
                              {t.area} · {t.distanceKm.toFixed(1)} km
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-pressed={liked}
                            aria-label={`${t.name}, ${t.area}: favourite`}
                            onClick={() => favourites.toggle(t.id)}
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-lav-2 text-grape transition hover:border-grape"
                          >
                            <Heart className={`h-5 w-5 ${liked ? 'fill-current' : ''}`} aria-hidden="true" />
                          </button>
                        </div>
                        <ul aria-label="Amenities" className="mt-2.5 flex flex-wrap gap-1.5">
                          {t.amenities.map((a) => (
                            <li key={a} className="rounded-full bg-lav px-2.5 py-1 text-[13px] font-medium">
                              {a}
                            </li>
                          ))}
                        </ul>
                        <ul aria-label="Showtimes" className="mt-4 flex flex-wrap gap-2.5">
                          {shows.map((s) => (
                            <li key={s.id} className="flex">
                              <ShowChip show={s} onPick={() => go(`${base}/show/${s.id}/seats`)} />
                            </li>
                          ))}
                        </ul>
                        <p className="mt-3.5 flex items-center gap-2 text-sm text-muted">
                          <RefreshCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {t.cancellable ? 'Free cancellation up to 2 hours before the show' : 'Tickets can’t be cancelled'}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <div className="rounded-[28px] bg-lav p-8 text-center">
                <h2 className="font-sora text-xl font-bold">{filtered && data?.length ? 'No shows match these filters' : 'No more shows on this day'}</h2>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  {filtered && data && data.length > 0 ? (
                    <button type="button" onClick={() => setParams(date === days[0] ? {} : { date }, { replace: true, state })} className={btn.primary}>
                      Clear filters
                    </button>
                  ) : (
                    nextDay && (
                      <button type="button" onClick={() => set('date', nextDay)} className={btn.primary}>
                        See the next day
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </section>
          <aside className="lg:sticky lg:top-[92px]">
            <TheatreMap city={city} theatres={list.map((t) => t.theatre)} here={here} lit={lit} onLit={setLit} onPick={toCard} />
          </aside>
        </div>
      </Page>
    </div>
  )
}

export default function Theatres() {
  const loading = (
    <Page>
      <Skeleton className="mb-8 h-36 max-w-xl" />
      <Cards />
    </Page>
  )
  return <InMovie loading={loading}>{(city, movie) => <Listing city={city} movie={movie} />}</InMovie>
}
