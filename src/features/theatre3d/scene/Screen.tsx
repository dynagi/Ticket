// The screen: the film's trailer video when there is one (MP4, or HLS where the browser plays
// it natively), a trailer file you picked, or else the trailer drawn in code. Its average colour
// is sampled a few times a second and thrown back onto the room as a soft rectangular light, so
// with the house lights down the hall is lit by the picture, as in a real cinema.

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
  const { screen: SCR } = director.layout
  const [failed, setFailed] = useState<string | null>(null)
  const url = own ?? (trailerUrl && trailerUrl !== failed ? trailerUrl : null)
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)

  const { title, format, certificate } = info
  const trailer = useMemo(() => new ProceduralTrailer({ title, format, certificate }), [title, format, certificate])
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

  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: drawnTex, fog: false, toneMapped: false }), [drawnTex])
  useEffect(() => () => mat.dispose(), [mat])
  const geo = useMemo(() => new THREE.PlaneGeometry(SCR.width, SCR.height), [SCR.width, SCR.height])
  useEffect(() => () => geo.dispose(), [geo])

  const light = useMemo(() => {
    const l = new THREE.RectAreaLight(0xffffff, GLOW * 0.3, SCR.width, SCR.height)
    l.position.set(0, SCR.centreY, SCR.z + 0.06)
    l.lookAt(0, SCR.centreY, 0)
    return l
  }, [SCR])
  useEffect(() => () => light.dispose(), [light])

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
  const st = useRef({ frame: 0, lastT: 0, playing: false })

  useFrame(({ clock }) => {
    const s = st.current
    s.frame++
    const ready = video && video.readyState > 1
    let flash = 0
    if (ready) {
      if (mat.map !== videoTex) {
        mat.map = videoTex
        mat.needsUpdate = true
      }
      if (!attached.current && director.audio.running && director.audio.attachVideo(video)) {
        attached.current = video
        video.muted = false
        void video.play().catch(() => undefined)
      }
    } else {
      if (mat.map !== drawnTex) {
        mat.map = drawnTex
        mat.needsUpdate = true
      }
      const tt = clock.elapsedTime % TRAILER_LENGTH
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
    light.color.copy(director.screenColour)
    light.intensity = GLOW * (0.25 + director.screenLum * 2.2)
  })

  return (
    <>
      <mesh geometry={geo} material={mat} position={[0, SCR.centreY, SCR.z]} />
      <primitive object={light} />
    </>
  )
}
