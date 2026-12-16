import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { seeded } from '../../data/cinema/random'
import type { CitySummary } from '../../data/cinema/types'
import Backdrop from './city/Backdrop'
import { ease, frameAt, IN, OUT, ride, type Stop, stepsBetween, type TubePath, tubeTime, wallPoint } from './city/flight'
import { Fireworks, fx, Lanterns, Searchlights } from './city/fx'
import Monument, { makeStone } from './city/Monument'
import Tube, { makeTube } from './city/Tube'
import { flat, Floor, Motes, Ready, Sky, useCleanScene, useOwn, useWide } from './parts'
import { makeSolid } from './solid'
import { acts, stage, useStage } from './stage'

/** Seconds a monument takes to assemble itself. */
const BUILD = 1.9
const SHOW_COLOURS = ['#ff5fa2', '#ffc83d', '#7c5cff', '#3ee6d2', '#ff8a3d']
/** Radians a second the camera circles the city on its own. */
const CIRCLE = 0.11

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

/** Seconds the camera pauses in front of each thing in the tube. */
const HOLD = 0.95
const TAU = Math.PI * 2
/** The camera's way through the tube: glide, pause in front of a stop, glide on. */
interface Leg {
  t0: number
  t1: number
  u0: number
  u1: number
  /** Where round the tube the camera rides: it rolls from one angle to the next. */
  a0: number
  a1: number
  hold: boolean
  /** The stop it is leaving and the one it is heading for, or -1. */
  from: number
  to: number
}
/** The nearest angle at or past `from` that points the same way as `to`. */
const onwards = (from: number, to: number) => from + ((((to - from) % TAU) + TAU) % TAU)

function planTube(path: TubePath, stops: Stop[]) {
  const legs: Leg[] = []
  const L = path.length
  let t = 0
  let u = 0
  // Starts and ends upright.
  let a = -Math.PI / 2
  let prev = -1
  const glide = (to: number) => THREE.MathUtils.clamp(((to - u) * L) / 20, 0.45, 1.1)
  stops.forEach((st, k) => {
    const at = Math.max(u + 1 / L, st.u - st.back / L)
    const a1 = onwards(a, st.angle)
    const d = glide(at)
    legs.push({ t0: t, t1: t + d, u0: u, u1: at, a0: a, a1, hold: false, from: prev, to: k })
    t += d
    // Drift on a touch while pausing, so it never looks frozen.
    legs.push({ t0: t, t1: t + HOLD, u0: at, u1: at + 0.3 / L, a0: a1, a1, hold: true, from: k, to: k })
    t += HOLD
    u = at + 0.3 / L
    a = a1
    prev = k
  })
  const d = glide(1)
  legs.push({ t0: t, t1: t + d, u0: u, u1: 1, a0: a, a1: onwards(a, -Math.PI / 2), hold: false, from: prev, to: -1 })
  return { legs, total: t + d, stops }
}

/** Fireworks go off five times over the first city, three over each one after. */
let visited = false

/** The one city on show: its island and monument, which breaks apart as the ride leaves and builds itself on arrival. */
function Island({ city, own }: { city: CitySummary; own: ReturnType<typeof useKit> }) {
  const group = useRef<THREE.Group>(null)
  const towers = useRef<THREE.InstancedMesh>(null)
  const over = useRef(false)
  const stone = useMemo(() => makeStone(), [])
  useEffect(() => () => stone.dispose(), [stone])
  const build = useRef(own.still ? 1 : ride.phase === 'idle' ? -0.35 : 0)
  const sparked = useRef(own.still)
  const shown = useRef(own.still)
  const leaving = useRef(false)
  const spot = useMemo(() => new THREE.Vector3(), [])
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])

  const matrices = useMemo(() => {
    const rand = seeded(`island:${city.id}`)
    // A low city round the back of the monument, so the monument stands out.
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
    g.position.y = 0.7 + (own.still ? 0 : Math.sin(clock.elapsedTime * 0.8) * 0.07)
    const going = ride.phase === 'out' && stage.get().cities[ride.to]?.id !== city.id
    if (going && !leaving.current) {
      // Off it goes: sparks fly as the monument comes apart.
      leaving.current = true
      g.getWorldPosition(spot)
      spot.y += 1.4
      fx.burst(spot, '#ffd36b', 1.6)
      fx.burst(spot, '#7c5cff', 2.2)
    }
    if (own.still) build.current = 1
    else if (going) build.current = Math.max(0, build.current - dt / (OUT * 0.8))
    else if (ride.phase === 'out' || ride.phase === 'tube') build.current = Math.min(build.current, 0)
    else build.current = Math.min(1, build.current + dt / BUILD)
    const u = stone.uniforms
    u.uBuild.value = Math.max(0, build.current)
    u.uTime.value = own.still ? 0 : clock.elapsedTime
    u.uShow.value += ((build.current >= 1 && !own.still ? 1 : 0) - u.uShow.value) * Math.min(1, dt * 1.5)
    u.uHover.value += ((over.current ? 1 : 0) - u.uHover.value) * Math.min(1, dt * 6)
    // Sparks as the last pieces lock into place, then fireworks round the city.
    if (!sparked.current && build.current > 0.86) {
      sparked.current = true
      g.getWorldPosition(spot)
      spot.y += 1.6
      fx.burst(spot, '#ffd36b', 1.3)
    }
    if (!shown.current && build.current >= 1) {
      shown.current = true
      const shots = visited ? 3 : 5
      visited = true
      const r = seeded(`show:${city.id}:${Date.now()}`)
      for (let i = 0; i < shots; i++)
        timers.current.push(
          window.setTimeout(() => {
            const a = r() * Math.PI * 2
            fx.burst(new THREE.Vector3(Math.sin(a) * (4 + r() * 3), 4.6 + r() * 1.8, Math.cos(a) * (4 + r() * 3)), SHOW_COLOURS[Math.floor(r() * SHOW_COLOURS.length)], 2 + r() * 0.8)
          }, 150 + i * 380),
        )
    }
  })

  return (
    <group
      ref={group}
      scale={1.18}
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
        if (e.delta > 6 || ride.phase !== 'idle') return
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
      {/* Shadow under the floating plate */}
      <mesh position-y={-0.95} rotation-x={-Math.PI / 2} material={own.shade} renderOrder={-3}>
        <circleGeometry args={[2.6, 32]} />
      </mesh>
    </group>
  )
}

function useKit(still: boolean) {
  const own = useOwn(() => ({
    plate: makeSolid('#cdbcff', '#ffffff', { tall: 0.9 }),
    tower: makeSolid('#c7b6ff', '#f5f1ff', { tall: 3, windows: 0.4 }),
    gold: flat('#ffc83d'),
    shade: flat('#4b22d6', 0.12),
  }))
  return { ...own, still }
}

/** Sideways drags look round the city; a quick flick goes on to the next one. */
function useLookAround() {
  const gl = useThree((s) => s.gl)
  const look = useRef({ held: 0, kept: 0 })
  useEffect(() => {
    const el = gl.domElement
    let from: { x: number; t: number } | null = null
    const down = (e: PointerEvent) => (from = { x: e.clientX, t: performance.now() })
    const move = (e: PointerEvent) => {
      if (from) look.current.held = -((e.clientX - from.x) / Math.max(320, el.clientWidth)) * Math.PI
    }
    const up = (e: PointerEvent) => {
      if (!from) return
      const dx = e.clientX - from.x
      const quick = performance.now() - from.t < 350 && Math.abs(dx) > 50
      from = null
      if (quick) acts.turn(dx < 0 ? 1 : -1)
      else look.current.kept += look.current.held
      look.current.held = 0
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
  }, [gl])
  return look
}

/**
 * The camera: circling the city on its own, then on a ride diving into the tube beside it, rolling
 * through its bends, and bursting out at the next city. Also decides when the next city appears.
 */
function Rig({ still, onShow }: { still: boolean; onShow: (i: number) => void }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const wide = useWide()
  const look = useLookAround()
  const s = useMemo(
    () => ({
      a: 0,
      pos: new THREE.Vector3(),
      at: new THREE.Vector3(),
      fov: 50,
      sy: 0,
      init: false,
      last: -1,
      shown: -1,
      dir: 1 as 1 | -1,
      from: { pos: new THREE.Vector3(), at: new THREE.Vector3(), fov: 50 },
      back: 0,
      exit: new THREE.Vector3(),
      want: { pos: new THREE.Vector3(), at: new THREE.Vector3() },
      up: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      tmp: new THREE.Vector3(),
      plan: null as ReturnType<typeof planTube> | null,
      planFor: -1,
      rush: false,
      cur: { u: 0, a: -Math.PI / 2 },
      axis: new THREE.Vector3(),
      side: new THREE.Vector3(),
      lift: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      thing: new THREE.Vector3(),
    }),
    [],
  )

  useLayoutEffect(() => {
    const before = { fov: camera.fov, near: camera.near, far: camera.far }
    camera.near = 0.1
    camera.far = 260
    gl.domElement.style.touchAction = 'pan-y'
    return () => {
      Object.assign(camera, before)
      camera.up.set(0, 1, 0)
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
      gl.domElement.style.touchAction = 'none'
      ride.phase = 'idle'
      ride.tube = null
    }
  }, [camera, gl])

  // Where the camera sits circling the city at angle a.
  const radius = wide ? 11.3 : 16
  const height = wide ? 4.2 : 4.8
  const orbit = (a: number, pos: THREE.Vector3, at: THREE.Vector3) => {
    const leaving = stage.get().leaving
    const r = leaving ? 5.6 : radius
    pos.set(Math.sin(a) * r, leaving ? 2.4 : height, Math.cos(a) * r)
    // Looking a little past the city, so it sits low between the heading and the card.
    const past = leaving ? 0 : 5
    at.set(-Math.sin(a) * past, leaving ? 1.9 : wide ? 1.5 : 1.4, -Math.cos(a) * past)
  }
  const restFov = () => (stage.get().leaving ? 48 : wide ? 42 : 52)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const { cities, cityAt, leaving } = stage.get()
    const n = cities.length
    if (!n) return
    if (s.last < 0) {
      s.last = cityAt
      s.shown = cityAt
      onShow(cityAt)
    }
    // A new city chosen.
    if (cityAt !== s.last) {
      const steps = stepsBetween(s.last, cityAt, n) || 1
      s.last = cityAt
      if (still || leaving) {
        s.shown = cityAt
        onShow(cityAt)
      } else if (ride.phase === 'out' || ride.phase === 'tube') {
        // Already on the way: carry on to the newest choice, without stopping again.
        ride.to = cityAt
        if (ride.phase === 'tube') s.rush = true
      } else {
        s.dir = steps > 0 ? 1 : -1
        const { path, back, exit } = makeTube(s.a + look.current.kept + look.current.held, s.dir, steps, radius, height, ride.id * 31 + cityAt)
        look.current.kept = 0
        s.a = back
        s.exit.copy(exit)
        s.from.pos.copy(s.pos)
        s.from.at.copy(s.at)
        s.from.fov = s.fov
        Object.assign(ride, { phase: 'out', id: ride.id + 1, t: 0, u: 0, to: cityAt, steps, time: tubeTime(steps), tube: path })
      }
    }

    const tube = ride.tube
    if (ride.phase !== 'idle') ride.t += dt
    if (ride.phase === 'out' && ride.t >= OUT) Object.assign(ride, { phase: 'tube', t: ride.t - OUT })
    if (ride.phase === 'tube' && ride.t >= ride.time) Object.assign(ride, { phase: 'in', t: ride.t - ride.time })
    if (ride.phase === 'in' && ride.t >= IN) Object.assign(ride, { phase: 'idle', t: 0 })
    // The next city takes its place while the camera is far off down the tube.
    if (ride.phase === 'tube' && ride.t > ride.time * 0.3 && s.shown !== ride.to) {
      s.shown = ride.to
      onShow(ride.to)
    }

    camera.up.set(0, 1, 0)
    if (ride.phase === 'out' && tube) {
      // Turn and dive into the mouth of the tube beside the island.
      const e = ease(0, OUT, ride.t)
      // The camera rides just below the middle of the tube, so aim there.
      const mouth = s.thing.copy(tube.at[0]).addScaledVector(tube.lift[0], -0.9)
      s.pos.lerpVectors(s.from.pos, mouth, e)
      s.at.lerpVectors(s.from.at, s.tmp.copy(mouth).addScaledVector(tube.along[0], 5), e)
      s.fov = THREE.MathUtils.lerp(s.from.fov, 68, e)
    } else if (ride.phase === 'tube' && tube) {
      if (s.planFor !== ride.id) {
        s.plan = planTube(tube, ride.stopsFor === ride.id ? ride.stops : [])
        s.planFor = ride.id
        ride.time = s.plan.total
      }
      if (s.rush && s.plan) {
        // Chosen again on the way: skip the rest of the stops and glide straight out.
        s.rush = false
        const t1 = ride.t + 0.9
        s.plan = { legs: [{ t0: ride.t, t1, u0: s.cur.u, u1: 1, a0: s.cur.a, a1: onwards(s.cur.a, -Math.PI / 2), hold: false, from: -1, to: -1 }], total: t1, stops: [] }
        ride.time = t1
      }
      const plan = s.plan!
      const leg = plan.legs.find((l) => ride.t < l.t1) ?? plan.legs[plan.legs.length - 1]
      const p = THREE.MathUtils.clamp((ride.t - leg.t0) / Math.max(1e-3, leg.t1 - leg.t0), 0, 1)
      const e = leg.hold ? p : ease(0, 1, p)
      const u = THREE.MathUtils.lerp(leg.u0, leg.u1, e)
      const a = leg.hold ? leg.a0 : THREE.MathUtils.lerp(leg.a0, leg.a1, e)
      s.cur.u = u
      s.cur.a = a
      ride.u = u
      // Ride a little off the middle, on the side of the thing ahead, with its wall as the floor.
      frameAt(tube, u, s.axis, s.side, s.lift)
      s.tmp.copy(s.side).multiplyScalar(Math.cos(a)).addScaledVector(s.lift, Math.sin(a))
      s.pos.copy(s.axis).addScaledVector(s.tmp, 0.9)
      camera.up.copy(s.tmp).negate()
      const reach = u + 4 / tube.length
      if (reach <= 1) wallPoint(tube, reach, a, 0.9, s.ahead)
      else s.ahead.copy(tube.at[tube.at.length - 1]).addScaledVector(s.exit, (reach - 1) * tube.length).addScaledVector(s.tmp, 0.9)
      // Turn to face each stop as it comes up, hold on it, then look on down the tube.
      const wFrom = leg.from >= 0 ? (leg.hold ? 1 : 1 - ease(0, 0.4, p)) : 0
      const wTo = leg.to >= 0 && !leg.hold ? ease(0.55, 1, p) : 0
      const st = (k: number) => plan.stops[k]
      if (wFrom > 0 && st(leg.from)) s.ahead.lerp(wallPoint(tube, st(leg.from).u, st(leg.from).angle, st(leg.from).off, s.thing), wFrom)
      if (wTo > 0 && st(leg.to)) s.ahead.lerp(wallPoint(tube, st(leg.to).u, st(leg.to).angle, st(leg.to).off, s.thing), wTo)
      s.at.lerp(s.ahead, 1 - Math.exp(-dt * 14))
      s.fov += (62 - s.fov) * Math.min(1, dt * 4)
    } else if (ride.phase === 'in' && tube) {
      // Burst out beside the new city and sweep round it as the monument builds.
      const e = ease(0, IN, ride.t)
      s.a += s.dir * dt * 1.1 * (1 - e)
      orbit(s.a, s.want.pos, s.want.at)
      const end = s.thing.copy(tube.at[tube.at.length - 1]).addScaledVector(tube.lift[tube.lift.length - 1], -0.9)
      s.pos.lerpVectors(s.tmp.copy(end).addScaledVector(s.exit, ride.t * 6), s.want.pos, e)
      s.at.lerpVectors(s.tmp.copy(end).addScaledVector(s.exit, 6), s.want.at, ease(0, IN * 0.45, ride.t))
      s.fov = THREE.MathUtils.lerp(62, restFov(), e)
    } else {
      // Circle the city on its own; a drag looks further round.
      if (!still) s.a += dt * CIRCLE * (leaving ? 0.2 : 1)
      orbit(s.a + look.current.kept + look.current.held, s.want.pos, s.want.at)
      if (!s.init) {
        s.init = true
        s.pos.copy(s.want.pos)
        s.at.copy(s.want.at)
        s.fov = restFov()
        if (!still) {
          s.pos.add(s.tmp.set(0, 5, 9))
          s.fov += 10
        }
      }
      const k = still ? 1 : 1 - Math.exp(-dt * (leaving ? 4 : 2.6))
      s.pos.lerp(s.want.pos, k)
      s.at.lerp(s.want.at, k)
      s.fov += (restFov() - s.fov) * k
    }
    const sy = leaving || ride.phase === 'tube' ? 0 : wide ? 0.04 : 0.07
    s.sy += (sy - s.sy) * Math.min(1, dt * 3)
    camera.position.copy(s.pos)
    camera.lookAt(s.at)
    camera.fov = s.fov
    camera.setViewOffset(size.width, size.height, 0, s.sy * size.height, size.width, size.height)
  }, -10)
  return null
}

/** Choose a city: one city at a time, circled by the camera; going to the next is a ride through a tube of lightning. */
export default function CityWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const all = useStage((s) => s.cities)
  const own = useKit(still)
  const [shown, setShown] = useState(-1)
  const city = all[shown]
  const [top, low, glow] = SKIES[city?.id ?? ''] ?? PLAIN
  useCleanScene('#eee7ff')

  return (
    <>
      <Rig still={still} onShow={setShown} />
      <Sky top={top} low={low} glow={glow} still={still} />
      <Floor far={low} near="#ece4ff" rings still={still} />
      {city && <Backdrop key={city.id} city={city.id} haze={low} glow={glow} still={still} desktop={desktop} />}
      <Motes count={desktop ? 150 : 60} spread={[34, 11, 30]} color="#ffffff" size={1.3} still={still} />
      <Searchlights still={still} few={!desktop} />
      <Lanterns count={desktop ? 34 : 14} still={still} />
      <Fireworks still={still} few={!desktop} />
      {city && <Island key={city.id} city={city} own={own} />}
      {!still && <Tube few={!desktop} />}
      {all.length > 0 && <Ready />}
    </>
  )
}
