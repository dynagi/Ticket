import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { CATEGORIES } from '../data/categories'
import type { DeviceTier } from '../hooks/useDeviceTier'
import { auraStore, setHovered } from '../store/useAuraStore'
import CameraRig from '../navigation/CameraRig'
import type { StageKind } from '../cinema/world/stageOf'
import { cityLive } from './cityFrame'
import Screens from './ads/Screens'
import Crowd from './life/Crowd'
import Traffic from './life/Traffic'
import RoutePath from './RoutePath'
import Decorations from './Decorations'
import Effects, { LobbyEffects } from './Effects'
import Environment from './Environment'
import EntranceGlow from './EntranceGlow'
import IntroDirector from '../intro/IntroDirector'
import QualityGuard, { LEVELS, START_LEVEL } from './QualityGuard'
import MarketplaceBuilding from './MarketplaceBuilding'
import { MaterialsProvider } from './materials'
import DayNightDriver from './DayNightDriver'
import Landmarks from './landmarks'
import Palace from './Palace'
import { SHOP_INTERIORS, SHOP_PROPS } from './shops'
import InteriorLight from './InteriorLight'
import Beacon from './world/Beacon'
import CityGate from './world/CityGates'
import Drones from './world/Drones'
import Buildings from './world/Buildings'
import Roads from './world/Roads'
import Skyline from './world/Skyline'
import SkyRail from './world/SkyRail'
import StreetLamps from './world/StreetLamps'

const CinemaWorlds = lazy(() => import('../cinema/world/CinemaWorlds'))
const LobbyWorld = lazy(() => import('../cinema/lobby/LobbyWorld'))

// Frame-rate panel: development builds only, with ?stats in the URL.
const DevStats =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('stats') ? lazy(() => import('./DevStats')) : null

/** Reports texture loading progress to the loading screen. */
function ProgressReporter() {
  const { progress } = useProgress()
  useEffect(() => {
    if (auraStore.get().phase === 'loading') auraStore.set({ progress })
  }, [progress])
  return null
}

/** Mounted after everything inside Suspense has loaded: wait two frames for shaders, then start the intro. */
function Ready() {
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const s = auraStore.get()
        if (s.phase === 'loading') auraStore.set({ phase: s.wantsIntro && !s.startAtCinema ? 'opening' : 'intro', progress: 100 })
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [])
  return null
}

/** Real lights that follow the camera from lamp to lamp. */
const LAMP_LIGHTS: Record<DeviceTier, number> = { desktop: 4, tablet: 2, mobile: 0 }
const DRONES: Record<DeviceTier, number> = { desktop: 9, tablet: 6, mobile: 4 }
const CROWD: Record<DeviceTier, number> = { desktop: 440, tablet: 220, mobile: 130 }
const TRAFFIC_SIZE: Record<DeviceTier, number> = { desktop: 170, tablet: 100, mobile: 70 }

export type SceneView = 'city' | 'lobby' | 'stage' | 'off'

/** The whole city. Once built it stays in memory; hidden and frozen while the visitor is in the cinema. */
function City({ tier, reducedMotion, active, level }: { tier: DeviceTier; reducedMotion: boolean; active: boolean; level: number }) {
  const { people, shadows } = LEVELS[level]
  return (
    <group visible={active}>
      <Environment tier={tier} shadows={shadows} />
      <Suspense fallback={null}>
        <MaterialsProvider>
          <DayNightDriver />
          <Roads />
          <Buildings tier={tier} />
          <Screens sharp={tier === 'desktop'} />
          <Landmarks tier={tier} />
          <CityGate />
          <Palace />
          <Beacon />
          <SkyRail />
          <StreetLamps lights={LAMP_LIGHTS[tier]} />
          <Drones count={DRONES[tier]} />
          <Skyline />
          {CATEGORIES.map((c) => {
            const Props = SHOP_PROPS[c.id]
            return (
              <MarketplaceBuilding key={c.id} category={c} interior={SHOP_INTERIORS[c.id]}>
                <Props />
              </MarketplaceBuilding>
            )
          })}
          <Decorations />
          {tier !== 'mobile' && <InteriorLight />}
          <Traffic count={Math.round(TRAFFIC_SIZE[tier] * people)} />
          <Crowd count={Math.round(CROWD[tier] * people)} />
          <RoutePath />
          <EntranceGlow />
          <Ready />
        </MaterialsProvider>
      </Suspense>
      <IntroDirector reducedMotion={reducedMotion} />
      <CameraRig reducedMotion={reducedMotion} />
    </group>
  )
}

/** The one canvas. `view` picks what it draws; 'off' stops it while a plain page covers it. */
export default function MarketplaceScene({ tier, reducedMotion, view, stage, cityId }: { tier: DeviceTier; reducedMotion: boolean; view: SceneView; stage: StageKind | null; cityId: string }) {
  // Never sharper than the screen itself, and capped so big displays stay smooth.
  const maxDpr = Math.min(window.devicePixelRatio || 1, tier === 'desktop' ? 1.5 : 1.25)
  const [level, setLevel] = useState(START_LEVEL)
  const { dpr, samples } = LEVELS[level]
  const inCity = view === 'city'
  const [cityBuilt, setCityBuilt] = useState(inCity)
  if (inCity && !cityBuilt) setCityBuilt(true)

  useLayoutEffect(() => {
    cityLive.paused = !inCity
  }, [inCity])

  return (
    <>
      <ProgressReporter />
      <Canvas
        shadows={tier === 'desktop' ? 'percentage' : false}
        dpr={Math.min(maxDpr, dpr)}
        frameloop={view === 'off' ? 'never' : 'always'}
        gl={{ antialias: tier !== 'desktop', powerPreference: 'high-performance' }}
        camera={{ fov: 50, near: 0.2, far: 1500, position: [120, 190, 360] }}
        onPointerMissed={() => setHovered(null)}
        // Only the picture is hidden from screen readers; buttons floating in the scene are not.
        onCreated={({ gl }) => gl.domElement.setAttribute('aria-hidden', 'true')}
      >
        <QualityGuard level={level} onChange={setLevel} active={view !== 'off'} />
        {DevStats && (
          <Suspense fallback={null}>
            <DevStats />
          </Suspense>
        )}
        {cityBuilt && <City tier={tier} reducedMotion={reducedMotion} active={inCity} level={level} />}
        {tier === 'desktop' && inCity && <Effects samples={samples} />}
        {view === 'lobby' && (
          <Suspense fallback={null}>
            <LobbyWorld tier={tier} reducedMotion={reducedMotion} />
          </Suspense>
        )}
        {/* Kept while it is covered, so scrolling back up shows it at once. */}
        {stage && (
          <Suspense fallback={null}>
            <CinemaWorlds kind={stage} cityId={cityId} tier={tier} reducedMotion={reducedMotion} />
          </Suspense>
        )}
        {tier === 'desktop' && (view === 'lobby' || stage) && <LobbyEffects samples={Math.max(2, samples)} />}
      </Canvas>
    </>
  )
}
