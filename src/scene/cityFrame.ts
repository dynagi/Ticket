import { useFrame as useEveryFrame, type RenderCallback } from '@react-three/fiber'

/** The city stays in memory while the visitor is in the cinema, but stops moving. */
export const cityLive = { paused: false }

/** useFrame for anything in the city: does nothing while the city is paused. */
export function useFrame(callback: RenderCallback, priority?: number) {
  useEveryFrame((state, delta, frame) => {
    if (!cityLive.paused) callback(state, delta, frame)
  }, priority)
}
