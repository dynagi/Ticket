// 4DX Screen's side walls: both walls are projection screens from the front screen's corners back
// along the room. They stay dark most of the time and the picture spreads onto them for the big
// scenes, then fades back to the front screen. Each wall has its own picture, its own soft light
// thrown back into the room, and a grey projection surface you see when it is off.
//
// What they show:
// - With the drawn trailer: its side-wall version of each scene (ProceduralTrailer.drawSide).
// - With a real video and side videos (`sideTrailerUrls`): those videos, kept in step with the
//   front one, during the cues of `sideScreenTimeline`, or all the time without one.
// - With a real video and only a `sideScreenTimeline`: the front picture carried on round the
//   walls, its outer edge stretched along them, during each cue.
// - With a real video and neither: nothing, as the walls only show what was made for them.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { cueLevel, type SideScreenCue } from '../lib/sideScreens'
import { sideHeight } from '../trailer/ProceduralTrailer'
import { useTheatre } from '../store/theatreStore'


/** Side-wall glow on the room, in the same units as the front screen's (see Screen.tsx). */
const GLOW = 9
interface Wall {
  dir: -1 | 1
  canvas: HTMLCanvasElement
  g: CanvasRenderingContext2D
  tex: THREE.CanvasTexture
  mat: THREE.MeshBasicMaterial
  light: THREE.RectAreaLight
  want: number
  lv: number
}

function useSideVideos(urls: readonly [string, string] | undefined) {
  const [videos, setVideos] = useState<HTMLVideoElement[]>([])
  useEffect(() => {
    if (!urls) return
    const vs = urls.map((url) => {
      const v = document.createElement('video')
      v.crossOrigin = 'anonymous'
      v.muted = true
      v.loop = true
      v.playsInline = true
      v.preload = 'auto'
      v.src = url
      return v
    })
    setVideos(vs)
    return () => {
      setVideos([])
      for (const v of vs) {
        v.pause()
        v.removeAttribute('src')
        v.load()
      }
    }
  }, [urls])
  return videos
}

export default function SideScreens({ sideTrailerUrls, timeline }: { sideTrailerUrls?: readonly [string, string]; timeline?: readonly SideScreenCue[] }) {
  const { director } = useRuntime()
  const sides = director.hall.sides
  const own = useTheatre((s) => s.ownTrailer)
  const sideVideos = useSideVideos(own ? undefined : sideTrailerUrls)
  const { roomX: X } = director.cfg

  const walls = useMemo(() => {
    if (!sides) return []
    const SH = sideHeight(sides.length, sides.height)
    return ([-1, 1] as const).map((dir): Wall => {
      const canvas = document.createElement('canvas')
      canvas.width = 1024
      canvas.height = SH
      const g = canvas.getContext('2d')
      if (!g) throw new Error('No 2D canvas')
      g.fillStyle = '#000'
      g.fillRect(0, 0, canvas.width, canvas.height)
      const tex = new THREE.CanvasTexture(canvas)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 8
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, fog: false, depthWrite: false, toneMapped: false })
      const light = new THREE.RectAreaLight(0xffffff, 0, sides.length, sides.height)
      light.position.set(dir * (X - 0.1), sides.y0 + sides.height / 2, sides.z0 + sides.length / 2)
      light.lookAt(0, sides.y0 + sides.height / 2, sides.z0 + sides.length / 2)
      return { dir, canvas, g, tex, mat, light, want: 0, lv: 0 }
    })
  }, [sides, X])
  const surface = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3b3b46', roughness: 0.9 }), [])
  useEffect(
    () => () => {
      for (const w of walls) {
        w.tex.dispose()
        w.mat.dispose()
        w.light.dispose()
      }
      surface.dispose()
    },
    [walls, surface],
  )

  const frame = useRef(0)
  useFrame((_, rawDt) => {
    if (!sides) return
    const dt = Math.min(rawDt, 0.05)
    frame.current++
    // The canvases are drawn every other frame.
    const draw = frame.current % 2 === 0
    const front = director.frontVideo
    const t = director.trailerTime
    const sideReady = sideVideos.length === 2 && sideVideos.every((v) => v.readyState > 1)
    if (front && sideVideos.length === 2) {
      // Keep the side videos in step with the front one.
      for (const v of sideVideos) {
        if (front.paused !== v.paused) void (front.paused ? v.pause() : v.play().catch(() => undefined))
        if (Math.abs(v.currentTime - front.currentTime) > 0.25) v.currentTime = front.currentTime
      }
    }
    walls.forEach((w, i) => {
      if (draw) {
        let want = 0
        if (!front) want = director.trailer ? director.trailer.drawSide(w.g, t, w.dir, w.canvas.height) : 0
        else if (sideReady) {
          want = timeline ? cueLevel(timeline, t) : 1
          if (want > 0) w.g.drawImage(sideVideos[i], 0, 0, w.canvas.width, w.canvas.height)
        } else if (timeline) {
          want = cueLevel(timeline, t)
          if (want > 0) {
            // The front picture's outer edge, carried on round the wall and blurred as it goes.
            const a = director.pictureArea
            const vw = front.videoWidth
            const vh = front.videoHeight
            const strip = a.w * 0.14
            const sx = (w.dir < 0 ? a.x : a.x + a.w - strip) * vw
            w.g.filter = 'blur(6px)'
            w.g.save()
            // Mirrored, so the picture's outer edge meets the wall at the screen's corner: the
            // left wall's canvas ends at the corner, the right wall's starts there.
            w.g.translate(w.canvas.width, 0)
            w.g.scale(-1, 1)
            w.g.drawImage(front, sx, a.y * vh, strip * vw, a.h * vh, 0, 0, w.canvas.width, w.canvas.height)
            w.g.restore()
            w.g.filter = 'none'
            // Darker further from the screen, as the picture spreads out.
            const fade = w.g.createLinearGradient(0, 0, w.canvas.width, 0)
            fade.addColorStop(w.dir < 0 ? 1 : 0, 'rgba(0,0,0,0)')
            fade.addColorStop(w.dir < 0 ? 0 : 1, 'rgba(0,0,0,.6)')
            w.g.fillStyle = fade
            w.g.fillRect(0, 0, w.canvas.width, w.canvas.height)
          }
        }
        w.want = want
        if (want > 0 || w.lv > 0.01) w.tex.needsUpdate = true
      }
      w.lv += (w.want - w.lv) * Math.min(1, dt * 2.5)
      w.mat.opacity = w.lv
      w.light.color.copy(director.screenColour)
      w.light.intensity = w.lv * (0.4 + director.screenLum * 2.2) * GLOW
    })
    director.sideLevel = walls.length ? walls[0].lv : 0
  })

  if (!sides) return null
  const y = sides.y0 + sides.height / 2
  const z = sides.z0 + sides.length / 2
  return (
    <>
      {walls.map((w) => (
        <group key={w.dir}>
          <mesh material={surface} position={[w.dir * (X - 0.03), y, z]}>
            <boxGeometry args={[0.02, sides.height + 0.1, sides.length + 0.1]} />
          </mesh>
          <mesh material={w.mat} position={[w.dir * (X - 0.045), y, z]} rotation-y={w.dir < 0 ? Math.PI / 2 : -Math.PI / 2}>
            <planeGeometry args={[sides.length, sides.height]} />
          </mesh>
          <primitive object={w.light} />
        </group>
      ))}
    </>
  )
}
