import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type BloomEffect } from 'postprocessing'
import { dayLive } from '../store/useDayNight'

/** Desktop-only post-processing: neon bloom that swells at night, a soft vignette and filmic tone mapping. `samples` sets edge smoothing, the costliest part on built-in graphics. */
export default function Effects({ samples }: { samples: number }) {
  const bloom = useRef<BloomEffect>(null)
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = 0.12 + dayLive.glow * 0.85
  })
  return (
    <EffectComposer multisampling={samples}>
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
