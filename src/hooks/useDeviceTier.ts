import { useEffect, useState } from 'react'

export type DeviceTier = 'desktop' | 'tablet' | 'mobile'

function computeTier(): DeviceTier {
  const w = window.innerWidth
  const coarse = window.matchMedia('(pointer: coarse)').matches
  if (w < 640) return 'mobile'
  if (w < 1024 || coarse) return 'tablet'
  return 'desktop'
}

/** Picks the 3D quality level from screen size and input type. */
export function useDeviceTier(): DeviceTier {
  const [tier, setTier] = useState<DeviceTier>(computeTier)
  useEffect(() => {
    const onResize = () => setTier(computeTier())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return tier
}

export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}
