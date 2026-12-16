import { useEffect, useState } from 'react'
import type { Hall } from '../lib/buildLayout'
import { TheatreAudio } from './theatreAudio'

/**
 * The theatre's sound engine for the hall on screen. It stays silent until `init()` is called
 * from a click or key press. A new hall (another format) gets a new engine with its own speaker
 * positions; the old one is closed. Made in an effect, so React's double mount in development
 * never leaves a closed engine in use.
 */
export function useTheatreAudio(hall: Hall): TheatreAudio | null {
  const [audio, setAudio] = useState<TheatreAudio | null>(null)
  useEffect(() => {
    const a = new TheatreAudio(hall)
    setAudio(a)
    // A tab coming back can find its sound suspended; wake it if it had been started.
    const wake = () => {
      if (document.visibilityState === 'visible') a.resume()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      a.dispose()
    }
  }, [hall])
  return audio
}
