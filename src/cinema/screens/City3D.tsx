import { ArrowRight, ChevronLeft, ChevronRight, LocateFixed } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CitySummary } from '../../data/cinema/types'
import { useTravel } from '../nav'
import { useCities } from '../queries'
import { glass, RoundButton, useArrowKeys } from '../ui/float'
import { btn, count, plural } from '../ui/kit'
import { ride } from '../world/city/flight'
import { listen, stage, useStage } from '../world/stage'
import { AllCities, CitySearch, useCityChoice, useWished } from './ChooseCity'

/** Panels over the ring of city islands. */
export default function City3D() {
  const { data } = useCities()
  const travel = useTravel()
  const { saved, choose, locate, locating, message } = useCityChoice(travel)
  const wished = useWished()
  const [all, setAll] = useState(false)
  const at = useStage((s) => s.cityAt)
  const ring = useStage((s) => s.cities)
  const city = ring[at]

  useEffect(() => {
    if (!data) return
    const popular = data.filter((c) => c.popular || c.id === saved)
    stage.set({ cities: popular, cityAt: Math.max(0, popular.findIndex((c) => c.id === saved)) })
    // The saved city only decides where the ring starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const turn = (by: number) => {
    const { cities, cityAt } = stage.get()
    if (cities.length) stage.set({ cityAt: (((cityAt + by) % cities.length) + cities.length) % cities.length })
  }
  /** Fly to the city first, so the camera goes into the right one; then on to its films. */
  const pick = (c: CitySummary) => {
    const { cities, cityAt } = stage.get()
    const i = cities.findIndex((x) => x.id === c.id)
    const near = i < 0 || i === cityAt
    if (i >= 0) stage.set({ cityAt: i })
    if (near) return choose(c)
    // Wait for the ride there to finish, however long its stops take.
    const from = performance.now()
    const wait = () => {
      const t = performance.now() - from
      if ((ride.phase === 'idle' && t > 250) || t > 30000) choose(c)
      else window.setTimeout(wait, 100)
    }
    window.setTimeout(wait, 250)
  }
  const latest = useRef({ turn, pick })
  latest.current = { turn, pick }
  useEffect(
    () =>
      listen({
        turn: (by) => latest.current.turn(by),
        pick: (id) => {
          const c = stage.get().cities.find((x) => x.id === id)
          if (c) latest.current.pick(c)
        },
      }),
    [],
  )
  useArrowKeys(turn)

  return (
    <main className="absolute inset-0 flex flex-col items-center justify-between gap-4 px-4 pb-5 pt-20 sm:pb-8 sm:pt-24">
      <div className="w-full max-w-2xl text-center">
        <h1 className={`font-sora font-extrabold leading-tight text-navy ${wished ? 'text-2xl sm:text-4xl' : 'text-3xl sm:text-5xl'}`}>{wished ? `Where will you watch ${wished.title}?` : 'Where are you watching?'}</h1>
        <div className="pointer-events-auto mt-4 flex gap-2 sm:gap-3">
          <CitySearch cities={data ?? []} onPick={pick} />
          <button type="button" onClick={locate} disabled={locating} aria-label="Use my location" className={`${btn.light} min-h-14 max-sm:w-14 max-sm:px-0`}>
            <LocateFixed className="h-5 w-5 text-grape" aria-hidden="true" />
            <span className="max-sm:hidden">Use my location</span>
          </button>
        </div>
        <p role="status" className={`mx-auto mt-3 w-fit text-[15px] ${message ? `${glass} px-4 py-2` : ''}`}>
          {message}
        </p>
      </div>

      {city && (
        <section aria-label="City in front" className={`${glass} pointer-events-auto flex w-full max-w-2xl animate-rise items-center gap-2 p-4 sm:gap-5 sm:p-5`}>
          <RoundButton label="Previous city" onClick={() => turn(-1)}>
            <ChevronLeft />
          </RoundButton>
          <div className="min-w-0 flex-1 text-center">
            <div aria-live="polite">
              <h2 className="font-sora text-2xl font-extrabold sm:text-3xl">{city.name}</h2>
              <p className="text-[15px] text-muted">
                {city.id === saved && 'Your last city. '}
                {plural(city.cinemas, 'cinema')}, {count(city.showsToday)} shows today
              </p>
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:gap-3">
              <button type="button" onClick={() => pick(city)} className={btn.primary}>
                {wished ? 'See this film' : 'See films'}<span className="max-sm:sr-only"> in {city.name}</span>
                <ArrowRight className="h-[18px] w-[18px] text-sun" strokeWidth={3} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setAll(true)} className={btn.light}>
                All cities
              </button>
            </div>
          </div>
          <RoundButton label="Next city" onClick={() => turn(1)}>
            <ChevronRight />
          </RoundButton>
        </section>
      )}
      {all && data && (
        <AllCities
          cities={data}
          onPick={(c) => {
            setAll(false)
            pick(c)
          }}
          onClose={() => setAll(false)}
        />
      )}
    </main>
  )
}
