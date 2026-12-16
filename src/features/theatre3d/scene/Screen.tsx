// The screen, flat or curved (IMAX): the film's trailer video when there is one (MP4, or HLS
// where the browser plays it natively), a trailer file you picked, or else the trailer drawn in
// code. Its average colour is sampled a few times a second and thrown back onto the room as a
// soft rectangular light, so with the house lights down the hall is lit by the picture. In 3D
// without glasses a faint second image sits beside the first, as the two eye images do.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { useTheatre, useTheatreStore } from '../store/theatreStore'
import { ProceduralTrailer, TRAILER_LENGTH, type TrailerInfo } from '../trailer/ProceduralTrailer'

/** Screen glow on the room, for three.js's physically based rect-area light. */
const GLOW = 14

const isHls = (url: string) => /\.m3u8($|\?)/i.test(url)

export interface ScreenProps {
  trailerUrl: string | null
  info: TrailerInfo
}

export default function Screen({ trailerUrl, info }: ScreenProps) {
  const { director, quality } = useRuntime()
  const store = useTheatreStore()
  const own = useTheatre((s) => s.ownTrailer)
  const cfg = director.cfg
  const SCR = cfg.screen
  const [failed, setFailed] = useState<string | null>(null)
  const url = own ?? (trailerUrl && trailerUrl !== failed ? trailerUrl : null)
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)

  const { title, format, certificate } = info
  const height = cfg.trailerHeight
  const trailer = useMemo(() => new ProceduralTrailer({ title, format, certificate, height }), [title, format, certificate, height])
  const drawnTex = useMemo(() => {
    const t = new THREE.CanvasTexture(trailer.canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [trailer])
  useEffect(() => () => drawnTex.dispose(), [drawnTex])

  // The video, when there is one to play. It starts muted, which browsers allow; its sound is
  // routed through the screen speakers once you have turned the sound on with a click.
  useEffect(() => {
    if (!url) {
      setVideo(null)
      return
    }
    const v = document.createElement('video')
    if (isHls(url) && !v.canPlayType('application/vnd.apple.mpegurl')) {
      // No native HLS here: keep the drawn trailer.
      if (url === own) {
        store.toast('This browser can’t play that stream. Showing the film’s trailer instead.')
        store.set({ ownTrailer: null })
      } else setFailed(url)
      return
    }
    if (!url.startsWith('blob:')) v.crossOrigin = 'anonymous'
    v.loop = true
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    const fail = () => {
      if (url === store.get().ownTrailer) {
        store.toast('That file won’t play here. Try an MP4.')
        store.set({ ownTrailer: null })
      } else setFailed(url)
    }
    v.addEventListener('error', fail)
    v.src = url
    void v.play().catch(() => undefined)
    setVideo(v)
    return () => {
      v.removeEventListener('error', fail)
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }, [url, own, store])

  // The picked file's object URL is freed when another replaces it or the theatre closes.
  useEffect(() => {
    if (!own) return
    return () => URL.revokeObjectURL(own)
  }, [own])

  const videoTex = useMemo(() => {
    if (!video) return null
    const t = new THREE.VideoTexture(video)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [video])
  useEffect(() => () => videoTex?.dispose(), [videoTex])

  const curve = cfg.curve
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: drawnTex, fog: false, toneMapped: false, side: curve ? THREE.DoubleSide : THREE.FrontSide }), [drawnTex, curve])
  const ghostMat = useMemo(() => new THREE.MeshBasicMaterial({ map: drawnTex, transparent: true, opacity: 0.45, fog: false, depthWrite: false, toneMapped: false }), [drawnTex])
  useEffect(
    () => () => {
      mat.dispose()
      ghostMat.dispose()
    },
    [mat, ghostMat],
  )
  // A curved screen is a slice of a cylinder facing the room, its picture flipped to read right.
  const geo = useMemo(() => {
    if (!curve) return new THREE.PlaneGeometry(SCR.width, SCR.height)
    const half = Math.asin(SCR.width / 2 / curve)
    const g = new THREE.CylinderGeometry(curve, curve, SCR.height, 80, 1, true, Math.PI - half, 2 * half)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
    return g
  }, [SCR.width, SCR.height, curve])
  const flat = useMemo(() => new THREE.PlaneGeometry(SCR.width, SCR.height), [SCR.width, SCR.height])
  useEffect(
    () => () => {
      geo.dispose()
      flat.dispose()
    },
    [geo, flat],
  )
  const ghost = useRef<THREE.Mesh>(null)

  const light = useMemo(() => {
    const l = new THREE.RectAreaLight(0xffffff, GLOW * 0.3, SCR.width, SCR.height)
    l.position.set(0, SCR.centreY, SCR.z + (curve ? 1 : 0.06))
    l.lookAt(0, SCR.centreY, 10)
    return l
  }, [SCR, curve])
  useEffect(() => () => light.dispose(), [light])
  const glow = GLOW * (curve ? 1.6 : 1)
  const laser = cfg.laser ? 1.25 : 1

  // Sound of the video through the speakers, once the sound is on.
  const attached = useRef<HTMLVideoElement | null>(null)
  useEffect(
    () => () => {
      if (attached.current) {
        director.audio.detachVideo()
        director.audio.mood(0)
        attached.current = null
      }
    },
    [video, director],
  )

  const sampler = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 8
    c.height = 4
    return c.getContext('2d', { willReadFrequently: true })
  }, [])
  const tick = useRef({ frame: 0, lastT: 0, playing: false })

  useFrame(({ clock }) => {
    const s = tick.current
    s.frame++
    const ready = video && video.readyState > 1
    let flash = 0
    if (ready) {
      if (mat.map !== videoTex) {
        mat.map = videoTex
        ghostMat.map = videoTex
        mat.needsUpdate = true
        ghostMat.needsUpdate = true
      }
      if (!attached.current && director.audio.running && director.audio.attachVideo(video)) {
        attached.current = video
        video.muted = false
        void video.play().catch(() => undefined)
      }
    } else {
      if (mat.map !== drawnTex) {
        mat.map = drawnTex
        ghostMat.map = drawnTex
        mat.needsUpdate = true
        ghostMat.needsUpdate = true
      }
      const tt = clock.elapsedTime % TRAILER_LENGTH
      director.trailerTime = tt
      // No bright flashes with reduced motion or once turned off after the 4DX notice.
      const calm = director.reduced || !store.get().flashesOn
      trailer.flashScale = calm ? 0.12 : 1
      if (quality === 'high' || s.frame % 2 === 0) {
        flash = trailer.draw(tt)
        drawnTex.needsUpdate = true
      }
      const last = s.lastT
      for (const ev of trailer.events) {
        const hit = last <= tt ? ev.at > last && ev.at <= tt : ev.at > last || ev.at <= tt
        if (!hit) continue
        if (ev.sfx) director.audio.sfx(ev.sfx)
        if (ev.mood !== undefined) director.audio.mood(ev.mood)
      }
      s.lastT = tt
    }

    if (sampler && s.frame % 4 === 0) {
      try {
        sampler.drawImage(ready ? video : trailer.canvas, 0, 0, 8, 4)
        const d = sampler.getImageData(0, 0, 8, 4).data
        let r = 0
        let g = 0
        let b = 0
        for (let i = 0; i < d.length; i += 4) {
          r += d[i]
          g += d[i + 1]
          b += d[i + 2]
        }
        const n = (d.length / 4) * 255
        r /= n
        g /= n
        b /= n
        director.screenLum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        const mx = Math.max(r, g, b, 0.001)
        director.screenColour.setRGB(r / mx, g / mx, b / mx, THREE.SRGBColorSpace)
      } catch {
        // A frame that can't be read leaves the last colour.
      }
    }
    if (flash > 0) director.screenLum = Math.max(director.screenLum, flash * 0.8)
    director.flash = flash
    director.videoPlaying = Boolean(ready)
    if (ready) director.trailerTime = clock.elapsedTime % TRAILER_LENGTH
    light.color.copy(director.screenColour)
    light.intensity = glow * (0.25 + director.screenLum * 2.2 * laser)
    // 3D: the glasses dim the picture a little; without them the eye images double up.
    const st = store.get()
    const seated = st.mode === 'seated'
    mat.color.setScalar((cfg.glasses && st.glassesOn && seated ? 0.78 : 1) * (cfg.laser ? 1.08 : 1))
    if (ghost.current) ghost.current.visible = Boolean(cfg.glasses && seated && !st.glassesOn)
  })

  return (
    <>
      <mesh geometry={geo} material={mat} position={[0, SCR.centreY, SCR.z + (curve ?? 0)]} />
      {cfg.glasses && <mesh ref={ghost} geometry={flat} material={ghostMat} position={[0.16, SCR.centreY + 0.02, SCR.z + 0.01]} visible={false} />}
      <primitive object={light} />
    </>
  )
}
