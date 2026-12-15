// Building blocks shared by the cinema worlds. Everything here paints its own light, so the
// scenes stay bright, on-palette and cheap to draw.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { auraStore } from '../../store/useAuraStore'
import { attachVideo, PICTURE, runClips, savesData, usePoster, type Clip, type PosterSource, type VideoUniforms } from '../clips'
import type { ScreenClip } from '../../data/cinema/types'
import { acts, stage } from './stage'

/** Screen colour as plain 0–1 numbers; the shaders convert to linear light at the end. */
export function tone(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return new THREE.Vector3((n >> 16) & 255, (n >> 8) & 255, n & 255).divideScalar(255)
}

const worldVertex = /* glsl */ `
  varying vec3 vP; varying vec2 vUv;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const OUT = /* glsl */ `#include <colorspace_fragment>`

/** Disposes whatever `make` returns when the component goes away. */
export function useOwn<T extends Record<string, { dispose: () => void }>>(make: () => T): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const own = useMemo(make, [])
  useEffect(() => () => Object.values(own).forEach((o) => o.dispose()), [own])
  return own
}

export const flat = (color: string, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })

/** Takes the city's haze and reflections out while a cinema world is showing, and puts them back after. */
export function useCleanScene(background: string) {
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    const before = { fog: scene.fog, background: scene.background, environment: scene.environment }
    scene.fog = null
    scene.environment = null
    scene.background = new THREE.Color(background)
    return () => void Object.assign(scene, before)
  }, [scene, background])
}

/** Sky all round: one colour overhead fading to another at eye level, with slow curtains of light. */
export function Sky({ top, low, glow = '#ffffff', still }: { top: string; low: string; glow?: string; still: boolean }) {
  const { mat } = useOwn(() => ({
    mat: new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTop: { value: tone(top) }, uLow: { value: tone(low) }, uGlow: { value: tone(glow) }, uTime: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uTop, uLow, uGlow; uniform float uTime;
        void main() {
          float h = clamp(vD.y, -0.2, 1.0);
          vec3 c = mix(uLow, uTop, smoothstep(0.0, 0.62, h));
          float a = atan(vD.x, vD.z);
          float veil = sin(a * 5.0 + uTime * 0.12 + sin(h * 7.0) * 0.8) * sin(a * 3.0 - uTime * 0.08);
          c = mix(c, uGlow, smoothstep(0.1, 1.0, veil) * smoothstep(0.02, 0.22, h) * smoothstep(0.75, 0.25, h) * 0.5);
          gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
          ${OUT}
        }`,
    }),
  }))
  const want = useMemo(() => ({ top: tone(top), low: tone(low), glow: tone(glow) }), [top, low, glow])
  useFrame(({ clock }, dt) => {
    const u = mat.uniforms
    const k = Math.min(1, dt * 2.5)
    u.uTop.value.lerp(want.top, k)
    u.uLow.value.lerp(want.low, k)
    u.uGlow.value.lerp(want.glow, k)
    u.uTime.value = still ? 0 : clock.elapsedTime
  })
  return (
    <mesh material={mat} renderOrder={-20}>
      <sphereGeometry args={[120, 32, 20]} />
    </mesh>
  )
}

/** Polished floor that melts into the sky. Reflections (see PosterCard) are drawn on top of it. */
export function Floor({ near = '#e6dcff', far, line = '#6c3bff', radius = 46, rings = false, still }: { near?: string; far: string; line?: string; radius?: number; rings?: boolean; still: boolean }) {
  const { mat } = useOwn(() => ({
    mat: new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: { uNear: { value: tone(near) }, uFar: { value: tone(far) }, uLine: { value: tone(line) }, uTime: { value: 0 }, uR: { value: radius }, uRings: { value: rings ? 1 : 0 } },
      vertexShader: worldVertex,
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform vec3 uNear, uFar, uLine; uniform float uTime, uR, uRings;
        float lineAt(float v) { float w = fwidth(v); return (1.0 - smoothstep(w * 0.5, w * 1.7, abs(fract(v - 0.5) - 0.5))) * smoothstep(0.6, 0.15, w); }
        void main() {
          float d = length(vP.xz);
          float far = smoothstep(uR * 0.12, uR * 0.85, d);
          vec3 c = mix(uNear, uFar, far);
          float grid = mix(max(lineAt(vP.x * 0.5), lineAt(vP.z * 0.5)), lineAt(d * 0.42), uRings);
          float pulse = smoothstep(2.2, 0.0, abs(d - mod(uTime * 4.0, uR)));
          c = mix(c, uLine, grid * (0.2 + pulse * 0.5) * (1.0 - far));
          gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
          ${OUT}
        }`,
    }),
  }))
  const want = useMemo(() => tone(far), [far])
  useFrame(({ clock }, dt) => {
    mat.uniforms.uTime.value = still ? 0 : clock.elapsedTime
    mat.uniforms.uFar.value.lerp(want, Math.min(1, dt * 2.5))
  })
  return (
    <mesh rotation-x={-Math.PI / 2} material={mat} renderOrder={-10}>
      <circleGeometry args={[radius, 64]} />
    </mesh>
  )
}

/** Specks of light drifting upwards. */
export function Motes({ count, spread, color = '#ffffff', size = 1, still }: { count: number; spread: [number, number, number]; color?: string; size?: number; still: boolean }) {
  const { mat } = useOwn(() => ({
    mat: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: tone(color) }, uTall: { value: spread[1] }, uSize: { value: size } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uTall, uSize; varying float vA;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * (0.12 + aSeed * 0.2), uTall);
          p.x += sin(uTime * 0.4 + aSeed * 40.0) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = (0.35 + 0.65 * fract(aSeed * 7.0)) * smoothstep(0.0, 1.0, p.y) * smoothstep(uTall, uTall - 1.5, p.y);
          gl_PointSize = min(22.0, uSize * (14.0 + aSeed * 26.0) * (6.0 / max(1.0, -mv.z)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(pow(uColor, vec3(2.2)), smoothstep(0.5, 0.0, d) * vA);
          ${OUT}
        }`,
    }),
  }))
  const [pos, seed] = useMemo(() => {
    const p = new Float32Array(count * 3)
    const s = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * spread[0]
      p[i * 3 + 1] = Math.random() * spread[1]
      p[i * 3 + 2] = (Math.random() - 0.5) * spread[2]
      s[i] = Math.random()
    }
    return [p, s]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count])
  useFrame(({ clock }) => {
    if (!still) mat.uniforms.uTime.value = clock.elapsedTime
  })
  return (
    <points material={mat} frustumCulled={false} renderOrder={5}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
        <bufferAttribute attach="attributes-aSeed" args={[seed, 1]} />
      </bufferGeometry>
    </points>
  )
}

/** Soft cone of light, brightest at the lamp. */
export const makeBeam = (color: string, strength: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: tone(color) }, uPower: { value: strength } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN, vV; uniform vec3 uColor; uniform float uPower;
      void main() {
        float rim = abs(dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(pow(uColor, vec3(2.2)), uPower * pow(rim, 1.6) * smoothstep(0.0, 1.0, vUv.y));
        ${OUT}
      }`,
  })

/** A big cinema screen. Cross-fades when the picture changes, melts away at its edges, shimmers like a projection. Can play a film's video, muted, in place of the picture. */
export function BigScreen({ url, size, bend = 0, melt = 0.06, fadeLeft = 0, level = 1, order = -5, clip, plays, rank, dim, reflect = 0, still, ...place }: { order?: number; /** A video to play on it, and whether it may right now. */ clip?: ScreenClip | null; plays?: () => boolean; /** Or how much it matters that it plays, as in runClips: lower is sooner, Infinity never. */ rank?: () => number; /** Asked every frame: 1 is normal, 0 dark. */ dim?: () => number; /** Strength of its reflection in the floor at y = 0. */ reflect?: number; /** How bright, up to 1. */ level?: number; url: string | null; size: [number, number]; bend?: number; melt?: number; fadeLeft?: number; still: boolean; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const { mat } = useOwn(() => ({
    mat: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uA: { value: null as THREE.Texture | null }, uB: { value: null as THREE.Texture | null },
        uFitA: { value: new THREE.Vector2(1, 1) }, uFitB: { value: new THREE.Vector2(1, 1) },
        uMix: { value: 0 }, uShow: { value: 0 }, uTime: { value: 0 }, uMelt: { value: melt }, uLeft: { value: fadeLeft }, uLevel: { value: level },
        uVideo: { value: null as THREE.Texture | null }, uHeld: { value: null as THREE.Texture | null }, uAlive: { value: 0 }, uReel: { value: 0 }, uHold: { value: 0 }, uCrop: { value: new THREE.Vector4(1, 1, 0, 0) },
      },
      vertexShader: worldVertex,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D uA, uB; uniform vec2 uFitA, uFitB; uniform float uMix, uShow, uTime, uMelt, uLeft, uLevel;
        uniform sampler2D uVideo, uHeld; uniform float uAlive, uHold; uniform vec4 uCrop;
        vec2 fit(vec2 f) { return (vUv - 0.5) * f * (0.95 + 0.025 * sin(uTime * 0.25)) + 0.5; }
        void main() {
          vec3 c = mix(texture2D(uA, fit(uFitA)).rgb, texture2D(uB, fit(uFitB)).rgb, smoothstep(0.0, 1.0, uMix));
          if (uAlive > 0.0) {
            vec3 now = mix(texture2D(uVideo, vUv * uCrop.xy + uCrop.zw).rgb, texture2D(uHeld, vUv).rgb, uHold);
            c = mix(c, now, smoothstep(0.0, 1.0, uAlive));
          }
          c *= 0.985 + 0.015 * sin(vUv.y * 520.0);
          float sweep = smoothstep(0.12, 0.0, abs(vUv.x + vUv.y * 0.35 - mod(uTime * 0.16, 2.4) + 0.4));
          c += sweep * 0.09 * (1.0 - uAlive);
          vec2 e = smoothstep(vec2(0.0), vec2(uMelt, uMelt * 1.6), min(vUv, 1.0 - vUv));
          float a = e.x * e.y * uShow * smoothstep(0.0, 1.0, uLeft > 0.0 ? vUv.x / uLeft : 1.0);
          gl_FragColor = vec4(pow(c, vec3(2.2)) * uLevel, a);
          ${OUT}
        }`,
    }),
  }))
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(size[0], size[1], 40, 1)
    // Bends the sides towards the viewer.
    if (bend) {
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getX(i) / (size[0] / 2), 2) * bend)
    }
    return g
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size[0], size[1], bend])
  useEffect(() => () => geometry.dispose(), [geometry])

  useEffect(() => {
    if (!url) return
    let on = true
    new THREE.TextureLoader().load(url, (t) => {
      if (!on) return t.dispose()
      const u = mat.uniforms
      // Cover the screen whatever the picture's shape.
      const ratio = t.image.width / t.image.height / (size[0] / size[1])
      const fit = new THREE.Vector2(Math.min(1, 1 / ratio), Math.min(1, ratio))
      const old = u.uA.value as THREE.Texture | null
      if (u.uB.value) {
        u.uA.value = u.uB.value
        u.uFitA.value.copy(u.uFitB.value)
        old?.dispose()
        u.uMix.value = 0
      } else u.uMix.value = 1
      u.uB.value = t
      u.uFitB.value.copy(fit)
    })
    return () => {
      on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, mat])
  useEffect(
    () => () => {
      ;(mat.uniforms.uA.value as THREE.Texture | null)?.dispose()
      ;(mat.uniforms.uB.value as THREE.Texture | null)?.dispose()
    },
    [mat],
  )
  useFrame(({ clock }, dt) => {
    const u = mat.uniforms
    if (!u.uB.value) return
    u.uMix.value = Math.min(1, u.uMix.value + dt * (still ? 99 : 1.6))
    u.uShow.value = Math.min(1, u.uShow.value + dt * (still ? 99 : 1.4))
    u.uTime.value = still ? 0 : clock.elapsedTime
    u.uLevel.value = level * (dim?.() ?? 1)
    if (glass) glass.uniforms.uLevel.value = u.uLevel.value * reflect
    if (playing.current) playing.current.rank = rank ? rank() : (plays?.() ?? true) ? 0 : Infinity
  })

  const playing = useRef<Clip | null>(null)
  const [broken, setBroken] = useState<string | null>(null)
  const film = clip && clip.url !== broken && !still && !savesData() ? clip.url : null
  useEffect(() => {
    if (!film || !clip) return
    const v = attachVideo(film, size[0] / size[1], mat.uniforms as unknown as VideoUniforms, { ...clip, sharp: 1080, onFail: () => setBroken(film) })
    playing.current = v.clip
    return () => {
      playing.current = null
      v.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film, clip, mat])

  // The reflection draws the very same pictures, only darker.
  const glass = useMemo(() => {
    if (!reflect) return null
    const m = mat.clone()
    m.uniforms = { ...mat.uniforms, uLevel: { value: 0 } }
    return m
  }, [mat, reflect])
  useEffect(() => () => glass?.dispose(), [glass])
  const [x, y, z] = place.position ?? [0, 0, 0]
  return (
    <>
      <mesh geometry={geometry} material={mat} renderOrder={order} {...place} />
      {glass && <mesh geometry={geometry} material={glass} renderOrder={order - 1} position={[x, -y, z]} rotation={place.rotation} scale-y={-1} />}
    </>
  )
}

const mirrorVertex = worldVertex
const mirrorFragment = /* glsl */ `
  ${PICTURE}
  varying vec2 vUv; varying vec3 vP; uniform float uFade, uPower;
  void main() {
    float a = smoothstep(-4.4, -0.3, vP.y) * step(vP.y, 0.0) * uPower * uFade;
    vec2 e = smoothstep(vec2(0.0), vec2(0.03), min(vUv, 1.0 - vUv));
    gl_FragColor = vec4(pow(picture(vUv, vUv), vec3(2.2)), a * e.x * e.y);
    ${OUT}
  }`

export interface Pose {
  x: number
  y: number
  z: number
  turn: number
  tilt: number
  scale: number
  fade: number
  glow: number
  /** Lean to one side. */
  roll?: number
  /** Light on it: 1 is normal. */
  bright?: number
}

/** A floating poster with its reflection in the floor. `pose` is asked every frame where it should be. */
export function PosterCard({ film, size, video, still, rank, pose, onPick, onHover, children }: {
  film: PosterSource
  size: [number, number]
  video: boolean
  still: boolean
  /** Which clips play first: lower is sooner, Infinity never. */
  rank?: () => number
  pose: (time: number, hover: number, out: Pose) => void
  onPick?: () => void
  onHover?: (on: boolean) => void
  children?: ReactNode
}) {
  const poster = usePoster(film, size, video)
  const group = useRef<THREE.Group>(null)
  const mirror = useRef<THREE.Mesh>(null)
  const live = useRef({ hover: 0, over: false, tiltX: 0, tiltY: 0, aimX: 0, aimY: 0, p: { x: 0, y: 0, z: 0, turn: 0, tilt: 0, scale: 1, fade: 1, glow: 0 } as Pose })
  const mirrorMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: mirrorVertex,
        fragmentShader: mirrorFragment,
        // Shared, so a playing clip shows in the reflection too.
        uniforms: {
          uMap: poster.material.uniforms.uMap,
          uVideo: poster.material.uniforms.uVideo,
          uAlive: poster.material.uniforms.uAlive,
          uReel: poster.material.uniforms.uReel,
          uHeld: poster.material.uniforms.uHeld,
          uHold: poster.material.uniforms.uHold,
          uCrop: poster.material.uniforms.uCrop,
          uFade: poster.material.uniforms.uFade,
          uPower: { value: 0.5 },
        },
      }),
    [poster],
  )
  useEffect(() => () => mirrorMat.dispose(), [mirrorMat])

  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g) return
    const l = live.current
    const k = Math.min(1, dt * 7)
    l.hover += ((l.over ? 1 : 0) - l.hover) * k
    l.tiltX += ((l.over ? l.aimX : 0) - l.tiltX) * k
    l.tiltY += ((l.over ? l.aimY : 0) - l.tiltY) * k
    pose(still ? 0 : clock.elapsedTime, l.hover, l.p)
    const { x, y, z, turn, tilt, scale, fade, glow } = l.p
    g.position.set(x, y, z)
    g.rotation.set(tilt + l.tiltY, turn + l.tiltX, l.p.roll ?? 0)
    g.scale.setScalar(scale)
    g.visible = fade > 0.01
    const m = mirror.current
    if (m) {
      m.position.set(x, -y, z)
      m.rotation.set(-tilt, turn, -(l.p.roll ?? 0))
      m.scale.set(scale, -scale, scale)
      m.visible = g.visible
    }
    const u = poster.material.uniforms
    u.uTime.value = still ? 0 : clock.elapsedTime
    u.uFade.value = fade
    u.uBright.value = l.p.bright ?? 1
    u.uGlow.value = Math.max(glow, l.hover)
    if (poster.clip) poster.clip.rank = l.over ? -1 : (rank?.() ?? Infinity)
  })

  const enter = (on: boolean) => {
    live.current.over = on
    document.body.style.cursor = on && onPick ? 'pointer' : ''
    onHover?.(on)
  }
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  return (
    <>
      <group ref={group}>
        <mesh
          material={poster.material}
          onPointerOver={(e) => {
            if (live.current.p.fade < 0.5) return
            e.stopPropagation()
            enter(true)
          }}
          onPointerOut={() => enter(false)}
          onPointerMove={(e) => {
            if (still || !e.uv) return
            live.current.aimX = (e.uv.x - 0.5) * 0.45
            live.current.aimY = -(e.uv.y - 0.5) * 0.3
          }}
          onClick={(e) => {
            if (e.delta > 6 || live.current.p.fade < 0.5) return
            e.stopPropagation()
            onPick?.()
          }}
        >
          <planeGeometry args={size} />
        </mesh>
        {children}
      </group>
      <mesh ref={mirror} material={mirrorMat} renderOrder={-4}>
        <planeGeometry args={size} />
      </mesh>
    </>
  )
}

/** Lettering as a texture, redrawn once the cinema's fonts are in. */
export function makeText(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  const paint = () => {
    const c = canvas.getContext('2d')!
    c.clearRect(0, 0, w, h)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    draw(c, w, h)
    texture.needsUpdate = true
  }
  paint()
  void Promise.all([document.fonts.load('800 64px Sora'), document.fonts.load('600 64px Sora')]).then(paint)
  return texture
}

export interface Shot {
  pos: [number, number, number]
  look: [number, number, number]
  fov?: number
  /** Moves the picture within the window, as a share of its size, to leave room for panels. */
  shift?: [number, number]
}

/**
 * Glides to whatever `shot` asks for. Arrives from further back, leans a little with the pointer,
 * drifts while nothing happens, and pushes in when leaving for the next stage.
 */
export function StageCamera({ shot, from = [0, 1.2, 7], still, speed = 2.4, touch = 'none', push = 0.55 }: { shot: () => Shot; /** How much of the way to the subject it moves when leaving. */ push?: number; from?: [number, number, number]; still: boolean; speed?: number; touch?: string }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const rig = useRef<{ pos: THREE.Vector3; look: THREE.Vector3; fov: number; sx: number; sy: number; push: number; px: number; py: number } | null>(null)
  const aim = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), dir: new THREE.Vector3() }), [])

  useLayoutEffect(() => {
    const before = { fov: camera.fov, near: camera.near, far: camera.far }
    camera.near = 0.1
    camera.far = 260
    gl.domElement.style.touchAction = touch
    return () => {
      Object.assign(camera, before)
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
      gl.domElement.style.touchAction = 'none'
    }
  }, [camera, gl, touch])

  useFrame(({ clock, pointer }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const want = shot()
    const [sx, sy] = want.shift ?? [0, 0]
    const fov = want.fov ?? 45
    aim.pos.fromArray(want.pos)
    aim.look.fromArray(want.look)
    if (!rig.current) {
      rig.current = { pos: aim.pos.clone(), look: aim.look.clone(), fov, sx, sy, push: 0, px: 0, py: 0 }
      if (!still) {
        rig.current.pos.add(aim.dir.fromArray(from))
        rig.current.fov = fov + 10
      }
    }
    const r = rig.current
    const k = still ? 1 : 1 - Math.exp(-dt * speed)
    r.pos.lerp(aim.pos, k)
    r.look.lerp(aim.look, k)
    r.fov += (fov - r.fov) * k
    r.sx += (sx - r.sx) * k
    r.sy += (sy - r.sy) * k
    r.push += ((stage.get().leaving && !still ? 1 : 0) - r.push) * Math.min(1, dt * 3.4)
    const t = still ? 0 : clock.elapsedTime
    const lean = still ? 0 : 1
    r.px += (pointer.x * lean - r.px) * Math.min(1, dt * 3)
    r.py += (pointer.y * lean - r.py) * Math.min(1, dt * 3)
    const reach = r.pos.distanceTo(r.look)
    aim.dir.copy(r.look).sub(r.pos).multiplyScalar(r.push * push)
    camera.position.copy(r.pos).add(aim.dir)
    camera.position.x += r.px * reach * 0.045 + Math.sin(t * 0.23) * reach * 0.012
    camera.position.y += r.py * reach * 0.025 + Math.sin(t * 0.31) * reach * 0.006
    camera.lookAt(r.look)
    camera.fov = r.fov + r.push * 25 * push
    camera.setViewOffset(size.width, size.height, r.sx * size.width, r.sy * size.height, size.width, size.height)
    // Only the film in front, or the one pointed at.
    runClips(clock.elapsedTime, 1)
  }, -10)
  return null
}

/** Sideways drags and swipes on the 3D picture turn it. `onDrag` gets the live distance in steps. */
export function useDragTurn(stepPx: number) {
  const gl = useThree((s) => s.gl)
  const drag = useRef(0)
  useEffect(() => {
    const el = gl.domElement
    let from: number | null = null
    const down = (e: PointerEvent) => (from = e.clientX)
    const move = (e: PointerEvent) => {
      if (from !== null) drag.current = Math.max(-3, Math.min(3, (from - e.clientX) / stepPx))
    }
    const up = () => {
      if (from === null) return
      from = null
      const by = Math.abs(drag.current) > 0.2 ? Math.sign(drag.current) * Math.max(1, Math.round(Math.abs(drag.current))) : 0
      drag.current = 0
      if (by) acts.turn(by)
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl, stepPx])
  return drag
}

/** Lifts the bright curtain once the first frames of a new world have been drawn. */
export function Ready() {
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        stage.set({ leaving: false, ready: true })
        auraStore.set({ curtain: false })
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      stage.set({ ready: false })
    }
  }, [])
  return null
}

/** Is there room for side panels, or do they sit underneath? */
export function useWide() {
  const size = useThree((s) => s.size)
  return size.width >= 1024 && size.width > size.height
}
