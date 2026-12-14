import { lazy, Suspense, useEffect, useState } from 'react'
import { cinemaApi } from '../../data/cinema/cinemaApi'
import type { City } from '../../data/cinema/types'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { useStage } from './stage'
import type { StageKind } from './stageOf'

const CityWorld = lazy(() => import('./CityWorld'))
const GalleryWorld = lazy(() => import('./GalleryWorld'))
const SpotlightWorld = lazy(() => import('./SpotlightWorld'))
const TheatreWorld = lazy(() => import('./TheatreWorld'))
const TheatreCityWorld = lazy(() => import('./TheatreCityWorld'))
const AuditoriumWorld = lazy(() => import('./AuditoriumWorld'))
const FoyerWorld = lazy(() => import('./FoyerWorld'))

/** The scene behind each step after the lobby. Only the current one exists. */
export default function CinemaWorlds({ kind, cityId, tier, reducedMotion }: { kind: StageKind; cityId: string; tier: DeviceTier; reducedMotion: boolean }) {
  const [city, setCity] = useState<City | null>(null)
  useEffect(() => {
    void cinemaApi.city(cityId).then(setCity)
  }, [cityId])
  const onFoot = useStage((s) => s.walk)
  const movie = useStage((s) => s.movie)
  const inside = useStage((s) => s.inside)
  const theatres = useStage((s) => s.theatres)
  const look = { still: reducedMotion, desktop: tier === 'desktop' }
  return (
    <Suspense fallback={null}>
      {kind === 'city' && <CityWorld {...look} />}
      {kind === 'movies' && <GalleryWorld {...look} />}
      {kind === 'details' && <SpotlightWorld {...look} />}
      {kind === 'seats' && <AuditoriumWorld movie={movie} {...look} />}
      {kind === 'theatres' && inside && <FoyerWorld theatre={theatres.find((t) => t.id === inside) ?? null} movie={movie} {...look} />}
      {kind === 'theatres' && !inside && city && (onFoot ? <TheatreCityWorld key={`walk-${city.id}`} city={city} {...look} /> : <TheatreWorld key={city.id} city={city} {...look} />)}
    </Suspense>
  )
}
