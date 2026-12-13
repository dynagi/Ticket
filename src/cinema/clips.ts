// Posters that come alive. A film's preview plays inside its poster, cropped to fit, while the
// poster keeps floating. Decoding video is heavy, so only the few that matter most right now play
// (usually the one pointed at, then the nearest); the rest wait on their still picture.

import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'

const MAX_PLAYING = 3

interface Clip {
  video: HTMLVideoElement
  uniforms: { uAlive: { value: number } }
  /** Lower matters more; Infinity means it needn't play. */
  rank: number
  wanted: boolean
  /** A picture has arrived, so there is something to show. */
  ready: boolean
}
const clips = new Set<Clip>()
let last = 0
let before = 0
/** The browser wants a click or a key before it plays anything. Until then, posters stay still. */
let refused = false
const allow = () => {
  refused = false
  window.removeEventListener('pointerdown', allow)
  window.removeEventListener('keydown', allow)
}

/** Has the visitor asked their browser to use less data? Then previews never load. */
export const savesData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)

/** Call every frame from any scene with posters; re-picks which clips play a few times a second. */
export function runClips(now: number, most = MAX_PLAYING) {
  const dt = Math.min(0.1, Math.max(0, now - before))
  before = now
  // Fade between the still picture and the moving one.
  for (const c of clips) {
    const u = c.uniforms.uAlive
    const goal = c.wanted && c.ready ? 1 : 0
    u.value += THREE.MathUtils.clamp(goal - u.value, -dt * 2.2, dt * 1.5)
  }
  if (Math.abs(now - last) < 0.2) return
  last = now
  const order = [...clips].sort((a, b) => a.rank - b.rank)
  order.forEach((c, i) => {
    const play = i < most && c.rank < Infinity && !document.hidden && !refused
    if (play === c.wanted) return
    c.wanted = play
    if (!play) return c.video.pause()
    c.video.play().catch((e: DOMException) => {
      c.wanted = false
      if (e.name !== 'NotAllowedError' || refused) return
      refused = true
      window.addEventListener('pointerdown', allow)
      window.addEventListener('keydown', allow)
    })
  })
}
// Nothing draws in a hidden tab, so nothing would call runClips to stop them.
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden)
      for (const c of clips) {
        c.video.pause()
        c.wanted = false
      }
  })

/** GLSL: the poster's picture at a point, still or moving. */
export const PICTURE = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uVideo;
  uniform float uAlive;
  uniform vec4 uCrop;
  vec3 picture(vec2 still, vec2 at) {
    vec3 c = texture2D(uMap, still).rgb;
    if (uAlive <= 0.0) return c;
    // Life spreads from the middle of the poster to its edges.
    float a = smoothstep(0.0, 0.35, uAlive * 1.35 - length((at - 0.5) * vec2(1.0, 1.4)) * 1.15);
    return mix(c, texture2D(uVideo, at * uCrop.xy + uCrop.zw).rgb, a);
  }`

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying float vHigh;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vHigh = w.y;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`

const fragmentShader = /* glsl */ `
  ${PICTURE}
  uniform float uTime;
  uniform float uGlow;
  uniform float uShine;
  uniform float uBright;
  uniform float uFade;
  uniform vec2 uSize;
  uniform vec3 uRim;
  varying vec2 vUv;
  varying float vHigh;
  void main() {
    // Nothing shows below the floor; a poster rising through it has a bright waterline.
    if (vHigh < 0.0) discard;
    // Rounded corners, measured in metres.
    vec2 q = abs(vUv - 0.5) * uSize - uSize * 0.5 + 0.09;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.09;
    float edge = fwidth(d) + 0.001;
    float inside = 1.0 - smoothstep(-edge, edge, d);
    // Still posters breathe slightly and catch a moving band of light, so they feel alive too.
    float resting = uShine * (1.0 - uAlive);
    vec2 uv = mix(vUv, (vUv - 0.5) * (0.965 + 0.02 * sin(uTime * 0.7)) + 0.5, resting);
    vec3 c = picture(uv, vUv);
    float band = smoothstep(0.16, 0.0, abs(vUv.x + vUv.y * 0.5 - mod(uTime * 0.32, 2.6) + 0.5));
    c += band * 0.22 * resting;
    float rim = smoothstep(0.1, 0.0, -d);
    c = mix(c, uRim, rim * uGlow * 0.85);
    c = pow(c, vec3(2.2)) * (uBright + uGlow * 0.25);
    c += pow(uRim, vec3(2.2)) * smoothstep(0.14, 0.0, vHigh) * 3.0;
    gl_FragColor = vec4(c, inside * uFade);
    #include <colorspace_fragment>
  }`

export interface PosterSource {
  posterUrl: string
  clipUrl: string | null
  clipFocus?: [number, number]
}

/** Material for one poster: the still picture at once, then its clip when that has started. */
export function usePoster({ posterUrl, clipUrl, clipFocus }: PosterSource, size: [number, number], withVideo: boolean) {
  const still = useLoader(THREE.TextureLoader, posterUrl, (l) => l.setCrossOrigin('anonymous'))
  const [w, h] = size
  const poster = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      uniforms: {
        uMap: { value: still as THREE.Texture },
        uVideo: { value: null as THREE.Texture | null },
        uAlive: { value: 0 },
        uCrop: { value: new THREE.Vector4(1, 1, 0, 0) },
        uTime: { value: 0 },
        uGlow: { value: 0 },
        uShine: { value: 1 },
        uBright: { value: 1 },
        uFade: { value: 1 },
        uSize: { value: new THREE.Vector2(w, h) },
        uRim: { value: new THREE.Vector3(1, 0.86, 0.45) },
      },
    })
    return { material, clip: null as Clip | null }
  }, [still, w, h])

  useEffect(() => () => poster.material.dispose(), [poster])

  const fx = clipFocus?.[0] ?? 0.5
  const fy = clipFocus?.[1] ?? 0.5
  useEffect(() => {
    if (!clipUrl || !withVideo || savesData()) return
    const video = document.createElement('video')
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.crossOrigin = 'anonymous'
    // Nothing is fetched until it is this poster's turn to play.
    video.preload = 'none'
    video.src = clipUrl
    const u = poster.material.uniforms
    const clip: Clip = { video, uniforms: u as unknown as Clip['uniforms'], rank: Infinity, wanted: false, ready: false }
    let texture: THREE.VideoTexture | null = null
    const start = () => {
      if (texture) return
      texture = new THREE.VideoTexture(video)
      u.uVideo.value = texture
      // Fill the poster whatever the video's shape, keeping the point of interest in view.
      const ratio = video.videoWidth / Math.max(1, video.videoHeight) / (w / h)
      const x = Math.min(1, 1 / ratio)
      const y = Math.min(1, ratio)
      u.uCrop.value.set(x, y, (1 - x) * fx, (1 - y) * (1 - fy))
      clip.ready = true
    }
    // Missing, broken or in a format this browser can't play: the poster simply stays as it is.
    const fail = () => {
      clips.delete(clip)
      clip.ready = clip.wanted = false
      u.uAlive.value = 0
    }
    video.addEventListener('timeupdate', start)
    video.addEventListener('error', fail)
    clips.add(clip)
    poster.clip = clip
    return () => {
      clips.delete(clip)
      poster.clip = null
      video.removeEventListener('timeupdate', start)
      video.removeEventListener('error', fail)
      video.pause()
      video.removeAttribute('src')
      video.load()
      texture?.dispose()
      u.uVideo.value = null
      u.uAlive.value = 0
    }
  }, [poster, clipUrl, withVideo, fx, fy, w, h])

  return poster
}
