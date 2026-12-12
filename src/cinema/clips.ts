// Moving posters. Decoding video is heavy, so only a few clips ever play at once:
// the ones that matter most right now (usually the nearest).

import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'

const MAX_PLAYING = 3

interface Clip {
  video: HTMLVideoElement
  /** Lower matters more; Infinity means it needn't play. */
  rank: number
  wanted: boolean
}
const clips = new Set<Clip>()
let last = 0

/** Call every frame from any scene with posters; re-picks which clips play a few times a second. */
export function runClips(now: number) {
  if (Math.abs(now - last) < 0.3) return
  last = now
  const order = [...clips].sort((a, b) => a.rank - b.rank)
  order.forEach((c, i) => {
    const play = i < MAX_PLAYING && c.rank < Infinity
    if (play === c.wanted) return
    c.wanted = play
    if (play) void c.video.play().catch(() => (c.wanted = false))
    else c.video.pause()
  })
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uGlow;
  uniform float uShine;
  uniform float uBright;
  uniform float uFade;
  uniform vec2 uSize;
  varying vec2 vUv;
  void main() {
    // Rounded corners, measured in metres.
    vec2 q = abs(vUv - 0.5) * uSize - uSize * 0.5 + 0.09;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.09;
    float edge = fwidth(d) + 0.001;
    float inside = 1.0 - smoothstep(-edge, edge, d);
    // Still posters breathe slightly and catch a moving band of light, so they feel alive too.
    vec2 uv = mix(vUv, (vUv - 0.5) * (0.965 + 0.02 * sin(uTime * 0.7)) + 0.5, uShine);
    vec3 c = texture2D(uMap, uv).rgb;
    float band = smoothstep(0.16, 0.0, abs(vUv.x + vUv.y * 0.5 - mod(uTime * 0.32, 2.6) + 0.5));
    c += band * 0.22 * uShine;
    float rim = smoothstep(0.1, 0.0, -d);
    c = mix(c, vec3(1.0, 0.86, 0.45), rim * uGlow * 0.85);
    c = pow(c, vec3(2.2)) * (uBright + uGlow * 0.25);
    gl_FragColor = vec4(c, inside * uFade);
    #include <colorspace_fragment>
  }`

export interface PosterSource {
  posterUrl: string
  clipUrl: string | null
}

/** Material for one poster: the still picture at once, then its clip when that has started. */
export function usePoster({ posterUrl, clipUrl }: PosterSource, size: [number, number], withVideo: boolean) {
  const still = useLoader(THREE.TextureLoader, posterUrl, (l) => l.setCrossOrigin('anonymous'))
  const [w, h] = size
  const poster = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      uniforms: {
        uMap: { value: still as THREE.Texture },
        uTime: { value: 0 },
        uGlow: { value: 0 },
        uShine: { value: clipUrl ? 0 : 1 },
        uBright: { value: 1 },
        uFade: { value: 1 },
        uSize: { value: new THREE.Vector2(w, h) },
      },
    })
    return { material, clip: null as Clip | null }
  }, [still, clipUrl, w, h])

  useEffect(() => () => poster.material.dispose(), [poster])

  useEffect(() => {
    if (!clipUrl || !withVideo) return
    const video = document.createElement('video')
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.preload = 'metadata'
    video.src = clipUrl
    const clip: Clip = { video, rank: Infinity, wanted: false }
    let texture: THREE.VideoTexture | null = null
    const start = () => {
      if (texture) return
      texture = new THREE.VideoTexture(video)
      poster.material.uniforms.uMap.value = texture
    }
    video.addEventListener('timeupdate', start)
    clips.add(clip)
    poster.clip = clip
    return () => {
      clips.delete(clip)
      poster.clip = null
      video.removeEventListener('timeupdate', start)
      video.pause()
      video.removeAttribute('src')
      video.load()
      texture?.dispose()
      poster.material.uniforms.uMap.value = still
    }
  }, [poster, clipUrl, withVideo, still])

  return poster
}
