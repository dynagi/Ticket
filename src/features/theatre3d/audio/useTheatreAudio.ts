import { useEffect, useState } from 'react'
import type { TheatreLayout } from '../config/theatreLayout'
import { TheatreAudio } from './theatreAudio'

/**
 * The theatre's sound engine for as long as the theatre is on screen. It stays silent until
 * `init()` is called from a click or key press, and is closed on the way out.
 */
export function useTheatreAudio(layout: TheatreLayout): TheatreAudio {
  const [audio] = useState(() => new TheatreAudio(layout))
  useEffect(() => {
    // A tab coming back can find its sound suspended; wake it if it had been started.
    const wake = () => {
      if (document.visibilityState === 'visible') audio.resume()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      audio.dispose()
    }
  }, [audio])
  return audio
}
