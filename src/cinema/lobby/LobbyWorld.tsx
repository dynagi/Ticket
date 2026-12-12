import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import { cinemaApi } from '../../data/cinema/cinemaApi'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { navigateTo } from '../../app/navigator'
import { auraStore } from '../../store/useAuraStore'
import { runClips, usePoster } from '../clips'
import { lobbyLive } from './lobbyLive'

// The hall, in metres: you stand near z = 0 and look down -z.
const HALL = { w: 13, h: 6.6, back: -21, front: 9 }
const EYE = 1.75
const POSTER: [number, number] = [2.2, 3.3]
/** How far you can wander. */
const ROOM = { x: 3, zMin: -9, zMax: 4 }

const SPOTS = [
  { x: -4.6, z: -5, y: 2.5 },
  { x: 4.6, z: -6.4, y: 2.7 },
  { x: -4.8, z: -10, y: 2.8 },
  { x: 4.8, z: -11.4, y: 2.5 },
  { x: -4.5, z: -15, y: 2.6 },
  { x: 4.5, z: -16.4, y: 2.8 },
]

const basicVertex = /* glsl */ `
  varying vec3 vP;
  varying vec2 vUv;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

/** Polished floor: a purple grid that fades into the distance, with soft light pools. */
const floorFragment = /* glsl */ `
  varying vec3 vP;
  uniform float uTime;
  float lineAt(float v) { float w = fwidth(v); return 1.0 - smoothstep(w * 0.5, w * 1.8, abs(fract(v - 0.5) - 0.5)); }
  void main() {
    float depth = smoothstep(4.0, 24.0, -vP.z + 4.0);
    vec3 c = mix(vec3(0.955, 0.94, 1.0), vec3(0.985, 0.98, 1.0), depth);
    float grid = max(lineAt(vP.x), lineAt(vP.z));
    c = mix(c, vec3(0.43, 0.24, 1.0), grid * 0.5 * (1.0 - depth * 0.85));
    // A pulse of light running along the hall.
    float wave = smoothstep(1.4, 0.0, abs(mod(vP.z + uTime * 3.0, 24.0) - 12.0));
    c = mix(c, vec3(0.42, 0.23, 1.0), grid * wave * 0.5);
    // Reflection of the ceiling strips and darker edges by the walls.
    float strip = smoothstep(0.75, 0.0, abs(abs(vP.x) - 2.2));
    c += strip * 0.035;
    c -= vec3(0.09, 0.1, 0.03) * smoothstep(4.2, 6.5, abs(vP.x));
    gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }`

/** Walls and ceiling: flat colour with gentle shading painted in, so no real lights are needed. */
const wallFragment = /* glsl */ `
  varying vec3 vP;
  uniform vec3 uTop;
  uniform vec3 uBottom;
  void main() {
    float h = clamp(vP.y / 6.6, 0.0, 1.0);
    vec3 c = mix(uBottom, uTop, smoothstep(0.0, 0.9, h));
    c = mix(c, vec3(1.0), smoothstep(6.0, 22.0, -vP.z) * 0.55);
    // Corners.
    c -= vec3(0.06, 0.07, 0.02) * (smoothstep(0.9, 0.0, vP.y) + smoothstep(5.8, 6.6, vP.y));
    gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }`

function shader(fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}) {
  return new THREE.ShaderMaterial({ vertexShader: basicVertex, fragmentShader, uniforms, side: THREE.DoubleSide })
}
/** Screen colour as plain 0–1 numbers; the shaders convert to linear light at the end. */
function tone(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return new THREE.Vector3((n >> 16) & 255, (n >> 8) & 255, n & 255).divideScalar(255)
}

/** Back wall sign: white lettering on purple inside a frame of yellow dots. */
function makeSign() {
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 420
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  const draw = () => {
    const c = canvas.getContext('2d')!
    const g = c.createLinearGradient(0, 0, 1600, 420)
    g.addColorStop(0, '#6c3bff')
    g.addColorStop(1, '#4b22d6')
    c.fillStyle = g
    c.beginPath()
    c.roundRect(0, 0, 1600, 420, 70)
    c.fill()
    c.fillStyle = '#ffc83d'
    for (let i = 0; i < 40; i++)
      for (const y of [34, 386]) {
        c.beginPath()
        c.arc(76 + (i * 1448) / 39, y, 10, 0, 7)
        c.fill()
      }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#fff'
    c.font = '800 150px Sora, system-ui, sans-serif'
    c.fillText('AURA CINEMAS', 800, 172)
    c.fillStyle = '#ffc83d'
    c.font = '700 74px Sora, system-ui, sans-serif'
    c.fillText('NOW SHOWING', 800, 300)
    texture.needsUpdate = true
  }
  draw()
  void Promise.all([document.fonts.load('800 64px Sora'), document.fonts.load('700 64px Sora')]).then(draw)
  return texture
}

function Hall() {
  const own = useMemo(() => {
    const floor = shader(floorFragment, { uTime: { value: 0 } })
    const wall = shader(wallFragment, { uTop: { value: tone('#ffffff') }, uBottom: { value: tone('#e2d8ff') } })
    const ceiling = shader(wallFragment, { uTop: { value: tone('#ece6ff') }, uBottom: { value: tone('#ece6ff') } })
    const signTex = makeSign()
    return {
      floor,
      wall,
      ceiling,
      signTex,
      sign: new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false }),
      light: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      purple: new THREE.MeshBasicMaterial({ color: '#6c3bff', toneMapped: false }),
      rib: new THREE.MeshBasicMaterial({ color: '#d5c8ff', toneMapped: false }),
      sun: new THREE.MeshBasicMaterial({ color: '#ffc83d', toneMapped: false }),
    }
  }, [])
  useEffect(() => () => Object.values(own).forEach((o) => o.dispose()), [own])
  useFrame(({ clock }) => {
    own.floor.uniforms.uTime.value = clock.elapsedTime
  })

  const length = HALL.front - HALL.back
  const mid = (HALL.front + HALL.back) / 2
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, mid]} material={own.floor}>
        <planeGeometry args={[HALL.w, length]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, HALL.h, mid]} material={own.ceiling}>
        <planeGeometry args={[HALL.w, length]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} rotation-y={(-s * Math.PI) / 2} position={[(s * HALL.w) / 2, HALL.h / 2, mid]} material={own.wall}>
          <planeGeometry args={[length, HALL.h]} />
        </mesh>
      ))}
      {[HALL.back, HALL.front].map((z) => (
        <mesh key={z} position={[0, HALL.h / 2, z]} material={own.wall}>
          <planeGeometry args={[HALL.w, HALL.h]} />
        </mesh>
      ))}

      {/* Ceiling light strips */}
      {[-2.2, 2.2].map((x) => (
        <mesh key={x} position={[x, HALL.h - 0.05, mid]} material={own.light}>
          <boxGeometry args={[0.35, 0.06, length]} />
        </mesh>
      ))}
      {/* Slim ribs and skirting lines give the walls depth */}
      {[-1, 1].flatMap((s) =>
        [5, 0, -5, -10, -15, -20].map((z) => (
          <mesh key={`${s}${z}`} position={[s * (HALL.w / 2 - 0.08), HALL.h / 2, z + 1.4]} material={own.rib}>
            <boxGeometry args={[0.16, HALL.h, 0.28]} />
          </mesh>
        )),
      )}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (HALL.w / 2 - 0.05), 0.1, mid]} material={own.purple}>
          <boxGeometry args={[0.06, 0.05, length]} />
        </mesh>
      ))}

      {/* Sign and a small stage under it */}
      <mesh position={[0, 4.1, HALL.back + 0.12]} material={own.sign}>
        <planeGeometry args={[8.4, 2.2]} />
      </mesh>
      <mesh position={[0, 0.14, HALL.back + 1.4]} material={own.rib}>
        <cylinderGeometry args={[3.4, 3.6, 0.28, 48]} />
      </mesh>
      <mesh position={[0, 0.29, HALL.back + 1.4]} rotation-x={Math.PI / 2} material={own.sun}>
        <torusGeometry args={[3.3, 0.035, 8, 72]} />
      </mesh>
    </group>
  )
}

const shadowTexture = (() => {
  let t: THREE.Texture | null = null
  return () => {
    if (t) return t
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x = c.getContext('2d')!
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(60,30,150,0.5)')
    g.addColorStop(1, 'rgba(60,30,150,0)')
    x.fillStyle = g
    x.fillRect(0, 0, 64, 64)
    t = new THREE.CanvasTexture(c)
    return t
  }
})()

function Poster({ movie, index, tier, still }: { movie: Movie; index: number; tier: DeviceTier; still: boolean }) {
  const spot = SPOTS[index]
  const touch = tier !== 'desktop'
  const [hot, setHot] = useState(false)
  // On phones and tablets a clip is only loaded once its poster has been tapped.
  const [touched, setTouched] = useState(false)
  const poster = usePoster(movie, POSTER, !still && (!touch || touched))
  const group = useRef<THREE.Group>(null)
  const forward = useRef(0)
  const face = Math.atan2(-spot.x * 0.8, 6)

  useFrame(({ clock, camera }, dt) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    forward.current += ((hot ? 1 : 0) - forward.current) * Math.min(1, dt * 6)
    const f = forward.current
    g.position.set(
      spot.x + Math.sin(face) * f * 0.9,
      spot.y + (still ? 0 : Math.sin(t * 0.9 + index * 1.7) * 0.14),
      spot.z + Math.cos(face) * f * 0.9,
    )
    const u = poster.material.uniforms
    u.uTime.value = still ? 0 : t
    u.uGlow.value = f
    if (poster.clip) {
      const ahead = camera.position.z - spot.z
      poster.clip.rank = touch ? (hot ? 0 : Infinity) : hot ? 0 : ahead > 0 ? ahead : Infinity
    }
  })

  return (
    <>
      <group ref={group} rotation-y={face}>
        <mesh
          material={poster.material}
          onPointerOver={(e) => {
            e.stopPropagation()
            setHot(true)
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={() => {
            setHot(false)
            document.body.style.cursor = ''
          }}
          onClick={(e) => {
            if (e.delta > 6) return
            if (touch) {
              setTouched(true)
              setHot((h) => !h)
            } else navigateTo('/cinema/city')
          }}
        >
          <planeGeometry args={POSTER} />
        </mesh>
      </group>
      <mesh position={[spot.x, 0.02, spot.z]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.4, 1.5]} />
        <meshBasicMaterial map={shadowTexture()} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  )
}

/** Every few seconds one poster sails out of the depths of the hall and over the visitor's head. */
function FlyingPoster({ movies }: { movies: Movie[] }) {
  const [n, setN] = useState(0)
  return (
    <Suspense fallback={null}>
      <Flight key={n} movie={movies[n % movies.length]} side={n % 2 ? 1 : -1} onDone={() => setN((i) => i + 1)} />
    </Suspense>
  )
}

function Flight({ movie, side, onDone }: { movie: Movie; side: number; onDone: () => void }) {
  const poster = usePoster({ posterUrl: movie.posterUrl, clipUrl: null }, POSTER, false)
  const mesh = useRef<THREE.Mesh>(null)
  const done = useRef(onDone)
  done.current = onDone

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.6, 2.2, HALL.back + 2),
      new THREE.Vector3(side * 2.2, 3.3, -12),
      new THREE.Vector3(side * -0.9, 3.0, -5),
      new THREE.Vector3(side * 0.5, 4.5, 3),
      new THREE.Vector3(side * 0.6, 5.2, 8),
    ])
    const u = poster.material.uniforms
    const p = { u: 0 }
    m.scale.setScalar(0.62)
    m.visible = false
    const tween = gsap.to(p, {
      u: 1,
      delay: 3,
      duration: 4,
      ease: 'sine.in',
      onStart: () => {
        m.visible = true
      },
      onUpdate: () => {
        curve.getPointAt(p.u, m.position)
        m.rotation.set(-0.25 - p.u * 0.75, side * 0.5 * Math.sin(p.u * Math.PI * 2), side * 0.18 * Math.sin(p.u * Math.PI * 3))
        u.uFade.value = Math.min(1, p.u * 6)
      },
      onComplete: () => done.current(),
    })
    return () => {
      tween.kill()
    }
  }, [poster, side])

  return (
    <mesh ref={mesh} material={poster.material} visible={false} renderOrder={3}>
      <planeGeometry args={POSTER} />
    </mesh>
  )
}

/** Look by dragging, step with WASD or the arrow keys. Glides in from the doorway on the first visit. */
function LobbyCamera({ reducedMotion }: { reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const rig = useRef({ x: 0, z: lobbyLive.introDone || reducedMotion ? 1.5 : 7.5, yaw: 0, pitch: 0.05, vx: 0, vz: 0, free: false })
  const keys = useRef(new Set<string>())

  useLayoutEffect(() => {
    const before = { fov: camera.fov, near: camera.near, far: camera.far }
    camera.near = 0.1
    camera.far = 60
    return () => {
      Object.assign(camera, before)
      camera.updateProjectionMatrix()
    }
  }, [camera])
  useLayoutEffect(() => {
    // Upright screens need a wider lens to see both walls.
    camera.fov = size.width < size.height ? 74 : 58
    camera.updateProjectionMatrix()
  }, [camera, size])

  useEffect(() => {
    const r = rig.current
    if (lobbyLive.introDone || reducedMotion) {
      r.free = true
      lobbyLive.introDone = true
      return
    }
    const tween = gsap.to(r, {
      z: 1.5,
      duration: 2.5,
      ease: 'power2.out',
      onComplete: () => {
        r.free = true
        lobbyLive.introDone = true
      },
    })
    return () => {
      tween.kill()
    }
  }, [reducedMotion])

  useEffect(() => {
    const el = gl.domElement
    el.style.touchAction = 'none'
    let held: { x: number; y: number } | null = null
    const down = (e: PointerEvent) => (held = { x: e.clientX, y: e.clientY })
    const move = (e: PointerEvent) => {
      if (!held) return
      const k = e.pointerType === 'touch' ? 1.5 : 1
      const r = rig.current
      r.yaw += (e.clientX - held.x) * 0.004 * k
      r.pitch = THREE.MathUtils.clamp(r.pitch + (e.clientY - held.y) * 0.003 * k, -0.6, 0.6)
      held = { x: e.clientX, y: e.clientY }
    }
    const up = () => (held = null)
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (e.type === 'keyup') return void keys.current.delete(key)
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        keys.current.add(key)
        e.preventDefault()
      }
    }
    const clear = () => keys.current.clear()
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', clear)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', clear)
      document.body.style.cursor = ''
    }
  }, [gl])

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const r = rig.current
    const k = keys.current
    if (r.free) {
      const ahead = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      const right = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      const sin = Math.sin(r.yaw)
      const cos = Math.cos(r.yaw)
      const ease = Math.min(1, dt * 8)
      r.vx += ((-sin * ahead + cos * right) * 3.2 - r.vx) * ease
      r.vz += ((-cos * ahead - sin * right) * 3.2 - r.vz) * ease
      r.x = THREE.MathUtils.clamp(r.x + r.vx * dt, -ROOM.x, ROOM.x)
      r.z = THREE.MathUtils.clamp(r.z + r.vz * dt, ROOM.zMin, ROOM.zMax)
    }
    const t = reducedMotion ? 0 : clock.elapsedTime
    camera.position.set(r.x, EYE + Math.sin(t * 0.8) * 0.02, r.z)
    camera.rotation.set(r.pitch + Math.sin(t * 0.35) * 0.006, r.yaw + Math.sin(t * 0.27) * 0.012, 0, 'YXZ')
    runClips(clock.elapsedTime)
  }, -10)
  return null
}

/** Lifts the bright curtain once the first frames of the lobby have been drawn. */
function Ready() {
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => auraStore.set({ curtain: false }))
    })
    return () => cancelAnimationFrame(raf)
  }, [])
  return null
}

export default function LobbyWorld({ tier, reducedMotion }: { tier: DeviceTier; reducedMotion: boolean }) {
  const scene = useThree((s) => s.scene)
  const [movies, setMovies] = useState<Movie[]>([])

  useEffect(() => {
    let on = true
    void cinemaApi.movies().then((m) => on && setMovies(m))
    return () => {
      on = false
    }
  }, [])

  // The city's haze and reflections don't belong in here; hand them back on the way out.
  useLayoutEffect(() => {
    const { fog, background, environment } = scene
    scene.fog = null
    scene.environment = null
    scene.background = new THREE.Color('#f4f0ff')
    return () => {
      Object.assign(scene, { fog, background, environment })
    }
  }, [scene])

  return (
    <>
      <LobbyCamera reducedMotion={reducedMotion} />
      <Hall />
      {movies.length > 0 && (
        <Suspense fallback={null}>
          {movies.slice(0, SPOTS.length).map((m, i) => (
            <Poster key={m.id} movie={m} index={i} tier={tier} still={reducedMotion} />
          ))}
          {!reducedMotion && <FlyingPoster movies={movies.slice(0, 8)} />}
          <Ready />
        </Suspense>
      )}
    </>
  )
}
