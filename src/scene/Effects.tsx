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

/**
 * In the cinema: edge smoothing, and in the dark lobby a glow round its lights. Its worlds paint their
 * own colours; over the bright city ring only what shines past white (lamps, lit windows, fireworks)
 * glows, so the pale sky stays clear.
 */
export function LobbyEffects({ samples, glow, lamps = false }: { samples: number; glow: boolean; lamps?: boolean }) {
  return (
    <EffectComposer key={glow ? 'lobby' : lamps ? 'lamps' : 'world'} multisampling={samples}>
      {glow ? <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.85} luminanceSmoothing={0.25} /> : lamps ? <Bloom mipmapBlur intensity={0.9} luminanceThreshold={1.0} luminanceSmoothing={0.12} /> : <></>}
      <Vignette offset={glow ? 0.28 : 0.35} darkness={glow ? 0.55 : 0.18} />
    </EffectComposer>
  )
}
