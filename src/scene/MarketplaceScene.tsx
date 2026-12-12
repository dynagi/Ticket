import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor, useProgress } from '@react-three/drei'
import { CATEGORIES } from '../data/categories'
import type { DeviceTier } from '../hooks/useDeviceTier'
import { auraStore, setHovered } from '../store/useAuraStore'
import CameraRig from '../navigation/CameraRig'
import type { StageKind } from '../cinema/world/stageOf'
import { cityLive } from './cityFrame'
import Crowd from './Crowd'
import Decorations from './Decorations'
import Effects, { LobbyEffects } from './Effects'
import Environment from './Environment'
import MarketplaceBuilding from './MarketplaceBuilding'
import { MaterialsProvider } from './materials'
import DayNightDriver from './DayNightDriver'
import Palace from './Palace'
import { SHOP_INTERIORS, SHOP_PROPS } from './shops'
import InteriorLight from './InteriorLight'
import Beacon from './world/Beacon'
import CityGates from './world/CityGates'
import Drones from './world/Drones'
import HeritageBlocks from './world/HeritageBlocks'
import Skyline from './world/Skyline'
import SkyRail from './world/SkyRail'
import StreetLamps from './world/StreetLamps'
import Streets from './world/Streets'
import Towers from './world/Towers'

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
        if (auraStore.get().phase === 'loading') auraStore.set({ phase: 'intro', progress: 100 })
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [])
  return null
}

/** Real lights that follow the camera from lamp to lamp. */
const LAMP_LIGHTS: Record<DeviceTier, number> = { desktop: 4, tablet: 2, mobile: 0 }
const DRONES: Record<DeviceTier, number> = { desktop: 9, tablet: 6, mobile: 4 }
const CROWD: Record<DeviceTier, number> = { desktop: 130, tablet: 60, mobile: 30 }

export type SceneView = 'city' | 'lobby' | 'stage' | 'off'

/** The whole city. Once built it stays in memory; hidden and frozen while the visitor is in the cinema. */
function City({ tier, reducedMotion, active }: { tier: DeviceTier; reducedMotion: boolean; active: boolean }) {
  return (
    <group visible={active}>
      <Environment tier={tier} />
      <Suspense fallback={null}>
        <MaterialsProvider>
          <DayNightDriver />
          <Streets />
          <HeritageBlocks />
          <Towers tier={tier} />
          <CityGates />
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
          {CROWD[tier] > 0 && <Crowd count={CROWD[tier]} />}
          <Ready />
        </MaterialsProvider>
      </Suspense>
      <CameraRig reducedMotion={reducedMotion} />
    </group>
  )
}

/** The one canvas. `view` picks what it draws; 'off' stops it while a plain page covers it. */
export default function MarketplaceScene({ tier, reducedMotion, view, stage, cityId }: { tier: DeviceTier; reducedMotion: boolean; view: SceneView; stage: StageKind | null; cityId: string }) {
  // Never sharper than the screen itself, and capped so big displays stay smooth.
  const maxDpr = Math.min(window.devicePixelRatio || 1, tier === 'desktop' ? 1.5 : 1.25)
  const [fast, setFast] = useState(true)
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
        dpr={fast ? maxDpr : Math.min(maxDpr, 1)}
        frameloop={view === 'off' ? 'never' : 'always'}
        gl={{ antialias: tier !== 'desktop', powerPreference: 'high-performance' }}
        camera={{ fov: 50, near: 0.2, far: 1200, position: [110, 140, 260] }}
        onPointerMissed={() => setHovered(null)}
        // Only the picture is hidden from screen readers; buttons floating in the scene are not.
        onCreated={({ gl }) => gl.domElement.setAttribute('aria-hidden', 'true')}
      >
        {/* If the device struggles, drops to 1x and lighter edge smoothing; stays there if it can't settle. */}
        <PerformanceMonitor bounds={() => [50, 58]} flipflops={2} onDecline={() => setFast(false)} onIncline={() => setFast(true)} onFallback={() => setFast(false)} />
        {DevStats && (
          <Suspense fallback={null}>
            <DevStats />
          </Suspense>
        )}
        {cityBuilt && <City tier={tier} reducedMotion={reducedMotion} active={inCity} />}
        {tier === 'desktop' && inCity && <Effects samples={fast ? 4 : 2} />}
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
        {tier === 'desktop' && (view === 'lobby' || stage) && <LobbyEffects samples={fast ? 4 : 2} />}
      </Canvas>
    </>
  )
}
