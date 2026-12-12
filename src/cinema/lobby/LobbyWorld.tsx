import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import { cinemaApi } from '../../data/cinema/cinemaApi'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { runClips, usePoster } from '../clips'
import { BigScreen, flat, makeBeam, makeText, Motes, PosterCard, Ready, tone, useCleanScene, useOwn } from '../world/parts'
import { makeSolid } from '../world/solid'
import { acts, stage } from '../world/stage'
import { lobbyLive } from './lobbyLive'

// The hall, in metres: you stand near z = 0 and look down -z, under a long glass vault.
const HALL = { r: 8.4, back: -25, front: 10 }
const LENGTH = HALL.front - HALL.back
const MID = (HALL.front + HALL.back) / 2
const EYE = 1.75
const POSTER: [number, number] = [2.2, 3.3]
/** How far you can wander. */
const ROOM = { x: 3.4, zMin: -12, zMax: 4 }

const SPOTS = [
  { x: -4.5, z: -4.6, y: 2.45 },
  { x: 4.5, z: -6, y: 2.65 },
  { x: -4.9, z: -9.8, y: 2.8 },
  { x: 4.9, z: -11.4, y: 2.5 },
  { x: -4.6, z: -15.2, y: 2.6 },
  { x: 4.6, z: -16.8, y: 2.8 },
]

const worldVertex = /* glsl */ `
  varying vec3 vP;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

/** Mirror-polished floor: light lines that run away down the hall. Reflections are drawn over it. */
const floorFragment = /* glsl */ `
  varying vec3 vP;
  uniform float uTime;
  float lineAt(float v) { float w = fwidth(v); return (1.0 - smoothstep(w * 0.5, w * 1.7, abs(fract(v - 0.5) - 0.5))) * smoothstep(0.5, 0.1, w); }
  void main() {
    float depth = smoothstep(2.0, 24.0, -vP.z);
    vec3 c = mix(vec3(0.83, 0.77, 1.0), vec3(0.965, 0.945, 1.0), depth);
    // Pools of purple by the walls, a bright carpet of light down the middle.
    c = mix(c, vec3(0.6, 0.45, 1.0), smoothstep(3.0, 8.0, abs(vP.x)) * 0.6);
    c = mix(c, vec3(1.0), smoothstep(1.7, 0.0, abs(vP.x)) * 0.45);
    float wave = smoothstep(2.2, 0.0, abs(mod(vP.z + uTime * 3.4, 26.0) - 13.0));
    float grid = max(lineAt(vP.x * 0.5), lineAt(vP.z * 0.5));
    c = mix(c, vec3(0.42, 0.23, 1.0), grid * (0.22 + wave * 0.6) * (1.0 - depth * 0.7));
    float rail = smoothstep(0.05, 0.02, abs(abs(vP.x) - 2.1));
    c = mix(c, vec3(1.0, 0.78, 0.24), rail * (0.55 + wave * 0.45));
    gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }`

/** The vault overhead: glass panels that deepen from white at the crown to violet at the floor, with light chasing along it. */
const vaultFragment = /* glsl */ `
  varying vec3 vP;
  uniform float uTime;
  uniform vec3 uCrown, uSide, uFoot;
  void main() {
    float up = clamp(vP.y / 8.4, 0.0, 1.0);
    vec3 c = mix(uFoot, uSide, smoothstep(0.0, 0.42, up));
    c = mix(c, uCrown, smoothstep(0.35, 1.0, up));
    float a = atan(vP.y, vP.x) * 7.0;
    float seam = 1.0 - smoothstep(0.0, 0.035, abs(fract(a) - 0.5) * fwidth(0.0) + abs(fract(a) - 0.5));
    c = mix(c, vec3(1.0), seam * 0.55);
    // Slow aurora behind the glass.
    float veil = sin(vP.z * 0.35 + uTime * 0.3 + up * 4.0) * sin(vP.z * 0.16 - uTime * 0.2 + a * 0.4);
    c = mix(c, vec3(1.0, 0.86, 0.93), smoothstep(0.2, 1.0, veil) * 0.35 * smoothstep(0.15, 0.5, up));
    float chase = smoothstep(1.6, 0.0, abs(mod(-vP.z + 40.0 - uTime * 3.4, 26.0) - 13.0));
    c += chase * 0.06;
    c = mix(c, vec3(0.97, 0.955, 1.0), smoothstep(8.0, 28.0, -vP.z) * 0.55);
    gl_FragColor = vec4(pow(min(c, 1.0), vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }`

function Hall({ still }: { still: boolean }) {
  const own = useOwn(() => ({
    floor: new THREE.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: floorFragment, depthWrite: false, uniforms: { uTime: { value: 0 } } }),
    vault: new THREE.ShaderMaterial({
      vertexShader: worldVertex,
      fragmentShader: vaultFragment,
      side: THREE.BackSide,
      uniforms: { uTime: { value: 0 }, uCrown: { value: tone('#f7f3ff') }, uSide: { value: tone('#c9b6ff') }, uFoot: { value: tone('#7a4dff') } },
    }),
    end: makeSolid('#b79dff', '#ffffff', { tall: 8 }),
    rib: makeSolid('#8d63ff', '#ffffff', { tall: 7 }),
    white: flat('#ffffff'),
    gold: flat('#ffc83d'),
    purple: flat('#6c3bff'),
    beam: makeBeam('#ffffff', 0.16),
    sign: makeText(1600, 250, (c) => {
      const g = c.createLinearGradient(0, 0, 1600, 0)
      g.addColorStop(0, '#6c3bff')
      g.addColorStop(1, '#4b22d6')
      c.fillStyle = g
      c.beginPath()
      c.roundRect(4, 4, 1592, 242, 121)
      c.fill()
      c.fillStyle = '#fff'
      c.font = '800 128px Sora, system-ui, sans-serif'
      c.fillText('AURA CINEMAS', 625, 132, 1120)
      c.fillStyle = '#ffc83d'
      c.font = '700 50px Sora, system-ui, sans-serif'
      c.fillText('Now showing', 1385, 134, 330)
    }),
  }))
  const rings = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => {
    const t = still ? 0 : clock.elapsedTime
    own.floor.uniforms.uTime.value = t
    own.vault.uniforms.uTime.value = t
    if (!still)
      rings.current?.children.forEach((r, i) => {
        r.rotation.z += dt * (i % 2 ? -0.25 : 0.2)
        r.position.y = 5.9 + Math.sin(t * 0.5 + i * 1.9) * 0.16
      })
  })
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, MID]} material={own.floor} renderOrder={-10}>
        <planeGeometry args={[HALL.r * 2, LENGTH]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, MID]} material={own.vault}>
        <cylinderGeometry args={[HALL.r, HALL.r, LENGTH, 64, 1, true, Math.PI / 2, Math.PI]} />
      </mesh>
      {[HALL.back, HALL.front].map((z) => (
        <mesh key={z} position={[0, 0, z]} rotation-y={z > 0 ? Math.PI : 0} material={own.end}>
          <circleGeometry args={[HALL.r, 48, 0, Math.PI]} />
        </mesh>
      ))}
      {/* Arched ribs with a thread of gold */}
      {[6, 1.4, -3.2, -7.8, -12.4, -17, -21.6].map((z) => (
        <group key={z} position-z={z}>
          <mesh material={own.rib}>
            <torusGeometry args={[HALL.r - 0.1, 0.24, 10, 60, Math.PI]} />
          </mesh>
          <mesh position-z={0.2} material={own.gold}>
            <torusGeometry args={[HALL.r - 0.3, 0.025, 6, 60, Math.PI]} />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (HALL.r - 0.35), 0.1, MID]} material={own.purple}>
          <boxGeometry args={[0.1, 0.16, LENGTH]} />
        </mesh>
      ))}
      {/* Rings of light hanging from the crown */}
      <group ref={rings}>
        {[-2, -7.6, -13.2, -18.8].map((z, i) => (
          <group key={z} position={[0, 5.9, z]} rotation={[Math.PI / 2 + (i % 2 ? 0.1 : -0.1), 0.06, 0]}>
            <mesh material={own.white}>
              <torusGeometry args={[1.7, 0.055, 10, 80]} />
            </mesh>
            <mesh material={own.gold}>
              <torusGeometry args={[2.05, 0.025, 8, 80, Math.PI * 1.35]} />
            </mesh>
          </group>
        ))}
      </group>
      {SPOTS.map((p) => (
        <mesh key={p.z} position={[p.x, 3.4, p.z + 0.2]} material={own.beam}>
          <cylinderGeometry args={[0.35, 1.9, 6.8, 32, 1, true]} />
        </mesh>
      ))}
      <mesh position={[0, 6.15, HALL.back + 0.9]}>
        <planeGeometry args={[7.4, 1.156]} />
        <meshBasicMaterial map={own.sign} transparent toneMapped={false} />
      </mesh>
    </group>
  )
}

/** The great screen at the end of the hall, changing film every few seconds. */
function Finale({ movies, still }: { movies: Movie[]; still: boolean }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (still) return
    const t = window.setInterval(() => setN((i) => i + 1), 6000)
    return () => window.clearInterval(t)
  }, [still])
  return <BigScreen url={movies[n % movies.length].backdropUrl} size={[9.2, 4.6]} bend={0.7} melt={0.03} position={[0, 3, HALL.back + 0.5]} still={still} />
}

/** A thin glass panel hanging above the walkway with a film's artwork glowing in it. */
function Hologram({ movie, at, still, frame }: { movie: Movie; at: { x: number; y: number; z: number }; still: boolean; frame: THREE.Material }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!g.current || still) return
    g.current.position.y = at.y + Math.sin(clock.elapsedTime * 0.6 + at.z) * 0.12
    g.current.rotation.z = Math.sin(clock.elapsedTime * 0.4 + at.z) * 0.02
  })
  return (
    <group ref={g} position={[at.x, at.y, at.z]} rotation-y={-Math.sign(at.x) * 0.62} rotation-x={0.14}>
      <BigScreen url={movie.backdropUrl} size={[3, 1.6]} bend={0.25} melt={0.05} still={still} />
      {[-0.86, 0.86].map((y) => (
        <mesh key={y} position-y={y} material={frame}>
          <boxGeometry args={[2.7, 0.03, 0.03]} />
        </mesh>
      ))}
    </group>
  )
}

/** Opens beside a poster you point at: its artwork in widescreen, its name and what happens next. */
function Preview({ movie, side, still }: { movie: Movie; side: number; still: boolean }) {
  const title = useMemo(
    () =>
      makeText(1024, 210, (c) => {
        c.fillStyle = 'rgba(21,26,61,0.94)'
        c.beginPath()
        c.roundRect(4, 4, 1016, 202, 46)
        c.fill()
        c.fillStyle = '#fff'
        c.font = '800 66px Sora, system-ui, sans-serif'
        c.fillText(movie.title, 512, 76, 940)
        c.fillStyle = '#ffc83d'
        c.font = '600 40px Sora, system-ui, sans-serif'
        c.fillText(`${movie.votes ? `${movie.rating.toFixed(1)}/10, ` : ''}${movie.genres.slice(0, 2).join(', ')}. Click to book`, 512, 150, 940)
      }),
    [movie],
  )
  useEffect(() => () => title.dispose(), [title])
  const rim = useOwn(() => ({ m: flat('#ffc83d') }))
  return (
    <group position={[side * 2.85, 0.35, 0.5]} rotation-y={-side * 0.22}>
      <BigScreen url={movie.backdropUrl} size={[3.1, 1.75]} melt={0.012} still={still} order={6} />
      <mesh position-y={-0.93} material={rim.m}>
        <boxGeometry args={[2.9, 0.035, 0.03]} />
      </mesh>
      <mesh position={[0, -1.36, 0.02]} renderOrder={7}>
        <planeGeometry args={[3.1, 0.636]} />
        <meshBasicMaterial map={title} transparent toneMapped={false} />
      </mesh>
    </group>
  )
}

function Poster({ movie, index, tier, still }: { movie: Movie; index: number; tier: DeviceTier; still: boolean }) {
  const spot = SPOTS[index]
  const touch = tier !== 'desktop'
  const [hot, setHot] = useState(false)
  const face = Math.atan2(-spot.x * 0.8, 6)
  const camera = useThree((s) => s.camera)
  return (
    <PosterCard
      film={movie}
      size={POSTER}
      video={!still && !touch}
      still={still}
      rank={() => (camera.position.z - spot.z > 0 ? camera.position.z - spot.z : Infinity)}
      onHover={setHot}
      onPick={() => {
        // A finger has no hover: the first tap opens the preview, the next one goes in.
        if (touch && !hot) setHot(true)
        else acts.pick(movie.id)
      }}
      pose={(t, hover, out) => {
        out.x = spot.x + Math.sin(face) * hover * 0.9
        out.y = spot.y + Math.sin(t * 0.9 + index * 1.7) * 0.14
        out.z = spot.z + Math.cos(face) * hover * 0.9
        out.turn = face + Math.sin(t * 0.5 + index * 2.1) * 0.12 * (1 - hover)
        out.tilt = Math.sin(t * 0.43 + index) * 0.03 * (1 - hover)
      }}
    >
      {hot && <Preview movie={movie} side={spot.x < 0 ? 1 : -1} still={still} />}
    </PosterCard>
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
  const rig = useRef({ x: 0, z: lobbyLive.introDone || reducedMotion ? 1.5 : 7.5, yaw: 0, pitch: 0.05, vx: 0, vz: 0, free: false, push: 0 })
  const idle = useRef(0)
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
    const down = (e: PointerEvent) => {
      held = { x: e.clientX, y: e.clientY }
      idle.current = 0
    }
    const move = (e: PointerEvent) => {
      if (!held) return
      const k = e.pointerType === 'touch' ? 1.5 : 1
      const r = rig.current
      r.yaw += (e.clientX - held.x) * 0.004 * k
      r.pitch = THREE.MathUtils.clamp(r.pitch + (e.clientY - held.y) * 0.003 * k, -0.6, 0.6)
      held = { x: e.clientX, y: e.clientY }
      idle.current = 0
    }
    const up = () => (held = null)
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (e.type === 'keyup') return void keys.current.delete(key)
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        keys.current.add(key)
        idle.current = 0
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
    // Left alone for a while, the camera strolls through the gallery by itself.
    if (r.free && !reducedMotion && !document.querySelector('dialog[open]')) {
      idle.current += dt
      const calm = THREE.MathUtils.smoothstep(idle.current, 5, 8)
      if (calm > 0) {
        const phase = (idle.current - 5) * 0.13
        r.z += (1.5 - 3.2 * (1 - Math.cos(phase)) - r.z) * dt * 0.5 * calm
        r.x += (Math.sin(phase * 1.4) * 0.9 - r.x) * dt * 0.5 * calm
        r.yaw += (Math.sin(phase * 1.9) * 0.2 - r.yaw) * dt * 0.4 * calm
        r.pitch += (0.06 - r.pitch) * dt * 0.4 * calm
      }
    }
    // Leaving: hurry down the hall towards the light.
    r.push += ((stage.get().leaving && !reducedMotion ? 1 : 0) - r.push) * Math.min(1, dt * 3)
    camera.position.set(r.x * (1 - r.push), EYE + Math.sin(t * 0.8) * 0.02 + r.push * 0.6, r.z - r.push * 7)
    camera.rotation.set(r.pitch + Math.sin(t * 0.35) * 0.006, r.yaw + Math.sin(t * 0.27) * 0.012, 0, 'YXZ')
    runClips(clock.elapsedTime)
  }, -10)
  return null
}

export default function LobbyWorld({ tier, reducedMotion }: { tier: DeviceTier; reducedMotion: boolean }) {
  const [movies, setMovies] = useState<Movie[]>([])
  const own = useOwn(() => ({ line: flat('#ffffff') }))
  useCleanScene('#eee7ff')

  useEffect(() => {
    let on = true
    void cinemaApi.movies().then((m) => on && setMovies(m.filter((x) => x.status === 'now')))
    return () => {
      on = false
    }
  }, [])

  const desktop = tier === 'desktop'
  const others = movies.slice(SPOTS.length, SPOTS.length + (desktop ? 4 : 2))
  return (
    <>
      <LobbyCamera reducedMotion={reducedMotion} />
      <Hall still={reducedMotion} />
      <Motes count={desktop ? 130 : 45} spread={[13, 7, 34]} color="#ffffff" still={reducedMotion} />
      {movies.length > 0 && (
        <Suspense fallback={null}>
          {movies.slice(0, SPOTS.length).map((m, i) => (
            <Poster key={m.id} movie={m} index={i} tier={tier} still={reducedMotion} />
          ))}
          {others.map((m, i) => (
            <Hologram key={m.id} movie={m} at={{ x: i % 2 ? 4.1 : -4.1, y: 5.25, z: -7.6 - i * 2.9 }} still={reducedMotion} frame={own.line} />
          ))}
          <Finale movies={movies.slice(0, 8)} still={reducedMotion} />
          {!reducedMotion && <FlyingPoster movies={movies.slice(0, 8)} />}
          <Ready />
        </Suspense>
      )}
    </>
  )
}
