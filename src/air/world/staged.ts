// Building the whole terminal in one go locks the tab for long enough that the browser offers to
// kill the page. So it is built in waves, one a frame: the hall first, so there is something to
// look at, then the counters, then the apron and everything parked on it. Each wave is small
// enough to fit in a frame, and the tab answers the mouse all the way through.

import { useEffect, useState } from 'react'

/**
 * How many waves have been built so far, counting up to `waves` a frame at a time. Everything is
 * built at once when the visitor has asked for less motion, since the point is to avoid a stutter
 * they would rather not see anyway.
 */
export function useWaves(waves: number, atOnce = false) {
  const [built, setBuilt] = useState(atOnce ? waves : 1)
  useEffect(() => {
    if (built >= waves) return
    // Two frames a wave: one to build it, one to let the browser draw and listen before the next.
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => setBuilt((n) => n + 1))
    })
    return () => cancelAnimationFrame(raf)
  }, [built, waves])
  return built
}
