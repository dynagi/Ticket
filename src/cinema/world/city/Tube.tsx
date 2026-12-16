import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { cinemaApi } from '../../../data/cinema/cinemaApi'
import type { Movie } from '../../../data/cinema/types'
import { stage } from '../stage'
import { ease, IN, OUT, ride, type TubePath, wallPoint } from './flight'
import { series } from './kit'
import { makeStone } from './Monument'
import { posterTexture, type Rider, ridersFor, signTexture, thing } from './riders'

// The tube between cities: a glass pipe of light that leaves from beside one island, loops and
// corkscrews through the sky, and comes back in beside the next. Lightning crawls along its walls,
// rings of light rush past, and the city ahead rides on the walls: its films, its name, its streets.

const RADIUS = 3
const SAMPLES = 240
const UP = new THREE.Vector3(0, 1, 0)

const orbitTangent = (a: number, dir: number, tilt: number) => new THREE.Vector3(Math.cos(a) * dir, tilt, -Math.sin(a) * dir).normalize()

/**
 * A new tube from beside the island, seen from orbit angle `a`, round the sky in direction `dir`.
 * `r` is the camera's orbit radius and `h` its height. Returns the tube and the orbit angle it comes back at.
 */
export function makeTube(a: number, dir: 1 | -1, steps: number, r: number, h: number, seed: number) {
  const rand = series(seed)
  const far = Math.abs(steps)
  const near = r * 0.62
  const y0 = h * 0.75
  const a0 = a + dir * 0.35
  const span = Math.min(Math.PI * 2 - 0.9, Math.PI * (1 + 0.22 * (far - 1)))
  const a1 = a0 + dir * span
  const at = (ang: number, rad: number, y: number) => new THREE.Vector3(Math.sin(ang) * rad, y, Math.cos(ang) * rad)
  const start = at(a0, near, y0)
  const end = at(a1, near, y0)
  const tA = orbitTangent(a0, dir, 0.25)
  const tB = orbitTangent(a1, dir, -0.25)
  const phase = rand() * Math.PI * 2
  const pts = [start, start.clone().addScaledVector(tA, 3)]
  const n = 22 + far * 4
  for (let i = 2; i < n - 1; i++) {
    const s = i / n
    const bulge = Math.sin(Math.PI * s)
    // A corkscrew through the middle of the ride.
    const twist = Math.sin(Math.PI * THREE.MathUtils.clamp((s - 0.32) / 0.36, 0, 1))
    // One wide coil (two for a city across the map), loose enough that the tube never meets itself.
    const w = THREE.MathUtils.clamp((s - 0.32) / 0.36, 0, 1) * Math.PI * 2 * (far > 2 ? 2 : 1)
    pts.push(
      at(
        a0 + dir * span * s,
        near + bulge * (9 + far) + Math.sin(s * Math.PI * 3 + phase) * 1.8 + twist * 4.5 * Math.cos(w),
        y0 + bulge * 6 + Math.sin(s * Math.PI * 4 + phase * 2) * 2 * (1 - twist) + twist * 4.5 * Math.sin(w),
      ),
    )
  }
  pts.push(end.clone().addScaledVector(tB, -3), end)
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  // A frame along the tube that does not flip: sideways is always level where it can be.
  const path: TubePath = { curve, length: curve.getLength(), at: [], along: [], side: [], lift: [] }
  for (let i = 0; i <= SAMPLES; i++) {
    const u = i / SAMPLES
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    const side = new THREE.Vector3().crossVectors(t, UP)
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    side.normalize()
    path.at.push(p)
    path.along.push(t)
    path.side.push(side)
    path.lift.push(new THREE.Vector3().crossVectors(side, t).normalize())
  }
  return { path, back: a1 + dir * 0.35, exit: tB }
}

const onWall = wallPoint

function makeGlass() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uLen: { value: 50 }, uOpen: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        vV = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      uniform float uTime, uLen, uOpen;
      void main() {
        float along = vUv.x * uLen;
        float a = vUv.y * 6.2832;
        // Thin rings of light every few metres: they rush past and give the speed.
        float ring = pow(clamp(1.0 - abs(fract(along / 4.0) - 0.5) * 2.0, 0.0, 1.0), 40.0);
        // Veins of electricity crawling round the wall, flickering on and off in sections.
        float n = sin(a * 2.0 + along * 0.35 + sin(along * 0.9 + uTime * 7.0) * 1.6 + uTime * 4.0);
        float vein = 1.0 - smoothstep(0.0, 0.035, abs(n));
        float flick = step(0.62, fract(sin(floor(uTime * 14.0) + floor(along / 6.0) * 7.13) * 43758.5));
        float edge = clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
        float fres = edge * edge;
        // A deep violet vacuum, so the lightning stands out bright against it.
        vec3 deep = mix(vec3(0.02, 0.008, 0.11), vec3(0.09, 0.01, 0.13), 0.5 + 0.5 * sin(a + along * 0.12));
        vec3 c = mix(deep, vec3(0.3, 0.18, 0.85), fres) + vec3(0.45, 0.85, 1.0) * ring * 1.5 + vec3(0.85, 0.7, 1.0) * vein * flick * 1.5;
        float alpha = (0.9 + fres * 0.1 + ring * 0.1 + vein * flick * 0.1) * uOpen;
        gl_FragColor = vec4(c, clamp(alpha, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  })
}

/** Bolts of lightning along the wall ahead of the camera, redrawn many times a second. */
function Lightning({ path, count }: { path: TubePath; count: number }) {
  const size = useThree((s) => s.size)
  const PER = 9
  const own = useMemo(() => {
    const mat = new LineMaterial({ linewidth: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    mat.color.setRGB(1.25, 1.45, 2.3)
    mat.toneMapped = false
    const geo = new LineSegmentsGeometry()
    const line = new LineSegments2(geo, mat)
    line.frustumCulled = false
    line.renderOrder = 8
    return { mat, geo, line, buf: new Float32Array(count * PER * 6) }
  }, [count])
  useEffect(() => () => (own.geo.dispose(), own.mat.dispose()), [own])
  useEffect(() => void own.mat.resolution.set(size.width, size.height), [own, size])
  const bolts = useMemo(() => Array.from({ length: count }, () => ({ u: -1, angle: 0, len: 0 })), [count])
  const next = useRef(0)
  const a = useMemo(() => new THREE.Vector3(), [])
  const b = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    const live = ride.phase === 'out' || ride.phase === 'tube'
    own.line.visible = live
    if (!live || clock.elapsedTime < next.current) return
    next.current = clock.elapsedTime + 0.06
    const here = ride.phase === 'tube' ? ride.u : 0
    const buf = own.buf
    bolts.forEach((bolt, k) => {
      if (bolt.u < here || Math.random() < 0.3) {
        bolt.u = here + 0.015 + Math.random() * 0.17
        bolt.angle = Math.random() * Math.PI * 2
        bolt.len = (2 + Math.random() * 5) / path.length
      }
      const on = Math.random() > 0.25
      let ang = bolt.angle
      onWall(path, bolt.u, ang, RADIUS * 0.94, a)
      for (let j = 0; j < PER; j++) {
        ang += (Math.random() - 0.5) * 0.55
        onWall(path, bolt.u + (bolt.len * (j + 1)) / PER, ang, RADIUS * (0.86 + Math.random() * 0.1), b)
        const o = (k * PER + j) * 6
        if (on) buf.set([a.x, a.y, a.z, b.x, b.y, b.z], o)
        else buf.set([a.x, a.y, a.z, a.x, a.y, a.z], o)
        a.copy(b)
      }
    })
    own.geo.setPositions(buf)
    own.mat.opacity = 0.65 + Math.random() * 0.35
  })
  return <primitive object={own.line} />
}

/** One rider fixed to the tube wall, turned to face the camera coming down the tube. */
function OnWall({ rider, path, stone, sign, open }: { rider: Rider; path: TubePath; stone: THREE.Material; sign: THREE.Texture | null; open: { current: number } }) {
  const ref = useRef<THREE.Group>(null)
  const mats = useMemo(() => {
    if (rider.kind === 'poster' && rider.film) return [new THREE.MeshBasicMaterial({ map: posterTexture(rider.film.posterUrl), transparent: true, toneMapped: false, depthWrite: false }), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, toneMapped: false, depthWrite: false })]
    if (rider.kind === 'sign') return [new THREE.MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false, depthWrite: false })]
    return []
  }, [rider, sign])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useEffect(() => {
    const g = ref.current
    if (!g) return
    const i = Math.round(rider.u * SAMPLES)
    onWall(path, rider.u, rider.angle, rider.off, g.position)
    // Feet on the wall, face back up the tube.
    g.up.copy(path.side[i]).multiplyScalar(-Math.cos(rider.angle)).addScaledVector(path.lift[i], -Math.sin(rider.angle)).normalize()
    g.lookAt(new THREE.Vector3().copy(path.at[i]).addScaledVector(path.along[i], -6))
  }, [rider, path])
  const spin = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    mats.forEach((m) => (m.opacity = open.current))
    if (spin.current && rider.spin) spin.current.rotation.y += dt * rider.spin
  })
  return (
    <group ref={ref} scale={rider.size}>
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
      {rider.kind !== 'poster' && rider.kind !== 'sign' && (
        <group ref={spin}>
          <mesh geometry={thing(rider.kind)} material={stone} />
        </group>
      )}
    </group>
  )
}

/** A ring of gold round each mouth of the tube. */
function Mouth({ path, end }: { path: TubePath; end: boolean }) {
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), path.along[end ? SAMPLES : 0]), [path, end])
  return (
    <mesh position={path.at[end ? SAMPLES : 0]} quaternion={q} renderOrder={7}>
      <torusGeometry args={[RADIUS + 0.05, 0.11, 10, 48]} />
      <meshBasicMaterial color={new THREE.Color(3, 2.3, 0.9)} toneMapped={false} />
    </mesh>
  )
}

/** The tube for the ride now, with everything in it. */
export default function Tube({ few }: { few: boolean }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const [trip, setTrip] = useState<{ id: number; path: TubePath } | null>(null)
  const [city, setCity] = useState(-1)
  const [films, setFilms] = useState<Movie[]>([])
  const glass = useMemo(() => makeGlass(), [])
  const stone = useMemo(() => makeStone(), [])
  const flash = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }), [])
  useEffect(() => () => (glass.dispose(), stone.dispose(), flash.dispose()), [glass, stone, flash])
  useEffect(() => {
    let on = true
    void cinemaApi.movies().then((m) => {
      if (!on) return
      setFilms(m)
      // Ready before the first ride, so nothing pops in on the way.
      m.forEach((f) => posterTexture(f.posterUrl))
    })
    return () => {
      on = false
    }
  }, [])
  const geo = useMemo(() => (trip ? new THREE.TubeGeometry(trip.path.curve, 420, RADIUS, 22, false) : null), [trip])
  useEffect(() => () => geo?.dispose(), [geo])
  const target = stage.get().cities[city]
  const riders = useMemo(() => (trip && target ? ridersFor(target.id, films, few, trip.id) : []), [trip, target, films, few])
  // Tell the camera where to pause: in front of each thing marked as a stop.
  useEffect(() => {
    if (!trip) return
    // On a tall narrow screen, stand further back so the whole sign fits across.
    const tall = size.height > size.width
    const back = (r: Rider) => (r.kind === 'sign' ? (tall ? 6.2 : 3.4) : r.kind === 'poster' ? (tall ? 3.8 : 3.2) : 2.4)
    ride.stops = riders.filter((r) => r.stop).map((r) => ({ u: r.u, angle: r.angle, off: r.off, back: back(r) }))
    ride.stopsFor = trip.id
  }, [riders, trip, size])
  const sign = useMemo(() => (target ? signTexture(target) : null), [target])
  useEffect(() => () => sign?.dispose(), [sign])
  const group = useRef<THREE.Group>(null)
  const veil = useRef<THREE.Mesh>(null)
  const open = useRef(0)
  const fwd = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }) => {
    if (ride.tube && ride.id !== trip?.id) setTrip({ id: ride.id, path: ride.tube })
    if (ride.phase !== 'idle' && ride.to !== city) setCity(ride.to)
    const { phase, t } = ride
    // Opens as the camera turns towards it; fades once the camera is out the other end.
    open.current = phase === 'out' ? ease(0, OUT * 0.6, t) : phase === 'tube' ? 1 : phase === 'in' ? 1 - ease(0, IN * 0.7, t) : 0
    if (group.current) group.current.visible = open.current > 0.001
    glass.uniforms.uOpen.value = open.current
    glass.uniforms.uTime.value = clock.elapsedTime
    if (trip) glass.uniforms.uLen.value = trip.path.length
    // A flash of light going in, and a bigger one bursting out.
    const f = phase === 'out' ? ease(OUT * 0.75, OUT, t) * 0.55 : phase === 'tube' ? Math.max(0.55 * (1 - ease(0, 0.18, t)), ease(ride.time - 0.12, ride.time, t) * 0.85) : phase === 'in' ? 0.85 * (1 - ease(0, 0.35, t)) : 0
    flash.opacity = f
    const v = veil.current
    if (v) {
      v.visible = f > 0.01
      camera.getWorldDirection(fwd)
      v.position.copy(camera.position).addScaledVector(fwd, 0.3)
      v.quaternion.copy(camera.quaternion)
    }
  })

  return (
    <>
      <mesh ref={veil} material={flash} renderOrder={100} visible={false} frustumCulled={false}>
        <planeGeometry args={[4, 4]} />
      </mesh>
      {trip && geo && (
        <group ref={group} visible={false}>
          <mesh geometry={geo} material={glass} renderOrder={5} frustumCulled={false} />
          <Mouth path={trip.path} end={false} />
          <Mouth path={trip.path} end />
          <Lightning path={trip.path} count={few ? 6 : 11} />
          {riders.map((r) => (
            <OnWall key={`${trip.id}:${city}:${r.key}`} rider={r} path={trip.path} stone={stone} sign={sign} open={open} />
          ))}
        </group>
      )}
    </>
  )
}
