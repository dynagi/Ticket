import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SIGNALS } from '../../city/buildings'
import { signalAt, TRAFFIC, type TrafficLane } from '../../city/plan'
import { navLive } from '../../navigation/graph'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { useMats } from '../materials'
import { mat4, seededRandom, useDisposeOnUnmount } from '../utils'
import { Instances } from '../world/Instances'
import { FAR_BODIES, makeAuto, makeBus, makeCar, makeScooter, makeTaxi } from './vehicles'

type Kind = 'car' | 'taxi' | 'auto' | 'bus' | 'bike'
const KINDS: Kind[] = ['car', 'taxi', 'auto', 'bus', 'bike']
const LENGTH: Record<Kind, number> = { car: 4.2, taxi: 4.2, auto: 2.7, bus: 10.6, bike: 2 }
const TOP: Record<Kind, number> = { car: 11, taxi: 10.5, auto: 8, bus: 8.5, bike: 10 }
const PAINT = ['#e8ecf2', '#e8ecf2', '#b9c2cf', '#23262d', '#b3242f', '#1f4e9c', '#d8dde5', '#0f6d63', '#8a93a3', '#e07a2e']
const BUS_PAINT = ['#c9302c', '#1f6fb5', '#1d8a55', '#e07a2e', '#6c3bff']

interface Vehicle {
  kind: Kind
  /** Which instance of its kind it is drawn as. */
  slot: number
  s: number
  v: number
  top: number
  x: number
  z: number
  yaw: number
}

/** A lane's path, sampled every metre so a position is a table lookup. */
interface Track {
  lane: TrafficLane
  x: Float32Array
  z: Float32Array
  vehicles: Vehicle[]
}
function sample(lane: TrafficLane): Track {
  const n = Math.floor(lane.length)
  const x = new Float32Array(n + 1)
  const z = new Float32Array(n + 1)
  let i = 1
  let before = 0
  for (let s = 0; s <= n; s++) {
    const span = () => Math.hypot(lane.points[i][0] - lane.points[i - 1][0], lane.points[i][1] - lane.points[i - 1][1])
    while (before + span() < s && i < lane.points.length - 1) {
      before += span()
      i++
    }
    const [ax, az] = lane.points[i - 1]
    const [bx, bz] = lane.points[i]
    const k = Math.min(1, (s - before) / span())
    x[s] = ax + (bx - ax) * k
    z[s] = az + (bz - az) * k
  }
  return { lane, x, z, vehicles: [] }
}
const along = (list: Float32Array, s: number) => {
  const c = Math.min(list.length - 1.001, Math.max(0, s))
  const k = Math.floor(c)
  return list[k] + (list[k + 1] - list[k]) * (c - k)
}

/** Beyond this many metres a vehicle is drawn as its plain version. */
const DETAIL = 48

const GAP = 2.6
const BRAKE = 6.5

/**
 * Cars, taxis, autos and buses. Each follows the one in front, stops at red lights, never blocks a
 * junction, and waits if the visitor is standing in the road.
 */
export default function Traffic({ count }: { count: number }) {
  const { city } = useMats()
  const own = useMemo(
    () => ({
      shapes: { car: makeCar(), taxi: makeTaxi(), auto: makeAuto(), bus: makeBus(), bike: makeScooter() },
      far: { car: FAR_BODIES.car(), taxi: FAR_BODIES.taxi(), auto: FAR_BODIES.auto(), bus: FAR_BODIES.bus(), bike: FAR_BODIES.bike() },
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 }),
      lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
      beam: new THREE.MeshBasicMaterial({ map: city.lightPool.map, color: '#000', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      pool: new THREE.PlaneGeometry(2.6, 8).rotateX(-Math.PI / 2).translate(0, 0.05, 6),
    }),
    [city],
  )
  useDisposeOnUnmount({ paint: own.paint, lamp: own.lamp, beam: own.beam, pool: own.pool, ...own.shapes.car, taxi1: own.shapes.taxi.body, taxi2: own.shapes.taxi.lamps, auto1: own.shapes.auto.body, auto2: own.shapes.auto.lamps, bus1: own.shapes.bus.body, bus2: own.shapes.bus.lamps, bike1: own.shapes.bike.body, bike2: own.shapes.bike.lamps, far1: own.far.car, far2: own.far.taxi, far3: own.far.auto, far4: own.far.bus, far5: own.far.bike })

  const { tracks, totals, colors } = useMemo(() => {
    const rand = seededRandom(515)
    const tracks = TRAFFIC.map(sample)
    const totals: Record<Kind, number> = { car: 0, taxi: 0, auto: 0, bus: 0, bike: 0 }
    const colors: Record<Kind, string[]> = { car: [], taxi: [], auto: [], bus: [], bike: [] }
    const all = tracks.reduce((s, t) => s + t.lane.length, 0)
    for (const t of tracks) {
      const n = Math.max(2, Math.round((count * t.lane.length) / all))
      // Evenly spread with a little disorder, so nobody starts on top of anybody.
      const space = t.lane.length / n
      for (let k = 0; k < n; k++) {
        const r = rand()
        const kind: Kind = r < 0.42 ? 'car' : r < 0.58 ? 'taxi' : r < 0.74 ? 'auto' : r < 0.9 ? 'bike' : 'bus'
        colors[kind].push(kind === 'car' || kind === 'bike' ? PAINT[Math.floor(rand() * PAINT.length)] : kind === 'bus' ? BUS_PAINT[Math.floor(rand() * BUS_PAINT.length)] : '#ffffff')
        t.vehicles.push({ kind, slot: totals[kind]++, s: (k + 0.2 + rand() * 0.4) * space, v: 6, top: TOP[kind] * (0.85 + rand() * 0.3), x: 0, z: 0, yaw: 0 })
      }
    }
    return { tracks, totals, colors }
  }, [count])

  const refs = useRef<Record<string, THREE.InstancedMesh | null>>({})
  const paints = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, colors[k].map((c) => new THREE.Color(c))])) as Record<Kind, THREE.Color[]>, [colors])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), one: new THREE.Vector3(1, 1, 1), used: {} as Record<string, number>, up: new THREE.Vector3(0, 1, 0) }), [])

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    const time = clock.elapsedTime
    const cx = camera.position.x
    const cz = camera.position.z
    const cy = camera.position.y
    const { used } = tmp
    for (const k of KINDS) used[`${k}-body`] = used[`${k}-far`] = 0
    const lights = { avenue: signalAt('avenue', time), cross: signalAt('cross', time) }

    for (const t of tracks) {
      const { lane, vehicles } = t
      const light = lights[lane.group]
      for (let i = 0; i < vehicles.length; i++) {
        const a = vehicles[i]
        const lead = vehicles[(i + 1) % vehicles.length]
        const half = LENGTH[a.kind] / 2
        let room = lead.s - a.s
        if (room <= 0) room += lane.length
        room -= half + LENGTH[lead.kind] / 2 + GAP
        let leadV = lead.v

        // Red light, or no space to clear the junction beyond it.
        for (const stop of lane.stops) {
          const ahead = stop - a.s - half
          if (ahead < -0.6) continue
          if (ahead < 45) {
            const needed = (a.v * a.v) / (2 * BRAKE)
            const jammed = lead.s > stop && lead.s - stop < 24 + LENGTH[lead.kind] && lead.v < 2.5
            if ((light === 'stop' || (light === 'slow' && ahead > needed) || jammed) && ahead < room) {
              room = Math.max(0, ahead)
              leadV = 0
            }
          }
          break
        }
        // Someone in the road.
        if (navLive.street) {
          const dx = cx - a.x
          const dz = cz - a.z
          const fx = Math.sin(a.yaw)
          const fz = Math.cos(a.yaw)
          const ahead = dx * fx + dz * fz - half
          if (ahead > -half && ahead < 22 && Math.abs(dx * fz - dz * fx) < 1.9) {
            const gap = Math.max(0, ahead - 2.4)
            if (gap < room) {
              room = gap
              leadV = 0
            }
          }
        }
        // Intelligent-driver model: speed up to the limit, ease off behind whatever is ahead.
        const want = 1 + Math.max(0, a.v * 0.9 + (a.v * (a.v - leadV)) / 6.5)
        const pull = 2.4 * (1 - (a.v / a.top) ** 4 - (want / Math.max(room + 0.8, 0.1)) ** 2)
        a.v = room < 0.15 ? 0 : Math.max(0, a.v + Math.max(-9, pull) * dt)
        a.s += a.v * dt
        if (a.s >= lane.length) a.s -= lane.length

        a.x = along(t.x, a.s)
        a.z = along(t.z, a.s)
        const reach = half * 0.7
        a.yaw = Math.atan2(along(t.x, a.s + reach) - along(t.x, a.s - reach), along(t.z, a.s + reach) - along(t.z, a.s - reach))
        tmp.m.compose(tmp.p.set(a.x, 0.02, a.z), tmp.q.setFromAxisAngle(tmp.up, a.yaw), tmp.one)
        const name = Math.hypot(a.x - cx, a.z - cz, cy) < DETAIL ? `${a.kind}-body` : `${a.kind}-far`
        const mesh = refs.current[name]
        if (mesh) {
          mesh.setMatrixAt(used[name], tmp.m)
          mesh.setColorAt(used[name]++, paints[a.kind][a.slot])
        }
        refs.current[`${a.kind}-lamps`]?.setMatrixAt(a.slot, tmp.m)
        refs.current[`${a.kind}-pool`]?.setMatrixAt(a.slot, tmp.m)
      }
    }
    for (const [name, mesh] of Object.entries(refs.current)) {
      if (!mesh) continue
      mesh.instanceMatrix.needsUpdate = true
      if (name in used) {
        mesh.count = used[name]
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    }
    own.lamp.color.setScalar(0.7 + dayLive.glow * 2.4)
    own.beam.color.set('#ffe2b4').multiplyScalar(dayLive.glow * 0.3)
  })

  return (
    <group>
      {KINDS.map((k) =>
        (['body', 'far', 'lamps', 'pool'] as const).map((part) => (
          <instancedMesh
            key={`${k}-${part}-${totals[k]}`}
            ref={(mesh) => {
              refs.current[`${k}-${part}`] = mesh
              // Made before the first draw, so the material is built with colours.
              if (mesh && (part === 'body' || part === 'far') && !mesh.instanceColor) paints[k].forEach((c, i) => mesh.setColorAt(i, c))
            }}
            args={[part === 'pool' ? own.pool : part === 'far' ? own.far[k] : own.shapes[k][part], part === 'body' || part === 'far' ? own.paint : part === 'lamps' ? own.lamp : own.beam, totals[k]]}
            castShadow={part === 'body' || part === 'far'}
            frustumCulled={false}
            raycast={() => undefined}
          />
        )),
      )}
      <Signals />
    </group>
  )
}

const RED = new THREE.Color(3, 0.25, 0.18)
const AMBER = new THREE.Color(3, 1.6, 0.2)
const GREEN = new THREE.Color(0.2, 2.6, 1)
const OFF = new THREE.Color('#14181f')

/** Traffic lights at every junction, all on the same clock the traffic obeys. */
function Signals() {
  const { city } = useMats()
  const own = useMemo(
    () => ({
      post: new THREE.CylinderGeometry(0.07, 0.1, 3.6, 8).translate(0, 1.8, 0),
      box: new THREE.BoxGeometry(0.42, 1.2, 0.32).translate(0, 4.1, 0),
      lamp: new THREE.CircleGeometry(0.15, 14),
      mat: new THREE.MeshBasicMaterial(),
    }),
    [],
  )
  useDisposeOnUnmount(own)
  const { base, lamps, colors } = useMemo(() => {
    const base = SIGNALS.map((s) => mat4(s.position, s.rotationY))
    const lamps = base.flatMap((b) => [0.36, 0, -0.36].map((y) => b.clone().multiply(mat4([0, 4.1 + y, 0.17]))))
    return { base, lamps, colors: lamps.map(() => '#14181f') }
  }, [])
  const heads = useRef<THREE.Group>(null)
  const last = useRef('')
  useFrame(({ clock }) => {
    const a = signalAt('avenue', clock.elapsedTime)
    const c = signalAt('cross', clock.elapsedTime)
    const key = `${a}${c}`
    const mesh = heads.current?.children[0] as THREE.InstancedMesh | undefined
    if (key === last.current || !mesh) return
    last.current = key
    SIGNALS.forEach((s, i) => {
      const now = s.group === 'avenue' ? a : c
      mesh.setColorAt(i * 3, now === 'stop' ? RED : OFF)
      mesh.setColorAt(i * 3 + 1, now === 'slow' ? AMBER : OFF)
      mesh.setColorAt(i * 3 + 2, now === 'go' ? GREEN : OFF)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return (
    <group>
      <Instances geometry={own.post} material={city.steel} matrices={base} shadows={false} />
      <Instances geometry={own.box} material={city.black} matrices={base} shadows={false} />
      <group ref={heads}>
        <Instances geometry={own.lamp} material={own.mat} matrices={lamps} colors={colors} shadows={false} />
      </group>
    </group>
  )
}
