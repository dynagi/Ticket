// The screen, flat or curved (IMAX): the film's trailer video when there is one (MP4, or HLS
// where the browser plays it natively), a trailer file you picked, or else the trailer drawn in
// code. Its average colour is sampled a few times a second and thrown back onto the room as a
// soft rectangular light, so with the house lights down the hall is lit by the picture. In 3D
// without glasses a faint second image sits beside the first, as the two eye images do.
//
// Each format puts the picture on its screen in its own way (lib/screenFit.ts): the black bars
// baked into a video are found and dropped, the picture is fitted to the screen's shape (IMAX's
// tall screen fills by cropping more; scope screens show bars rather than cut too much), and it
// is graded for the screen: silver 3D, laser IMAX, punchy 4DX, deep-black Atmos, matte 2D.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { findPicture, fitPicture, FULL, growPicture, SCREEN_LOOKS, settlePicture, type Rect } from '../lib/screenFit'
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
  const trailer = useMemo(() => new ProceduralTrailer({ title, format, certificate, height, scale: quality === 'high' ? 1.5 : 1 }), [title, format, certificate, height, quality])
  useEffect(() => {
    director.trailer = trailer
    return () => {
      director.trailer = null
      director.frontVideo = null
    }
  }, [director, trailer])
  const drawnTex = useMemo(() => {
    const t = new THREE.CanvasTexture(trailer.canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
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
    // ?t=137 starts the trailer 137 s in (handy for demos of a given scene).
    const start = Number(new URLSearchParams(location.search).get('t'))
    v.src = start > 0 && !url.startsWith('blob:') ? `${url}#t=${start}` : url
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
  // Where the picture is in the video: grows as brighter frames show more of it.
  const picture = useRef<{ rect: Rect | null; checks: number; blocked: boolean }>({ rect: null, checks: 0, blocked: false })
  useEffect(() => {
    picture.current = { rect: null, checks: 0, blocked: false }
  }, [video])
  const finder = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 36
    return c.getContext('2d', { willReadFrequently: true })
  }, [])
  useEffect(() => () => videoTex?.dispose(), [videoTex])

  const curve = cfg.curve
  const look = SCREEN_LOOKS[cfg.key]
  const screenAspect = SCR.width / SCR.height
  // The fit and the grade, shared by the screen and the 3D ghost image.
  const grade = useMemo(
    () => ({
      uScale: { value: new THREE.Vector2(1, 1) },
      uOffset: { value: new THREE.Vector2(0, 0) },
      uGain: { value: look.gain },
      uContrast: { value: look.contrast },
      uSat: { value: look.saturation },
      uWarm: { value: look.warmth },
      uBlack: { value: look.black },
      uHot: { value: look.hotspot },
    }),
    [look],
  )
  const graded = useMemo(
    () => (m: THREE.MeshBasicMaterial) => {
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, grade)
        sh.fragmentShader = sh.fragmentShader
          .replace(
            'void main() {',
            'uniform vec2 uScale;uniform vec2 uOffset;uniform float uGain;uniform float uContrast;uniform float uSat;uniform float uWarm;uniform float uBlack;uniform float uHot;\nvoid main() {',
          )
          .replace(
            '#include <map_fragment>',
            // Crop or bar the picture.
            'vec2 fuv = vMapUv * uScale + uOffset; vec4 sampledDiffuseColor = texture2D( map, clamp(fuv, 0.0, 1.0) ); float inside = step(0.0, fuv.x) * step(fuv.x, 1.0) * step(0.0, fuv.y) * step(fuv.y, 1.0); diffuseColor *= sampledDiffuseColor;',
          )
          .replace(
            '#include <opaque_fragment>',
            // Grade in linear light: saturation, contrast round mid grey, gain, warmth, lifted blacks, silver hotspot.
            'vec3 gc = outgoingLight; float gl = dot(gc, vec3(0.2126, 0.7152, 0.0722)); gc = mix(vec3(gl), gc, uSat); gc = max((gc - 0.18) * uContrast + 0.18, 0.0) * uGain; gc *= vec3(1.0 + 0.12 * uWarm, 1.0, 1.0 - 0.12 * uWarm); gc = gc * (1.0 - uBlack) + vec3(uBlack); vec2 hc = (vMapUv - 0.5) * vec2(1.4, 1.0); gc *= 1.0 + uHot * (0.3 - dot(hc, hc) * 1.6); outgoingLight = gc * inside;\n#include <opaque_fragment>',
          )
      }
      m.customProgramCacheKey = () => 'aura-screen'
      return m
    },
    [grade],
  )
  const mat = useMemo(() => graded(new THREE.MeshBasicMaterial({ map: drawnTex, fog: false, toneMapped: false, side: curve ? THREE.DoubleSide : THREE.FrontSide })), [drawnTex, curve, graded])
  const ghostMat = useMemo(() => graded(new THREE.MeshBasicMaterial({ map: drawnTex, transparent: true, opacity: 0.45, fog: false, depthWrite: false, toneMapped: false })), [drawnTex, graded])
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

    // Find the video's picture now and then (often at first), then fit it to this screen.
    const pic = picture.current
    if (ready && finder && !pic.blocked && (pic.checks < 12 ? s.frame % 15 === 0 : s.frame % 240 === 0)) {
      try {
        finder.drawImage(video, 0, 0, 64, 36)
        const found = findPicture(finder.getImageData(0, 0, 64, 36).data, 64, 36)
        pic.rect = growPicture(pic.rect, found)
        if (found) pic.checks++
      } catch {
        // A video from another site that can't be read: fit its whole frame.
        pic.blocked = true
      }
    }
    const area = ready ? settlePicture(pic.rect ?? FULL) : FULL
    const frameAspect = ready ? video.videoWidth / Math.max(1, video.videoHeight) : trailer.canvas.width / trailer.canvas.height
    const fit = fitPicture(area, frameAspect || 16 / 9, screenAspect, look.maxCrop)
    grade.uScale.value.set(fit.scale[0], fit.scale[1])
    grade.uOffset.value.set(fit.offset[0], fit.offset[1])

    if (sampler && s.frame % 4 === 0) {
      try {
        // The glow comes from the picture only, not the bars.
        if (ready) sampler.drawImage(video, area.x * video.videoWidth, area.y * video.videoHeight, area.w * video.videoWidth, area.h * video.videoHeight, 0, 0, 8, 4)
        else sampler.drawImage(trailer.canvas, 0, 0, 8, 4)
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
    // With a video, the room's effects follow the video's own clock.
    if (ready) director.trailerTime = video.currentTime
    director.frontVideo = ready ? video : null
    director.pictureArea = area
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
