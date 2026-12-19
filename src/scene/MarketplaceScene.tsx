import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import * as THREE from 'three'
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
import Holograms from './future/Holograms'
import LightLines from './future/LightLines'
import MegaTowers from './future/MegaTowers'
import SkyTraffic from './future/SkyTraffic'
import Beacon from './world/Beacon'
import CityGate from './world/CityGates'
import Airship from './world/Airship'
import Drones from './world/Drones'
import Fireworks from './world/Fireworks'
import Buildings from './world/Buildings'
import BuildingDetails from './world/BuildingDetails'
import StreetDetails from './world/StreetDetails'
import Roads from './world/Roads'
import Skyline from './world/Skyline'
import SkyRail from './world/SkyRail'
import StreetLamps from './world/StreetLamps'

const CinemaWorlds = lazy(() => import('../cinema/world/CinemaWorlds'))
const AirWorlds = lazy(() => import('../air/world/AirWorlds'))
const RailWorlds = lazy(() => import('../rail/world/RailWorlds'))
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

/**
 * Mounted after everything inside Suspense has loaded. Behind the loading screen it prepares the
 * shaders and shapes of things not yet in view, which would otherwise stall the picture the first
 * time each came into sight; then it starts the intro.
 */
function Ready({ effects }: { effects: boolean }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    let raf = 0
    const after = (frames: number, then: () => void) => {
      raf = requestAnimationFrame(() => (frames > 1 ? after(frames - 1, then) : then()))
    }
    const start = () => {
      const s = auraStore.get()
      if (s.phase === 'loading') auraStore.set({ phase: s.wantsIntro && !s.startAtCinema ? 'opening' : 'intro', progress: 100 })
    }
    // By the second frame the lights and reflections that shaders depend on are in place.
    after(2, () => {
      // Shaders differ between drawing to the screen and drawing for the effects that follow.
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
      const before = gl.getRenderTarget()
      if (effects) gl.setRenderTarget(target)
      gl.compile(scene, camera)
      // Draw every hidden thing once, tiny, so its shape is on the graphics card too.
      const hidden: THREE.Object3D[] = []
      const culled: THREE.Object3D[] = []
      scene.traverse((o) => {
        if (o.userData.warm && !o.visible) hidden.push(o)
      })
      for (const o of hidden) {
        o.visible = true
        if (o.frustumCulled) culled.push(o)
        o.frustumCulled = false
      }
      if (effects) gl.render(scene, camera)
      for (const o of hidden) o.visible = false
      for (const o of culled) o.frustumCulled = true
      gl.setRenderTarget(before)
      target.dispose()
      after(2, start)
    })
    return () => cancelAnimationFrame(raf)
  }, [gl, scene, camera, effects])
  return null
}

/** Real lights that follow the camera from lamp to lamp. */
const LAMP_LIGHTS: Record<DeviceTier, number> = { desktop: 4, tablet: 2, mobile: 0 }
const DRONES: Record<DeviceTier, number> = { desktop: 9, tablet: 6, mobile: 4 }
const CROWD: Record<DeviceTier, number> = { desktop: 440, tablet: 220, mobile: 130 }
const TRAFFIC_SIZE: Record<DeviceTier, number> = { desktop: 170, tablet: 100, mobile: 70 }
const SKY_TRAFFIC: Record<DeviceTier, number> = { desktop: 330, tablet: 200, mobile: 110 }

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
          <BuildingDetails tier={tier} />
          <StreetDetails tier={tier} />
          <Screens sharp={tier === 'desktop'} />
          <Landmarks tier={tier} />
          <CityGate />
          <Palace />
          <Beacon />
          <SkyRail />
          <StreetLamps lights={LAMP_LIGHTS[tier]} />
          <Drones count={DRONES[tier]} />
          <Airship reducedMotion={reducedMotion} />
          {!reducedMotion && <Fireworks />}
          <MegaTowers />
          <LightLines />
          <Holograms />
          <SkyTraffic count={Math.round(SKY_TRAFFIC[tier] * people)} />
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
          <Ready effects={tier === 'desktop'} />
        </MaterialsProvider>
      </Suspense>
      <IntroDirector reducedMotion={reducedMotion} />
      <CameraRig reducedMotion={reducedMotion} />
    </group>
  )
}

/** The one canvas. `view` picks what it draws; 'off' stops it while a plain page covers it. */
export default function MarketplaceScene({ tier, reducedMotion, view, stage, air, rail, cityId }: { tier: DeviceTier; reducedMotion: boolean; view: SceneView; stage: StageKind | null; air?: boolean; rail?: boolean; cityId: string }) {
  // Never sharper than the screen itself, and capped so big displays stay smooth.
  const maxDpr = Math.min(window.devicePixelRatio || 1, tier === 'desktop' ? 1.5 : 1.25)
  const [level, setLevel] = useState(START_LEVEL)
  const { dpr, samples } = LEVELS[level]
  const inCity = view === 'city'
  // One camera object for the life of the scene. A fresh object here would be applied to the camera
  // on every render, snapping it back to this position and undoing whatever world is driving it.
  const startCamera = useMemo(() => ({ fov: 50, near: 0.2, far: 1500, position: [120, 190, 360] as [number, number, number] }), [])
  // A machine that is not a roomy desktop keeps one world at a time: the city is let go while the
  // airport is open, rather than sitting on the graphics card behind it.
  const sparing = (!!air || !!rail) && (tier !== 'desktop' || level > 1)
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
        camera={startCamera}
        onPointerMissed={() => setHovered(null)}
        // Only the picture is hidden from screen readers; buttons floating in the scene are not.
        onCreated={({ gl, scene }) => {
          gl.domElement.setAttribute('aria-hidden', 'true')
          // A handle for measuring what a page actually costs, while developing only.
          if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __gl: gl, __scene: scene })
        }}
      >
        <QualityGuard level={level} onChange={setLevel} active={view !== 'off'} />
        {DevStats && (
          <Suspense fallback={null}>
            <DevStats />
          </Suspense>
        )}
        {cityBuilt && !sparing && <City tier={tier} reducedMotion={reducedMotion} active={inCity} level={level} />}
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
        {air && (
          <Suspense fallback={null}>
            <AirWorlds still={reducedMotion} tier={tier} level={level} />
          </Suspense>
        )}
        {rail && (
          <Suspense fallback={null}>
            <RailWorlds still={reducedMotion} tier={tier} level={level} />
          </Suspense>
        )}
        {tier === 'desktop' && (view === 'lobby' || stage) && <LobbyEffects samples={Math.max(2, samples)} glow={view === 'lobby'} lamps={stage === 'city'} />}
      </Canvas>
    </>
  )
}
