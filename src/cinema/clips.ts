// Posters that come alive. A film's preview plays inside its poster, cropped to fit, while the
// poster keeps floating. A film without a video gets a teaser instead: a slow camera over its own
// still pictures, with moving light and dust, drawn by the shader. Decoding video is heavy, so only
// the few that matter most right now play (usually the one pointed at, then the nearest); the rest
// wait on their still picture.

import { useEffect, useMemo, useState } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { cropTo, playParts, type Frame, type Part } from './preview'

const MAX_PLAYING = 3

export interface Clip {
  /** A real video. Teasers cost next to nothing, so they are counted apart. */
  heavy: boolean
  play: () => Promise<void> | void
  pause: () => void
  uniforms: { uAlive: { value: number }; uReel: { value: number } }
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
    // A teaser's own clock: it runs while the teaser shows, and starts over the next time.
    if (!c.heavy) c.uniforms.uReel.value = u.value > 0 ? c.uniforms.uReel.value + dt : 0
  }
  if (Math.abs(now - last) < 0.2) return
  last = now
  const order = [...clips].sort((a, b) => a.rank - b.rank)
  let videos = 0
  let teasers = 0
  order.forEach((c) => {
    const free = c.heavy ? videos < most && !refused : teasers < most
    const play = free && c.rank < Infinity && !document.hidden
    if (play && c.heavy) videos++
    else if (play) teasers++
    if (play === c.wanted) return
    c.wanted = play
    if (!play) return c.pause()
    c.play()?.catch((e: DOMException) => {
      c.wanted = false
      if (e.name !== 'NotAllowedError' || refused) return
      refused = true
      window.addEventListener('pointerdown', allow)
      window.addEventListener('keydown', allow)
    })
  })
}
/** Stops them all. For when the scene stops drawing, as nothing would call runClips then; its next call starts them again. */
export function restClips() {
  for (const c of clips) {
    c.pause()
    c.wanted = false
  }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => void (document.hidden && restClips()))

/** GLSL: the poster's picture at a point, still or moving. */
export const PICTURE = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uVideo;
  uniform float uAlive;
  uniform vec4 uCrop;
  uniform float uReel;
  uniform sampler2D uHeld;
  uniform float uHold;

  // One layer of dust: a bright speck in some cells of a grid that drifts upwards.
  float dust(vec2 at, float cells, float speed) {
    vec2 g = at * vec2(1.0, 1.5) * cells + vec2(sin(uReel * 0.35 + cells) * 0.5, -uReel * speed);
    vec2 id = floor(g);
    vec3 h = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
    float d = length(fract(g) - 0.5 - (h.xy - 0.5) * 0.6);
    return smoothstep(0.05 + 0.07 * h.z, 0.0, d) * step(0.5, h.z) * (0.55 + 0.45 * sin(uReel * (0.8 + h.x) + h.y * 6.28));
  }
  // The wide picture through the upright poster: side is 0 at its left end, 1 at its right.
  // Closing in keeps the upper part, where the faces usually are.
  vec3 wide(vec2 at, float zoom, float side) {
    const vec2 eye = vec2(0.5, 0.7);
    vec2 p = (at - eye) / zoom + eye;
    return texture2D(uVideo, p * uCrop.xy + (1.0 - uCrop.xy) * vec2(side, 0.5)).rgb;
  }
  // A teaser made of stills. Three shots of 4.5 s: across the scene, closer in, then the poster itself.
  vec3 teaser(vec2 at) {
    float t = mod(uReel, 13.5);
    vec2 face = vec2(0.5, 0.68);
    vec3 c = vec3(0.0);
    // How much of each shot shows; neighbours dissolve into each other.
    float a = smoothstep(4.9, 4.1, t) + smoothstep(12.7, 13.5, t);
    float p = smoothstep(8.6, 9.4, t) * smoothstep(13.5, 12.7, t);
    float b = max(0.0, 1.0 - a - p);
    float ta = t > 12.0 ? t - 13.5 : t;
    if (a > 0.0) c += a * wide(at, 1.04 + 0.022 * ta, 0.16 + 0.085 * ta);
    if (b > 0.0) c += b * wide(at, 1.5 + 0.05 * (t - 4.0), 0.86 - 0.07 * (t - 4.0));
    if (p > 0.0) c += p * texture2D(uMap, (at - face) / mix(1.5, 1.0, smoothstep(8.6, 12.4, t)) + face).rgb;
    // Light wandering over the scene, a soft dark edge, and dust caught in the light.
    vec2 l = at - vec2(0.5 + 0.55 * sin(uReel * 0.47), 0.72 + 0.2 * cos(uReel * 0.31));
    float lit = exp(-dot(l, l) * 5.0);
    c *= 0.86 + 0.3 * lit;
    c += vec3(1.0, 0.8, 0.5) * lit * 0.1;
    c *= 1.0 - 0.45 * smoothstep(0.35, 0.85, length((at - 0.5) * vec2(1.0, 1.1)));
    return c + vec3(1.0, 0.88, 0.62) * (dust(at, 5.0, 0.16) * 0.55 + dust(at + 3.7, 9.0, 0.22) * 0.4) * (0.35 + 0.65 * lit);
  }
  vec3 picture(vec2 still, vec2 at) {
    vec3 c = texture2D(uMap, still).rgb;
    if (uAlive <= 0.0) return c;
    // Life spreads from the middle of the poster to its edges.
    float a = smoothstep(0.0, 0.35, uAlive * 1.35 - length((at - 0.5) * vec2(1.0, 1.4)) * 1.15);
    if (uReel > 0.0) return mix(c, teaser(at), a);
    vec3 now = texture2D(uVideo, at * uCrop.xy + uCrop.zw).rgb;
    if (uHold > 0.0) now = mix(now, texture2D(uHeld, at).rgb, uHold);
    return mix(c, now, a);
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
  clipParts?: Part[]
  clipFrame?: Frame
  /** The film's wide picture, which its teaser is made from when there is no clip. */
  backdropUrl?: string
}

export interface VideoUniforms {
  uVideo: { value: THREE.Texture | null }
  uAlive: { value: number }
  uReel: { value: number }
  uHeld: { value: THREE.Texture | null }
  uHold: { value: number }
  uCrop: { value: THREE.Vector4 }
}

/** Plays a muted video into a shader that draws with PICTURE. It waits for its turn (see runClips) before fetching anything. */
export function attachVideo(url: string, ratio: number, u: VideoUniforms, { parts, frame, focus, sharp = 480, onFail }: { parts?: Part[]; frame?: Frame; focus?: [number, number]; /** Width of the held picture, in pixels. */ sharp?: number; onFail: () => void }) {
  const video = document.createElement('video')
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.crossOrigin = 'anonymous'
  // Nothing is fetched until it is this one's turn to play.
  video.preload = 'none'
  video.src = url
  const clip: Clip = { heavy: true, play: () => video.play(), pause: () => video.pause(), uniforms: u, rank: Infinity, wanted: false, ready: false }
  let texture: THREE.VideoTexture | null = null
  let held: THREE.CanvasTexture | null = null
  const show = (on: boolean) => {
    clip.ready = on
    if (!on || texture) return
    texture = new THREE.VideoTexture(video)
    u.uVideo.value = texture
    const c = cropTo(video.videoWidth, video.videoHeight, ratio, frame, focus)
    u.uCrop.value.set(c.w, c.h, c.x, 1 - c.y - c.h)
  }
  const freeze = () => {
    if (!held) {
      const canvas = document.createElement('canvas')
      canvas.width = sharp
      canvas.height = Math.round(sharp / ratio)
      u.uHeld.value = held = new THREE.CanvasTexture(canvas)
      held.generateMipmaps = false
      held.minFilter = THREE.LinearFilter
    }
    const canvas = held.image as HTMLCanvasElement
    const c = cropTo(video.videoWidth, video.videoHeight, ratio, frame, focus)
    canvas.getContext('2d')?.drawImage(video, c.x * video.videoWidth, c.y * video.videoHeight, c.w * video.videoWidth, c.h * video.videoHeight, 0, 0, canvas.width, canvas.height)
    held.needsUpdate = true
  }
  const letGo = playParts(video, parts, { show, freeze, hold: (amount) => void (u.uHold.value = amount), may: () => clip.wanted && !document.hidden })
  video.addEventListener('error', onFail)
  clips.add(clip)
  const stop = () => {
    clips.delete(clip)
    letGo()
    video.removeEventListener('error', onFail)
    video.pause()
    video.removeAttribute('src')
    video.load()
    texture?.dispose()
    held?.dispose()
    u.uVideo.value = u.uHeld.value = null
    u.uAlive.value = u.uHold.value = 0
  }
  return { clip, stop }
}

/** Material for one poster: the still picture at once, then its clip or its teaser when that is ready. */
export function usePoster({ posterUrl, clipUrl, clipFocus, clipParts, clipFrame, backdropUrl }: PosterSource, size: [number, number], withVideo: boolean) {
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
        uReel: { value: 0 },
        uHeld: { value: null as THREE.Texture | null },
        uHold: { value: 0 },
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

  // A clip that is missing, broken or in a format this browser can't play gives way to the teaser.
  const [broken, setBroken] = useState<string | null>(null)
  const playable = clipUrl && clipUrl !== broken ? clipUrl : null

  useEffect(() => {
    if (!playable || !withVideo || savesData()) return
    const { clip, stop } = attachVideo(playable, w / h, poster.material.uniforms as unknown as VideoUniforms, { parts: clipParts, frame: clipFrame, focus: clipFocus, onFail: () => setBroken(playable) })
    poster.clip = clip
    return () => {
      poster.clip = null
      stop()
    }
  }, [poster, playable, withVideo, clipFocus, clipParts, clipFrame, w, h])

  useEffect(() => {
    if (playable || !backdropUrl || !withVideo || savesData()) return
    const u = poster.material.uniforms
    let texture: THREE.Texture | null = null
    let gone = false
    const clip: Clip = {
      heavy: false,
      // The wide picture is fetched the first time this poster's turn comes.
      play: () => {
        if (texture) return
        texture = new THREE.TextureLoader().setCrossOrigin('anonymous').load(backdropUrl, ({ image }) => {
          if (gone) return
          const c = cropTo(image.width, image.height, w / h)
          u.uCrop.value.set(c.w, c.h, 0, 0)
          u.uVideo.value = texture
          clip.ready = true
        })
      },
      pause: () => undefined,
      uniforms: u as unknown as Clip['uniforms'],
      rank: Infinity,
      wanted: false,
      ready: false,
    }
    clips.add(clip)
    poster.clip = clip
    return () => {
      gone = true
      clips.delete(clip)
      poster.clip = null
      texture?.dispose()
      u.uVideo.value = null
      u.uAlive.value = u.uReel.value = 0
    }
  }, [poster, playable, backdropUrl, withVideo, w, h])

  return poster
}
