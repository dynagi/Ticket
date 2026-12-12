import { useEffect, useRef } from 'react'
import { Stats } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'

/** Numbers the FPS check reads from the console: `__auraStats`. */
export interface AuraStats {
  fps: number
  calls: number
  triangles: number
  dpr: number
  gpu: string
}

/**
 * Development only, with ?stats in the URL: the stats.js panel, plus a one-second average
 * of frame rate, draw calls and triangles on `window.__auraStats`.
 */
export default function DevStats() {
  const gl = useThree((s) => s.gl)
  const tally = useRef({ frames: 0, since: 0 })

  useEffect(() => {
    // Post-processing renders several times a frame; count all of it.
    gl.info.autoReset = false
    return () => {
      gl.info.autoReset = true
    }
  }, [gl])

  useFrame(() => {
    const t = tally.current
    const now = performance.now()
    if (t.since === 0) t.since = now
    t.frames++
    if (now - t.since >= 1000) {
      const ctx = gl.getContext()
      const ext = ctx.getExtension('WEBGL_debug_renderer_info')
      const stats: AuraStats = {
        fps: Math.round((t.frames * 10000) / (now - t.since)) / 10,
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        dpr: gl.getPixelRatio(),
        gpu: ext ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown',
      }
      ;(window as unknown as { __auraStats: AuraStats }).__auraStats = stats
      t.frames = 0
      t.since = now
    }
    gl.info.reset()
  }, -1000)

  return <Stats />
}
