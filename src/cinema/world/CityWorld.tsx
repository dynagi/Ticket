import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { seeded } from '../../data/cinema/random'
import type { CitySummary } from '../../data/cinema/types'
import { Fireworks, fx, Lanterns, Searchlights } from './city/fx'
import { flight, flightTime, liftAt, RING, stepsBetween } from './city/flight'
import Journey, { Route } from './city/Journey'
import Monument, { makeStone } from './city/Monument'
import { flat, Floor, makeBeam, makeText, Motes, Ready, Sky, StageCamera, useCleanScene, useDragTurn, useOwn, useWide } from './parts'
import { makeSolid } from './solid'
import { acts, stage, useStage } from './stage'

/** Seconds a monument takes to assemble itself. */
const BUILD = 1.9
const SHOW_COLOURS = ['#ff5fa2', '#ffc83d', '#7c5cff', '#3ee6d2', '#ff8a3d']

/** Each city has its own evening: overhead colour, horizon colour and the light in between. */
const SKIES: Record<string, [string, string, string]> = {
  mumbai: ['#8f7bff', '#ffe3d1', '#ffd3b8'],
  delhi: ['#9a86ff', '#ffeecf', '#ffe1a8'],
  bengaluru: ['#8a8bff', '#e0f5e8', '#c9f0d8'],
  hyderabad: ['#8c6bff', '#fde0ef', '#f9c9e4'],
  chennai: ['#7f86ff', '#d9f1ff', '#bfe6ff'],
  kolkata: ['#927dff', '#fff0c4', '#ffe39b'],
  pune: ['#8b7bff', '#e9e0ff', '#dccfff'],
  ahmedabad: ['#9c82ff', '#ffe6da', '#ffd2bd'],
  jaipur: ['#a07bff', '#ffd9e0', '#ffc2cf'],
  kochi: ['#7d90ff', '#d5f6f0', '#b6efe4'],
}
const PLAIN: [string, string, string] = ['#8b7bff', '#eee7ff', '#ffffff']

function Island({ city, index, total, own }: { city: CitySummary; index: number; total: number; own: ReturnType<typeof useKit> }) {
  const group = useRef<THREE.Group>(null)
  const towers = useRef<THREE.InstancedMesh>(null)
  const lift = useRef(0)
  const over = useRef(false)
  const stone = useMemo(() => makeStone(), [])
  useEffect(() => () => stone.dispose(), [stone])
  // On arrival every monument assembles itself, one after another round the ring; later, whichever comes to the front builds again.
  const build = useRef(own.still ? 1 : -0.35 - index * 0.12)
  const wasFront = useRef(false)
  const sparked = useRef(true)
  const spot = useMemo(() => new THREE.Vector3(), [])
  const angle = (index / total) * Math.PI * 2
  const label = useMemo(
    () =>
      makeText(512, 128, (c) => {
        c.fillStyle = '#ffffff'
        c.beginPath()
        c.roundRect(6, 6, 500, 116, 58)
        c.fill()
        c.fillStyle = '#151a3d'
        c.font = '800 62px Sora, system-ui, sans-serif'
        c.fillText(city.name, 256, 68, 440)
      }),
    [city.name],
  )
  useEffect(() => () => label.dispose(), [label])

  const matrices = useMemo(() => {
    const rand = seeded(`island:${city.id}`)
    // A low city behind the monument, so the monument stands out.
    return Array.from({ length: 14 }, (_, i) => {
      const a = Math.PI * (1.04 + (i / 13) * 0.92)
      const r = 1.8 + rand() * 0.5
      const h = 0.35 + rand() * rand() * 1.5
      const w = 0.26 + rand() * 0.26
      return new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r * 0.75 - 0.35), new THREE.Quaternion(), new THREE.Vector3(w, h, w))
    })
  }, [city.id])
  useLayoutEffect(() => {
    const m = towers.current
    if (!m) return
    matrices.forEach((x, i) => m.setMatrixAt(i, x))
    m.instanceMatrix.needsUpdate = true
  }, [matrices])

  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g) return
    const { cityAt, cities } = stage.get()
    const front = cities[cityAt]?.id === city.id
    lift.current += ((front ? 1 : over.current ? 0.55 : 0) - lift.current) * Math.min(1, dt * 5)
    const l = lift.current
    g.position.y = 0.35 + l * 0.35 + (own.still ? 0 : Math.sin(clock.elapsedTime * 0.8 + index * 1.9) * 0.07)
    g.scale.setScalar(0.82 + l * 0.36)
    if (front && !wasFront.current && !own.still) {
      build.current = Math.min(build.current, 0)
      sparked.current = false
    }
    wasFront.current = front
    // While the camera is still on its way, the monument ahead waits to build until it is in sight.
    const waiting = front && flight.on && flight.p < 0.72
    build.current = own.still ? 1 : waiting ? Math.min(build.current, 0) : Math.min(1, build.current + dt / BUILD)
    const u = stone.uniforms
    u.uBuild.value = Math.max(0, build.current)
    u.uTime.value = own.still ? 0 : clock.elapsedTime
    // The light show plays over the monument in front once it stands complete.
    u.uShow.value += ((front && build.current >= 1 && !own.still ? 1 : 0) - u.uShow.value) * Math.min(1, dt * 1.5)
    u.uHover.value += ((over.current ? 1 : 0) - u.uHover.value) * Math.min(1, dt * 6)
    // Sparks as the last pieces lock into place.
    if (!sparked.current && build.current > 0.86) {
      sparked.current = true
      g.getWorldPosition(spot)
      spot.y += 1.6
      fx.burst(spot, '#ffd36b', 1.3)
    }
  })

  return (
    <group rotation-y={angle}>
      <group
        ref={group}
        position={[0, 0, RING]}
        onPointerOver={(e) => {
          e.stopPropagation()
          over.current = true
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          over.current = false
          document.body.style.cursor = ''
        }}
        onClick={(e) => {
          if (e.delta > 6) return
          e.stopPropagation()
          acts.pick(city.id)
        }}
      >
        <mesh position-y={-0.16} material={own.plate}>
          <cylinderGeometry args={[2.5, 2.2, 0.32, 48]} />
        </mesh>
        <mesh position-y={0.01} rotation-x={Math.PI / 2} material={own.gold}>
          <torusGeometry args={[2.44, 0.035, 8, 72]} />
        </mesh>
        <group position={[0, 0, 0.25]}>
          <Monument kind={city.landmark} material={stone} still={own.still} />
        </group>
        <instancedMesh ref={towers} args={[undefined, undefined, matrices.length]} material={own.tower} frustumCulled={false}>
          <boxGeometry />
        </instancedMesh>
        <sprite position={[0, -0.5, 2.6]} scale={[2.2, 0.55, 1]}>
          <spriteMaterial map={label} transparent toneMapped={false} />
        </sprite>
        {/* Shadow under the floating plate */}
        <mesh position-y={-0.95} rotation-x={-Math.PI / 2} material={own.shade} renderOrder={-3}>
          <circleGeometry args={[2.6, 32]} />
        </mesh>
      </group>
    </group>
  )
}

function useKit(still: boolean) {
  const own = useOwn(() => ({
    plate: makeSolid('#cdbcff', '#ffffff', { tall: 0.9 }),
    tower: makeSolid('#c7b6ff', '#f5f1ff', { tall: 3, windows: 0.4 }),
    gold: flat('#ffc83d'),
    shade: flat('#4b22d6', 0.12),
    beam: makeBeam('#ffffff', 0.5),
    holo: flat('#a98bff', 0.2),
  }))
  return { ...own, still }
}

/** The globe of light in the middle of the ring. */
function Heart({ own }: { own: ReturnType<typeof useKit> }) {
  const a = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (a.current && !own.still) a.current.rotation.y += dt * 0.25
  })
  const wire = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7c52ff', wireframe: true, transparent: true, opacity: 0.35, toneMapped: false }), [])
  useEffect(() => () => wire.dispose(), [wire])
  return (
    <group position={[0, 2.7, 0]} scale={0.86}>
      <group ref={a}>
        <mesh material={wire}>
          <icosahedronGeometry args={[2.5, 3]} />
        </mesh>
        {[0.3, -0.5, 1.2].map((t, i) => (
          <mesh key={t} rotation={[Math.PI / 2 + t, t * 2, 0]} material={i === 1 ? own.gold : own.holo}>
            <torusGeometry args={[3 + i * 0.35, 0.03, 6, 90]} />
          </mesh>
        ))}
      </group>
      <mesh position-y={-1.2} material={own.beam}>
        <cylinderGeometry args={[2.6, 0.9, 4.6, 40, 1, true]} />
      </mesh>
    </group>
  )
}

/** Choose a city: floating islands, each with its landmark, turning around a globe of light. */
export default function CityWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const all = useStage((s) => s.cities)
  const at = useStage((s) => s.cityAt)
  const leaving = useStage((s) => s.leaving)
  const own = useKit(still)
  const ring = useRef<THREE.Group>(null)
  const turn = useRef<number | null>(null)
  const drag = useDragTurn(170)
  const wide = useWide()
  const city = all[at]
  const [top, low, glow] = SKIES[city?.id ?? ''] ?? PLAIN
  useCleanScene('#eee7ff')

  // A new city in front: fireworks over it once its monument stands.
  const shownAt = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => {
    if (still || !all.length) return
    const first = shownAt.current === null
    const steps = first ? 0 : stepsBetween(shownAt.current ?? at, at, all.length)
    shownAt.current = at
    const r = seeded(`show:${at}:${Date.now()}`)
    const shots = first ? 5 : 3
    timers.current.push(
      ...Array.from({ length: shots }, (_, i) =>
        window.setTimeout(
          // Out to either side of the heading, over the islands beside the one in front.
          () => fx.burst(new THREE.Vector3((i % 2 ? 1 : -1) * (3.6 + r() * 3.2), 4.6 + r() * 1.8, RING - 4 - r() * 3), SHOW_COLOURS[Math.floor(r() * SHOW_COLOURS.length)], 2.0 + r() * 0.8),
          (first ? 2600 : (flightTime(steps) * 0.7 + BUILD) * 1000) + i * 380,
        ),
      ),
    )
  }, [at, all.length, still])
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])

  // A journey from the city in front to the one chosen: where the ring started, how far it turns.
  const trip = useRef({ at: -1, start: 0, gap: 0, time: 1, carry: 0 })
  useEffect(
    () => () => {
      flight.on = false
      flight.p = 0
      flight.lift = 0
    },
    [],
  )

  useFrame((_, dt) => {
    const g = ring.current
    const n = all.length
    if (!g || !n) return
    const idx = stage.get().cityAt
    const goal = -((idx + drag.current) / n) * Math.PI * 2
    if (turn.current === null) turn.current = goal
    const j = trip.current
    if (j.at !== idx) {
      const first = j.at < 0
      j.at = idx
      const aim = -(idx / n) * Math.PI * 2
      const gap = Math.atan2(Math.sin(aim - turn.current), Math.cos(aim - turn.current))
      // The island nearest the front right now: the route starts there, even mid-flight.
      const near = ((Math.round((-turn.current / (Math.PI * 2)) * n) % n) + n) % n
      const steps = stepsBetween(near, idx, n)
      if (!first && !still && Math.abs(gap) > 0.02) {
        j.start = turn.current
        j.gap = gap
        j.time = flightTime(steps || Math.sign(gap))
        j.carry = flight.on ? flight.lift : 0
        Object.assign(flight, { on: true, id: flight.id + 1, p: 0, dir: gap > 0 ? 1 : -1, from: near, to: idx, steps: steps || Math.sign(gap), n })
      }
    }
    if (flight.on) {
      flight.p = Math.min(1, flight.p + dt / j.time)
      const p = flight.p
      // Lift off, sweep round, settle: the turn happens in the middle of the flight.
      const q = THREE.MathUtils.clamp((p - 0.12) / 0.76, 0, 1)
      turn.current = j.start + j.gap * q * q * q * (q * (q * 6 - 15) + 10)
      flight.lift = Math.max(liftAt(p), j.carry * (1 - THREE.MathUtils.smoothstep(p, 0.5, 1)))
      if (p >= 1) {
        flight.on = false
        flight.lift = 0
      }
    } else {
      // The short way round.
      const gap = Math.atan2(Math.sin(goal - turn.current), Math.cos(goal - turn.current))
      turn.current += gap * (still ? 1 : Math.min(1, dt * 4.5))
    }
    g.rotation.y = turn.current
  })

  return (
    <>
      <StageCamera
        still={still}
        from={[0, 7, 12]}
        speed={leaving ? 4 : 2.6}
        shot={() => {
          if (stage.get().leaving) return { pos: [0, 2.1, 13.2], look: [0, 1.7, 7.5], fov: 48 }
          const s = wide ? { pos: [0, 4.2, 20.5], look: [0, 1.5, 4], fov: 42, shift: [0, 0.04] } : { pos: [0, 4.8, 25], look: [0, 1.4, 4], fov: 52, shift: [0, 0.07] }
          // In flight: up and back, leaning into the turn, the view widening with the speed.
          const l = flight.lift
          return {
            pos: [s.pos[0] - flight.dir * l * 1.5, s.pos[1] + l * 4.4, s.pos[2] + l * 3.5],
            look: [s.look[0], s.look[1] - l * 0.6, s.look[2] - l * 1.5],
            fov: s.fov + l * 9,
            shift: s.shift as [number, number],
          }
        }}
      />
      <Sky top={top} low={low} glow={glow} still={still} />
      <Floor far={low} near="#ece4ff" rings still={still} />
      <Motes count={desktop ? 150 : 60} spread={[34, 11, 30]} color="#ffffff" size={1.3} still={still} />
      <Searchlights still={still} few={!desktop} />
      <Lanterns count={desktop ? 34 : 14} still={still} />
      <Heart own={own} />
      <Fireworks still={still} few={!desktop} />
      <group ref={ring}>
        {all.map((c, i) => (
          <Island key={c.id} city={c} index={i} total={all.length} own={own} />
        ))}
        {!still && <Route />}
      </group>
      {!still && <Journey few={!desktop} />}
      {all.length > 0 && <Ready />}
    </>
  )
}
