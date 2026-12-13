import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type BloomEffect, type DepthOfFieldEffect } from 'postprocessing'
import { cine } from '../intro/live'
import { useAura } from '../store/useAuraStore'
import { dayLive } from '../store/useDayNight'

/** Desktop-only post-processing: neon bloom that swells at night, a soft vignette and filmic tone mapping. `samples` sets edge smoothing, the costliest part on built-in graphics. */
export default function Effects({ samples }: { samples: number }) {
  const bloom = useRef<BloomEffect>(null)
  const lens = useRef<DepthOfFieldEffect>(null)
  // The welcome film is shot with a real lens; the visitor's own eyes are sharp everywhere.
  const filming = useAura((s) => s.phase === 'loading' || s.phase === 'opening') && samples >= 2
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = 0.12 + dayLive.glow * 0.85
    const l = lens.current
    if (!l) return
    l.cocMaterial.focusDistance = cine.focus
    l.cocMaterial.focusRange = cine.focus * 1.6 + 4
    l.bokehScale = cine.blur * 2.2
  })
  return (
    // Built afresh when the lens goes on or off: its depth buffers can't be swapped in place.
    <EffectComposer key={filming ? 'film' : 'city'} multisampling={samples}>
      {filming ? <DepthOfField ref={lens} resolutionScale={0.5} bokehScale={0} /> : <></>}
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} />
      <Vignette offset={0.25} darkness={0.5} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

/** In the bright cinema lobby: only edge smoothing. The lobby paints its own colours. */
export function LobbyEffects({ samples }: { samples: number }) {
  return (
    <EffectComposer multisampling={samples}>
      <Vignette offset={0.35} darkness={0.18} />
    </EffectComposer>
  )
}
