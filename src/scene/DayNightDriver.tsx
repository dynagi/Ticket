import { useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { runDayNight, tickDayNight } from '../store/useDayNight'
import { useMats } from './materials'
import { updateSkyColors } from './skyColors'

/** Moves the clock on and sets every glowing material, once per frame, before anything else runs. */
export default function DayNightDriver() {
  const { updateGlow } = useMats()
  useEffect(() => runDayNight(), [])
  useFrame(({ clock }, dt) => {
    tickDayNight(Math.min(dt, 0.1))
    updateSkyColors()
    updateGlow(clock.elapsedTime)
  }, -500)
  return null
}
