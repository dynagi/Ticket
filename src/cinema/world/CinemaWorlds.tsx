import { lazy, Suspense, useEffect, useState } from 'react'
import { cinemaApi } from '../../data/cinema/cinemaApi'
import type { City } from '../../data/cinema/types'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import type { StageKind } from './stageOf'

const CityWorld = lazy(() => import('./CityWorld'))
const GalleryWorld = lazy(() => import('./GalleryWorld'))
const SpotlightWorld = lazy(() => import('./SpotlightWorld'))
const TheatreWorld = lazy(() => import('./TheatreWorld'))

/** The scene behind each step after the lobby. Only the current one exists. */
export default function CinemaWorlds({ kind, cityId, tier, reducedMotion }: { kind: StageKind; cityId: string; tier: DeviceTier; reducedMotion: boolean }) {
  const [city, setCity] = useState<City | null>(null)
  useEffect(() => {
    void cinemaApi.city(cityId).then(setCity)
  }, [cityId])
  const look = { still: reducedMotion, desktop: tier === 'desktop' }
  return (
    <Suspense fallback={null}>
      {kind === 'city' && <CityWorld {...look} />}
      {kind === 'movies' && <GalleryWorld {...look} />}
      {kind === 'details' && <SpotlightWorld {...look} />}
      {kind === 'theatres' && city && <TheatreWorld key={city.id} city={city} {...look} />}
    </Suspense>
  )
}
