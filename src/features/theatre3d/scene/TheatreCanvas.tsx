// The theatre's own 3D canvas: the camera, fog and bloom, every part of the hall and the
// format's own effects (3D pop-outs, 4DX, the Atmos sound object). One render loop; all
// per-frame work happens in frame callbacks reading the director's fields.

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import type { BloomEffect } from 'postprocessing'
import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import CameraDirector from '../camera/CameraDirector'
import { TheatreContext, type TheatreRuntime } from '../context'
import { TheatreStoreContext, type TheatreStore } from '../store/theatreStore'
import type { TrailerInfo } from '../trailer/ProceduralTrailer'
import AtmosObject from '../effects/AtmosObject'
import FourDX from '../effects/FourDX'
import type { FourDXProgramme } from '../effects/fourdxTimeline'
import ThreeDPopouts from '../effects/ThreeDPopouts'
import Audience from './Audience'
import Projector from './Projector'
import Room from './Room'
import Screen from './Screen'
import Seats from './Seats'
import type { SideScreenCue } from '../lib/sideScreens'
import SideScreens from './SideScreens'
import Speakers from './Speakers'

RectAreaLightUniformsLib.init()

/** Fog thickens and the screen's glow blooms more as the lights go down. */
function Atmosphere({ runtime, store }: { runtime: TheatreRuntime; store: TheatreStore }) {
  const scene = useThree((s) => s.scene)
  const bloom = useRef<BloomEffect>(null)
  const fog = useMemo(() => new THREE.FogExp2('#06050c', 0.012), [])
  useEffect(() => {
    scene.background = new THREE.Color('#040309')
    scene.fog = fog
    return () => {
      scene.fog = null
      scene.background = null
    }
  }, [scene, fog])
  const first = useRef(true)
  useFrame(() => {
    const k = runtime.director.H
    fog.density = 0.01 + 0.008 * (1 - k) + runtime.director.fogExtra
    if (bloom.current) bloom.current.intensity = 0.35 + 0.4 * (1 - k)
    if (first.current) {
      first.current = false
      store.set({ ready: true })
    }
  })
  if (runtime.quality === 'low') return null
  return (
    <EffectComposer multisampling={4}>
      <Bloom ref={bloom} intensity={0.55} luminanceThreshold={0.82} luminanceSmoothing={0.3} mipmapBlur radius={0.6} />
    </EffectComposer>
  )
}

export interface TheatreCanvasProps {
  runtime: TheatreRuntime
  store: TheatreStore
  trailerUrl: string | null
  trailerInfo: TrailerInfo
  effectsTimeline?: FourDXProgramme
  sideTrailerUrls?: readonly [string, string]
  sideScreenTimeline?: readonly SideScreenCue[]
}

export default function TheatreCanvas({ runtime, store, trailerUrl, trailerInfo, effectsTimeline, sideTrailerUrls, sideScreenTimeline }: TheatreCanvasProps) {
  const low = runtime.quality === 'low'
  const { cfg } = runtime.director
  return (
    <Canvas
      flat
      dpr={[1, low ? 1 : 1.5]}
      shadows={low ? false : 'percentage'}
      gl={{ antialias: !low, powerPreference: 'high-performance' }}
      camera={{ fov: 62, near: 0.04, far: 140, position: [0, 7.5, 8.5] }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
      aria-label="3D view of the cinema hall"
    >
      <TheatreStoreContext.Provider value={store}>
        <TheatreContext.Provider value={runtime}>
          <CameraDirector />
          <Room />
          <Screen trailerUrl={trailerUrl} info={trailerInfo} />
          {cfg.screenx && <SideScreens sideTrailerUrls={sideTrailerUrls} timeline={sideScreenTimeline} />}
          <Seats />
          <Audience />
          <Projector />
          <Speakers />
          {cfg.glasses && <ThreeDPopouts />}
          {cfg.fx4 && <FourDX programme={effectsTimeline} />}
          {cfg.overhead && <AtmosObject />}
          <Atmosphere runtime={runtime} store={store} />
        </TheatreContext.Provider>
      </TheatreStoreContext.Provider>
    </Canvas>
  )
}
