import { Check, LocateFixed, MapPin, Search } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { cinemaApi } from '../../data/cinema/cinemaApi'
import type { CitySummary } from '../../data/cinema/types'
import { setHere } from '../here'
import { useGo } from '../nav'
import { useCities, useMovies } from '../queries'
import { useSaved } from '../saved'
import Dialog from '../ui/Dialog'
import Landmark from '../ui/Landmark'
import { btn, count, Page, plural, Skeleton } from '../ui/kit'
import { wish } from '../world/stage'

const matches = (c: CitySummary, q: string) => `${c.name} ${c.state}`.toLowerCase().includes(q.trim().toLowerCase())

/** City search box that suggests as you type. */
export function CitySearch({ cities, onPick }: { cities: CitySummary[]; onPick: (c: CitySummary) => void }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const id = useId()
  const found = useMemo(() => (query.trim() ? cities.filter((c) => matches(c, query)).slice(0, 6) : []), [cities, query])
  const show = open && query.trim() !== ''

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (found.length) setAt((i) => (i + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length)
    } else if (e.key === 'Enter' && found[at]) {
      e.preventDefault()
      onPick(found[at])
    } else if (e.key === 'Escape' && (show || query)) {
      // First Esc clears the box; the next one goes back a step.
      e.preventDefault()
      setQuery('')
    }
  }

  return (
    <div className="relative min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">
        Search for your city
      </label>
      <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-grape" aria-hidden="true" />
      <input
        id={id}
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-activedescendant={show && found[at] ? `${id}-${found[at].id}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Search for your city"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setAt(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="h-14 w-full rounded-full border border-lav-2 bg-white pl-13 pr-5 text-base text-navy shadow-soft placeholder:text-muted"
      />
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label="Matching cities"
        className={`absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-card border border-lav-2 bg-white p-2 text-left shadow-soft ${show && found.length ? '' : 'hidden'}`}
      >
        {found.map((c, i) => (
          <li
            key={c.id}
            id={`${id}-${c.id}`}
            role="option"
            aria-selected={i === at}
            // Keep focus in the box, so the list is still there when the click lands.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(c)}
            onMouseEnter={() => setAt(i)}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-4 aria-selected:bg-lav"
          >
            <MapPin className="h-4 w-4 text-grape" aria-hidden="true" />
            <span className="font-semibold">{c.name}</span>
            <span className="text-sm text-muted">{c.state}</span>
          </li>
        ))}
      </ul>
      <p role="status" className={show && !found.length ? 'mt-2 px-5 text-left text-sm text-muted' : 'sr-only'}>
        {show && !found.length ? `We’re not in “${query.trim()}” yet. Try a bigger city nearby.` : ''}
      </p>
    </div>
  )
}

export function AllCities({ cities, onPick, onClose }: { cities: CitySummary[]; onPick: (c: CitySummary) => void; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const list = cities.filter((c) => matches(c, query)).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Dialog title="All cities" wide onClose={onClose}>
      <label className="sr-only" htmlFor="all-cities">
        Filter cities
      </label>
      <input
        id="all-cities"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Type a city or state"
        autoComplete="off"
        className="h-12 w-full rounded-full border border-lav-2 px-5 placeholder:text-muted"
      />
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onPick(c)} className="min-h-14 w-full rounded-2xl border border-lav-2 px-4 py-2 text-left transition hover:border-grape hover:bg-lav">
              <span className="block font-semibold">{c.name}</span>
              <span className="block text-sm text-muted">
                {c.state}, {plural(c.cinemas, 'cinema')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!list.length && <p className="py-6 text-center text-muted">No city matches “{query}”.</p>}
    </Dialog>
  )
}

/** The film picked in the lobby, if that is how the visitor got here. */
export function useWished() {
  const { data } = useMovies()
  const [id] = useState(() => (wish.open ? wish.film : null))
  return data?.find((m) => m.id === id)
}

/** Everything choosing a city needs; `leave` is how to move on (plain, or with a camera move). */
export function useCityChoice(leave: (to: string) => void) {
  const [saved, save] = useSaved<string | null>('city', null)
  const [message, setMessage] = useState('')
  const [locating, setLocating] = useState(false)
  const choose = (c: { id: string }) => {
    save(c.id)
    // Coming from a poster in the lobby, the film is already decided.
    const film = wish.open ? wish.film : null
    wish.open = false
    leave(film ? `/cinema/${c.id}/movie/${film}${wish.book ? '/theatres' : ''}` : `/cinema/${c.id}/movies`)
  }

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setMessage('Your browser can’t share a location. Pick your city below.')
      return
    }
    setLocating(true)
    setMessage('Finding the nearest city…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setHere({ lat: coords.latitude, lng: coords.longitude })
        choose(cinemaApi.nearestCity(coords.latitude, coords.longitude))
      },
      (e) => {
        setLocating(false)
        setMessage(
          e.code === e.PERMISSION_DENIED
            ? 'Location is turned off for this site. Pick your city below.'
            : 'We couldn’t find your location. Pick your city below.',
        )
      },
      { timeout: 10_000, maximumAge: 600_000 },
    )
  }

  return { saved, choose, locate, locating, message }
}

export default function ChooseCity() {
  const { data: cities } = useCities()
  const [all, setAll] = useState(false)
  const { saved, choose, locate, locating, message } = useCityChoice(useGo())
  const wished = useWished()
  const popular = cities?.filter((c) => c.popular)
  // A city chosen from the full list still shows as selected.
  const other = cities?.find((c) => c.id === saved && !c.popular)

  return (
    <div className="min-h-[calc(100dvh-70px)] overflow-hidden bg-gradient-to-b from-white to-lav">
      <Page>
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="font-sora text-4xl font-extrabold leading-tight sm:text-5xl">{wished ? `Where will you watch ${wished.title}?` : 'Where are you watching?'}</h1>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <CitySearch cities={cities ?? []} onPick={choose} />
            <button type="button" onClick={locate} disabled={locating} className={`${btn.light} min-h-14`}>
              <LocateFixed className="h-5 w-5 text-grape" aria-hidden="true" />
              Use my location
            </button>
          </div>
          <p role="status" className="mt-3 min-h-6 text-[15px] text-muted">
            {message || (other ? `Last time you chose ${other.name}.` : '')}
          </p>
        </div>

        <h2 className="sr-only">Popular cities</h2>
        <div className="mx-auto mt-2 max-w-6xl perspective-[1300px] sm:-mt-2">
          <ul className="grid grid-cols-2 gap-3 rounded-[36px] bg-lav-2/60 p-3 shadow-[0_50px_60px_-40px_rgba(40,20,110,0.6)] transform-3d sm:grid-cols-3 sm:gap-5 sm:p-6 md:rotate-x-[24deg] lg:grid-cols-5">
            {popular
              ? popular.map((c) => {
                  const selected = c.id === saved
                  return (
                    <li key={c.id} className="transform-3d">
                      <button
                        type="button"
                        onClick={() => choose(c)}
                        aria-current={selected || undefined}
                        className={`group relative block w-full overflow-hidden rounded-card border-2 bg-white text-left shadow-soft transition duration-300 hover:translate-z-10 hover:border-grape focus-visible:translate-z-10 motion-reduce:hover:translate-z-0 ${
                          selected ? 'border-grape' : 'border-white'
                        }`}
                      >
                        <span className="block bg-gradient-to-b from-lav to-lav-2 px-4 pt-4">
                          <Landmark kind={c.landmark} active={selected} className="mx-auto h-24 w-full sm:h-28" />
                        </span>
                        {selected && (
                          <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-sun px-2.5 py-1 text-xs font-bold text-navy">
                            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                            Selected
                          </span>
                        )}
                        <span className="block p-3.5 pr-2">
                          <span className="block font-sora text-lg font-bold">{c.name}</span>
                          <span className="mt-0.5 block text-[12.5px] tracking-tight text-muted lg:whitespace-nowrap">
                            {plural(c.cinemas, 'cinema')} · {count(c.showsToday)} shows today
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })
              : Array.from({ length: 10 }, (_, i) => (
                  <li key={i}>
                    <Skeleton className="h-48" />
                  </li>
                ))}
          </ul>
        </div>

        <div className="mt-8 text-center">
          <button type="button" onClick={() => setAll(true)} className={btn.light}>
            See all cities
          </button>
        </div>
      </Page>
      {all && cities && <AllCities cities={cities} onPick={choose} onClose={() => setAll(false)} />}
    </div>
  )
}
