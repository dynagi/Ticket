import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { cine } from '../intro/live'

export interface Quality {
  /** Sharpness: never more than this many pixels per screen pixel. */
  dpr: number
  /** Edge smoothing. */
  samples: number
  /** Share of the usual crowd and traffic. */
  people: number
  shadows: boolean
}
/** From best to lightest. */
export const LEVELS: Quality[] = [
  { dpr: 1.5, samples: 4, people: 1, shadows: true },
  { dpr: 1.1, samples: 2, people: 1, shadows: true },
  { dpr: 0.9, samples: 0, people: 0.6, shadows: true },
  { dpr: 0.75, samples: 0, people: 0.35, shadows: false },
]

// Development only: ?quality=0…3 holds one level, for checking how it looks.
const held = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('quality') : null
export const START_LEVEL = held ? Math.min(LEVELS.length - 1, Number(held) || 0) : 0

const WINDOW = 2
const TOO_SLOW = 40
const COMFORTABLE = 56

/**
 * Watches the frame rate and steps the picture down when the device struggles. It tries a better
 * level again after a long smooth spell, but never one that has already been too slow twice,
 * and never during the welcome film, where the change would show as a stutter.
 */
export default function QualityGuard({ level, onChange, active }: { level: number; onChange: (level: number) => void; active: boolean }) {
  const w = useRef({ frames: 0, time: 0, slow: 0, smooth: 0, rest: 5, failed: LEVELS.map(() => 0) })
  useEffect(() => {
    // New levels and new places need a moment to settle.
    Object.assign(w.current, { frames: 0, time: 0, slow: 0, smooth: 0, rest: 3 })
  }, [level, active])
  useFrame((_, delta) => {
    if (held || !active) return
    const s = w.current
    // Coming back from another tab isn't slowness.
    if (delta > 0.6) return
    if (s.rest > 0) {
      s.rest -= delta
      return
    }
    s.frames++
    s.time += delta
    if (s.time < WINDOW) return
    const fps = s.frames / s.time
    s.frames = s.time = 0
    s.slow = fps < TOO_SLOW ? s.slow + 1 : 0
    s.smooth = fps > COMFORTABLE ? s.smooth + 1 : 0
    if ((s.slow >= 2 || (s.slow && fps < 24)) && level < LEVELS.length - 1) {
      s.failed[level]++
      onChange(level + 1)
    } else if (s.smooth >= 8 && level > 0 && s.failed[level - 1] < 2 && !cine.on) onChange(level - 1)
  })
  return null
}
