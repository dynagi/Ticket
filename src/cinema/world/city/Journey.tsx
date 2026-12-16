import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { cinemaApi } from '../../../data/cinema/cinemaApi'
import type { CitySummary, Movie } from '../../../data/cinema/types'
import { makeText } from '../parts'
import { stage } from '../stage'
import { Kit, series } from './kit'
import { flight, RING } from './flight'
import { makeStone } from './Monument'

// What the visitor sees on the way from one city to the next: a route of light drawn across the
// ring with a film reel racing along it, the films showing in the city ahead sailing past like
// billboards, the city's name in its own script, and a few things from its streets and skies.

/** The city's name as its people write it. */
const SCRIPT: Record<string, string> = {
  mumbai: 'मुंबई',
  delhi: 'दिल्ली',
  bengaluru: 'ಬೆಂಗಳೂರು',
  hyderabad: 'హైదరాబాద్',
  chennai: 'சென்னை',
  kolkata: 'কলকাতা',
  pune: 'पुणे',
  ahmedabad: 'અમદાવાદ',
  jaipur: 'जयपुर',
  kochi: 'കൊച്ചി',
}
/** The languages its cinemas show most, first to last. */
const SPEAKS: Record<string, string[]> = {
  mumbai: ['Hindi', 'Marathi'],
  delhi: ['Hindi', 'Punjabi'],
  bengaluru: ['Kannada', 'Tamil', 'Telugu'],
  hyderabad: ['Telugu', 'Hindi'],
  chennai: ['Tamil', 'Telugu'],
  kolkata: ['Bengali', 'Hindi'],
  pune: ['Marathi', 'Hindi'],
  ahmedabad: ['Gujarati', 'Hindi'],
  jaipur: ['Hindi', 'Punjabi'],
  kochi: ['Malayalam', 'Tamil'],
}
type Thing = 'taxi' | 'yellowTaxi' | 'auto' | 'kite' | 'houseboat' | 'reel'
/** Something from its streets, skies or water. */
const THINGS: Record<string, Thing[]> = {
  mumbai: ['taxi', 'auto'],
  delhi: ['kite', 'auto'],
  bengaluru: ['auto', 'kite'],
  hyderabad: ['auto', 'kite'],
  chennai: ['auto', 'kite'],
  kolkata: ['yellowTaxi', 'kite'],
  pune: ['auto', 'kite'],
  ahmedabad: ['kite', 'kite'],
  jaipur: ['kite', 'auto'],
  kochi: ['houseboat', 'auto'],
}

/** Films for the city ahead: its own languages first, then the most talked about. */
function filmsFor(city: string, films: Movie[]) {
  const speaks = SPEAKS[city] ?? ['Hindi']
  const rank = (m: Movie) => {
    const i = speaks.findIndex((l) => m.languages.includes(l))
    return i < 0 ? speaks.length : i
  }
  return [...films].sort((a, b) => rank(a) - rank(b) || b.popularity - a.popularity)
}
const small = (url: string) => url.replace(/\/t\/p\/(w\d+|original)\//, '/t/p/w185/')

const things = new Map<Thing, THREE.BufferGeometry>()
function thing(kind: Thing) {
  let g = things.get(kind)
  if (g) return g
  const k = new Kit().at(1)
  const wheel = (x: number, z: number, r = 0.07) => k.paint('#1d1b24').put(new THREE.CylinderGeometry(r, r, 0.05, 12), [x, r, z], [Math.PI / 2, 0, 0])
  if (kind === 'taxi' || kind === 'yellowTaxi') {
    // Mumbai's black-and-yellow Padmini; Kolkata's yellow Ambassador.
    const low = kind === 'taxi' ? '#1f1d26' : '#f3c21b'
    k.paint(low).block(0.8, 0.18, 0.36, 0, 0.07, 0)
    k.paint('#f3c21b').block(0.46, 0.17, 0.33, -0.04, 0.25, 0)
    k.paint('#9fc6e8').block(0.47, 0.1, 0.3, -0.04, 0.28, 0)
    k.paint('#ffe7a0', 1.6).block(0.02, 0.04, 0.26, 0.4, 0.14, 0)
    for (const x of [-0.26, 0.26]) for (const z of [-0.17, 0.17]) wheel(x, z)
  } else if (kind === 'auto') {
    // An auto-rickshaw: green body, yellow canopy, one wheel in front and two behind.
    k.paint('#2f8f4e').block(0.56, 0.2, 0.38, 0, 0.08, 0)
    k.paint('#2f8f4e').block(0.12, 0.3, 0.3, 0.24, 0.12, 0)
    k.paint('#f2c230').block(0.6, 0.05, 0.42, -0.02, 0.5, 0)
    k.paint('#f2c230').block(0.04, 0.24, 0.04, 0.26, 0.27, 0.17)
    k.paint('#f2c230').block(0.04, 0.24, 0.04, 0.26, 0.27, -0.17)
    k.paint('#1d1b24').block(0.04, 0.3, 0.38, -0.29, 0.22, 0)
    k.paint('#ffe7a0', 1.6).block(0.02, 0.05, 0.05, 0.31, 0.32, 0)
    wheel(0.3, 0, 0.06)
    for (const z of [-0.18, 0.18]) wheel(-0.18, z, 0.065)
  } else if (kind === 'kite') {
    // A paper kite, two colours, with its tail.
    const colours = ['#ff4f7b', '#ffc83d']
    for (const [i, s] of [1, -1].entries()) {
      const shape = new THREE.Shape()
      shape.moveTo(0, 0.42)
      shape.lineTo(s * 0.3, 0.05)
      shape.lineTo(0, -0.32)
      shape.lineTo(0, 0.42)
      k.paint(colours[i]).put(new THREE.ShapeGeometry(shape), [0, 0, 0])
    }
    k.paint('#7a3b2a').beam([0, 0.42, 0.01], [0, -0.32, 0.01], 0.012)
    k.beam([-0.3, 0.05, 0.01], [0.3, 0.05, 0.01], 0.01)
    k.paint('#ff8a3d')
    for (let i = 0; i < 4; i++) k.beam([Math.sin(i) * 0.04, -0.32 - i * 0.12, 0], [Math.sin(i + 1) * 0.04, -0.44 - i * 0.12, 0], 0.012)
  } else if (kind === 'houseboat') {
    // A Kerala houseboat: a long wooden hull under a thatched barrel roof.
    k.paint('#6e4423').put(new THREE.CylinderGeometry(0.16, 0.16, 1.0, 14, 1, false, Math.PI / 2, Math.PI), [0, 0.16, 0], [0, 0, Math.PI / 2], [1, 0.7, 1.2])
    k.paint('#c9a35a').put(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 14, 1, false, -Math.PI / 2, Math.PI), [0, 0.2, 0], [0, 0, Math.PI / 2], [1, 1.1, 1])
    k.paint('#ffd88a', 1.4).block(0.5, 0.06, 0.02, 0, 0.21, 0.2)
  } else {
    // A film reel.
    k.paint('#f2c14e', 0.3).put(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 32), [0, 0, 0], [Math.PI / 2, 0, 0])
    k.paint('#3a2a52')
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      k.put(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 14), [Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0], [Math.PI / 2, 0, 0])
    }
    k.put(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 12), [0, 0, 0], [Math.PI / 2, 0, 0])
  }
  g = k.done()
  g.center()
  things.set(kind, g)
  return g
}

/** What passes on one flight, and where: depth ahead of the camera, height, when it crosses, its spin. */
interface Rider {
  key: string
  kind: 'poster' | 'sign' | Thing
  film?: Movie
  deep: number
  high: number
  when: number
  size: number
  spin: number
}

function ridersFor(city: string, films: Movie[], few: boolean, id: number): Rider[] {
  const r = series(id * 97 + 13)
  const out: Rider[] = []
  const posters = filmsFor(city, films).slice(0, few ? 3 : 6)
  posters.forEach((m, i) =>
    out.push({ key: `p${i}`, kind: 'poster', film: m, deep: 4 + r() * 4.5, high: (i % 2 ? 0.9 : -0.5) + (r() - 0.5) * 0.8, when: 0.05 + (i / posters.length) * 0.5 + r() * 0.04, size: 1, spin: (r() - 0.5) * 0.5 }),
  )
  out.push({ key: 'sign', kind: 'sign', deep: 5.5, high: 0.1, when: 0.3, size: few ? 0.95 : 1.2, spin: 0 })
  const items = [...(THINGS[city] ?? ['auto']), 'reel' as Thing].slice(0, few ? 1 : 3)
  items.forEach((t, i) => out.push({ key: `t${i}`, kind: t, deep: 3.4 + r() * 2.5, high: t === 'kite' ? 1.5 + r() * 0.6 : -1.1 + r() * 0.5, when: 0.1 + i * 0.18 + r() * 0.05, size: t === 'houseboat' ? 1.5 : 1.1, spin: (r() - 0.5) * 2 }))
  return out
}

const posterTextures = new Map<string, THREE.Texture>()
function posterTexture(url: string) {
  const key = small(url)
  let t = posterTextures.get(key)
  if (!t) {
    t = new THREE.TextureLoader().setCrossOrigin('anonymous').load(key)
    t.colorSpace = THREE.SRGBColorSpace
    posterTextures.set(key, t)
  }
  return t
}

function signTexture(city: CitySummary) {
  const local = SCRIPT[city.id] ?? city.name
  return makeText(1024, 384, (c, w, h) => {
    c.fillStyle = 'rgba(255,255,255,0.82)'
    c.strokeStyle = 'rgba(255,200,61,0.95)'
    c.lineWidth = 8
    c.beginPath()
    c.roundRect(8, 8, w - 16, h - 16, 60)
    c.fill()
    c.stroke()
    c.fillStyle = '#4b22d6'
    c.font = '700 150px "Nirmala UI", "Noto Sans Devanagari", "Noto Sans", system-ui, sans-serif'
    c.fillText(local, w / 2, h * 0.43, w - 80)
    c.fillStyle = '#151a3d'
    c.font = '800 64px Sora, system-ui, sans-serif'
    c.fillText(`Next stop: ${city.name}`, w / 2, h * 0.8, w - 80)
  })
}

const spot = new THREE.Vector3()

/** One thing sailing past the camera on its way across the screen. */
function Passer({ rider, stone, sign }: { rider: Rider; stone: THREE.Material; sign: THREE.Texture | null }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const ref = useRef<THREE.Group>(null)
  const mats = useMemo(() => {
    if (rider.kind === 'poster' && rider.film) return [new THREE.MeshBasicMaterial({ map: posterTexture(rider.film.posterUrl), transparent: true, toneMapped: false, depthWrite: false }), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, toneMapped: false, depthWrite: false })]
    if (rider.kind === 'sign') return [new THREE.MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false, depthWrite: false })]
    return []
  }, [rider, sign])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    // From one side of the view to the other while the flight carries the camera past.
    const u = THREE.MathUtils.clamp((flight.p - rider.when) / 0.42, 0, 1)
    g.visible = flight.on && u > 0 && u < 1
    if (!g.visible) return
    const half = rider.deep * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const wide = half * camera.aspect * 1.35 + rider.size
    const x = flight.dir * THREE.MathUtils.lerp(-wide, wide, u)
    spot.set(x, rider.high * (rider.deep / 6), -rider.deep)
    camera.localToWorld(spot)
    g.position.copy(spot)
    g.quaternion.copy(camera.quaternion)
    const t = clock.elapsedTime
    if (rider.kind === 'poster' || rider.kind === 'sign') {
      g.rotateY(-flight.dir * (u - 0.5) * 0.7 + rider.spin * 0.3)
      g.rotateZ(rider.spin * 0.15)
      const a = Math.min(1, Math.min(u, 1 - u) * 6)
      mats.forEach((m) => (m.opacity = a))
    } else {
      g.rotateY(t * rider.spin + (rider.kind === 'kite' ? 0 : flight.dir * 0.9))
      if (rider.kind === 'kite') g.rotateZ(Math.sin(t * 2.3 + rider.spin) * 0.25)
      else g.rotateX(0.25)
    }
  })
  return (
    <group ref={ref} scale={rider.size} visible={false}>
      {rider.kind === 'poster' && (
        <>
          <mesh material={mats[1]} position-z={-0.01} renderOrder={10}>
            <planeGeometry args={[1.08, 1.6]} />
          </mesh>
          <mesh material={mats[0]} renderOrder={11}>
            <planeGeometry args={[1, 1.5]} />
          </mesh>
        </>
      )}
      {rider.kind === 'sign' && (
        <mesh material={mats[0]} renderOrder={11}>
          <planeGeometry args={[2.6, 0.975]} />
        </mesh>
      )}
      {rider.kind !== 'poster' && rider.kind !== 'sign' && <mesh geometry={thing(rider.kind)} material={stone} />}
    </group>
  )
}

/** Streaks of speed across the view while the camera is high. */
function SpeedLines({ count }: { count: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const ref = useRef<THREE.InstancedMesh>(null)
  const lines = useMemo(() => {
    const r = series(3)
    return Array.from({ length: count }, () => ({ deep: 2.5 + r() * 6, high: (r() - 0.5) * 1.6, at: r(), pace: 0.8 + r() * 0.9, long: 0.6 + r() * 1.4 }))
  }, [count])
  const own = useMemo(() => ({ mat: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), geo: new THREE.PlaneGeometry(1, 0.012) }), [])
  useEffect(() => () => Object.values(own).forEach((o) => o.dispose()), [own])
  const m = useMemo(() => ({ m: new THREE.Matrix4(), s: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  useFrame(({ clock }) => {
    const mesh = ref.current
    if (!mesh) return
    own.mat.opacity = flight.on ? flight.lift * 0.55 : 0
    mesh.visible = own.mat.opacity > 0.01
    if (!mesh.visible) return
    const t = clock.elapsedTime
    lines.forEach((l, i) => {
      const half = l.deep * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * 1.2
      const x = flight.dir * ((((l.at + t * l.pace) % 1) * 2 - 1) * half)
      spot.set(x, l.high * l.deep * 0.35, -l.deep)
      camera.localToWorld(spot)
      m.s.set(l.long, 1, 1)
      mesh.setMatrixAt(i, m.m.compose(spot, camera.quaternion, m.s))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[own.geo, own.mat, count]} frustumCulled={false} renderOrder={9} />
}

/** The route of light across the ring from the city left behind to the one ahead, with a reel racing along it. Lives inside the ring, so it turns with it. */
function Route() {
  const head = useRef<THREE.Mesh>(null)
  const [trip, setTrip] = useState(-1)
  const own = useMemo(
    () => ({
      mat: new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uHead: { value: 0 }, uFade: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; uniform float uHead, uFade;
          void main() {
            if (vUv.x > uHead) discard;
            float edge = 1.0 - abs(vUv.y - 0.5) * 2.0;
            float tail = smoothstep(uHead - 0.5, uHead, vUv.x);
            vec3 c = mix(vec3(0.49, 0.32, 1.0), vec3(1.0, 0.78, 0.24), tail) * (1.2 + tail * 1.6);
            gl_FragColor = vec4(c, smoothstep(0.0, 0.6, edge) * (0.35 + 0.65 * tail) * uFade);
            #include <colorspace_fragment>
          }`,
      }),
      comet: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 0.8), toneMapped: false }),
    }),
    [],
  )
  useEffect(() => () => Object.values(own).forEach((o) => o.dispose()), [own])
  const path = useMemo(() => {
    if (trip < 0) return null
    const n = flight.n
    const a0 = (flight.from / n) * Math.PI * 2
    const span = (flight.steps / n) * Math.PI * 2
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 64; i++) {
      const t = i / 64
      const a = a0 + span * t
      pts.push(new THREE.Vector3(Math.sin(a) * RING, 0.5 + Math.sin(t * Math.PI) * (1.2 + Math.abs(flight.steps) * 0.35), Math.cos(a) * RING))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    return { curve, geo: new THREE.TubeGeometry(curve, 96, 0.06, 6, false) }
  }, [trip])
  useEffect(() => () => path?.geo.dispose(), [path])
  const fade = useRef(0)
  useFrame((_, dt) => {
    if (flight.on && flight.id !== trip) setTrip(flight.id)
    fade.current = flight.on ? 1 : Math.max(0, fade.current - dt * 1.2)
    const h = THREE.MathUtils.clamp(flight.p * 1.12, 0, 1)
    own.mat.uniforms.uHead.value = h
    own.mat.uniforms.uFade.value = fade.current
    if (head.current && path) {
      head.current.visible = flight.on && h < 1
      path.curve.getPointAt(h, head.current.position)
      head.current.rotation.z += dt * 8
    }
  })
  if (!path || fade.current <= 0 && !flight.on) return null
  return (
    <>
      <mesh geometry={path.geo} material={own.mat} renderOrder={6} />
      <mesh ref={head} material={own.comet} renderOrder={7}>
        <torusGeometry args={[0.16, 0.05, 8, 20]} />
      </mesh>
    </>
  )
}

/** Everything that rides along on a flight. `Route` goes inside the ring; the rest moves with the camera. */
export default function Journey({ few }: { few: boolean }) {
  const [films, setFilms] = useState<Movie[]>([])
  const [trip, setTrip] = useState<{ id: number; city: CitySummary } | null>(null)
  const stone = useMemo(() => makeStone(), [])
  useEffect(() => () => stone.dispose(), [stone])
  useEffect(() => {
    let on = true
    void cinemaApi.movies().then((m) => {
      if (!on) return
      setFilms(m)
      // Ready before the first flight, so nothing pops in on the way.
      m.forEach((f) => posterTexture(f.posterUrl))
    })
    return () => {
      on = false
    }
  }, [])
  useFrame(() => {
    if (!flight.on || flight.id === trip?.id) return
    const city = stage.get().cities[flight.to]
    if (city) setTrip({ id: flight.id, city })
  })
  const riders = useMemo(() => (trip ? ridersFor(trip.city.id, films, few, trip.id) : []), [trip, films, few])
  const sign = useMemo(() => (trip ? signTexture(trip.city) : null), [trip])
  useEffect(() => () => sign?.dispose(), [sign])
  return (
    <>
      {riders.map((r) => (
        <Passer key={`${trip?.id}:${r.key}`} rider={r} stone={stone} sign={sign} />
      ))}
      <SpeedLines count={few ? 12 : 30} />
    </>
  )
}

export { Route }
