// Inside the coach. It is first seen from above with its roof lifted off, every berth coloured: free
// in the class's own upholstery, taken in grey. Hovering a berth lights it and names it; tapping one
// takes the camera down to it, beside the window. Book it, and the train pulls out of CSMT: the
// platform slides away past the window and the line opens out.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import Merged from '../../scene/Merged'
import { useBudget } from '../../air/world/budget'
import { fitFov } from '../../air/world/lens'
import { useAirMats, type AirMats } from '../../air/world/mats'
import { B, C, span, Words } from '../../air/world/parts'
import { SkyLight } from '../../air/world/sky'
import { BERTH_NAMES, COACH, coachPlan, type Berth, type CoachPlan } from '../data/coach'
import { LIVERIES, type ClassId, type Train } from '../data/trains'
import { rail, takeBerth, useRail } from '../store'
import { shotFor } from './coachView'
import { EveningSky, Reveal } from './kit'
import { useRailMats, type RailMats } from './mats'

const HALF = COACH.inner / 2
const LEN = COACH.length - 1.2
/** The platform, below the coach floor. */
const PLATFORM_Y = -0.38

const UPHOLSTERY: Record<ClassId, string> = {
  '1A': '#7a2f3c', '2A': '#6a4a36', '3A': '#2f5694', SL: '#3c4f86', CC: '#2b4c86', EC: '#5a2f45',
}

/** Where the windows are along the coach, and how wide, on the window side (-x) and the aisle side (+x). */
function windowsOf(plan: CoachPlan) {
  const start = -COACH.usable / 2
  if (plan.layout === 'chair5' || plan.layout === 'chair4') {
    const at = span(plan.bays, start + 0.5 + plan.pitch / 2, start + 0.5 + plan.pitch * (plan.bays - 0.5))
    return { left: at.map((z) => ({ z, w: 0.86 })), right: at.map((z) => ({ z, w: 0.86 })) }
  }
  const mids = Array.from({ length: plan.bays }, (_, b) => start + (b + 0.5) * plan.pitch)
  return { left: mids.map((z) => ({ z, w: 1.25 })), right: mids.map((z) => ({ z, w: 0.95 })) }
}

/** A wall down one side, with its windows cut out of it: sill, head, and the piers between. */
function Wall({ x, holes, m, thick = 0.06 }: { x: number; holes: { z: number; w: number }[]; m: THREE.Material; thick?: number }) {
  const sill = 0.85
  const head = 1.7
  const sorted = [...holes].sort((a, b) => a.z - b.z)
  const piers: [number, number][] = []
  let from = -LEN / 2
  for (const h of sorted) {
    piers.push([from, h.z - h.w / 2])
    from = h.z + h.w / 2
  }
  piers.push([from, LEN / 2])
  return (
    <>
      <B p={[x, sill / 2, 0]} s={[thick, sill, LEN]} m={m} />
      <B p={[x, (head + COACH.height) / 2, 0]} s={[thick, COACH.height - head, LEN]} m={m} />
      {piers.filter(([a, b]) => b - a > 0.01).map(([a, b]) => (
        <B key={a} p={[x, (sill + head) / 2, (a + b) / 2]} s={[thick, head - sill, b - a]} m={m} />
      ))}
    </>
  )
}

/** The coach's shell: floor, the two walls inside and out, end bulkheads, and its roof. */
function Shell({ plan, train, mats, roof }: { plan: CoachPlan; train: Train; mats: AirMats; roof: boolean }) {
  const holes = useMemo(() => windowsOf(plan), [plan])
  const own = useMemo(() => {
    const liv = LIVERIES[train.kind]
    return {
      outside: new THREE.MeshStandardMaterial({ color: liv.body, roughness: 0.45, metalness: 0.2 }),
      band: new THREE.MeshStandardMaterial({ color: liv.band, roughness: 0.5 }),
      inside: new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.7 }),
      floor: new THREE.MeshStandardMaterial({ color: '#7d7a73', roughness: 0.8 }),
      pane: new THREE.MeshStandardMaterial({ color: '#cfe3f2', transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false }),
    }
  }, [train.kind])
  useEffect(() => () => Object.values(own).forEach((m) => m.dispose()), [own])
  return (
    <group>
      <Merged key={`${plan.coach.id}-${plan.layout}`}>
        <B p={[0, -0.03, 0]} s={[COACH.width, 0.06, COACH.length - 0.4]} m={own.floor} />
        <B p={[0, -0.35, 0]} s={[COACH.width, 0.55, COACH.length - 0.4]} m={mats.dark} />
        <Wall x={-HALF} holes={holes.left} m={own.inside} />
        <Wall x={HALF} holes={holes.right} m={own.inside} />
        <Wall x={-COACH.width / 2} holes={holes.left} m={own.outside} thick={0.1} />
        <Wall x={COACH.width / 2} holes={holes.right} m={own.outside} thick={0.1} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <B p={[s * (COACH.width / 2 + 0.02), 0.7, 0]} s={[0.04, 0.16, LEN]} m={own.band} />
            {/* The end bulkheads, with the doors through to the vestibule. */}
            <B p={[-0.95, COACH.height / 2, s * LEN / 2]} s={[1.2, COACH.height, 0.08]} m={own.inside} />
            <B p={[0.95, COACH.height / 2, s * LEN / 2]} s={[1.2, COACH.height, 0.08]} m={own.inside} />
            <B p={[0, 2.25, s * LEN / 2]} s={[0.7, 0.6, 0.08]} m={own.inside} />
            <B p={[0, 1.0, s * LEN / 2]} s={[0.7, 2, 0.04]} m={mats.glass} />
          </group>
        ))}
        {/* Lights down the ceiling. */}
        {roof && span(6, -LEN / 2 + 2, LEN / 2 - 2).map((z) => <B key={z} p={[0.4, COACH.height - 0.03, z]} s={[0.18, 0.04, 2.2]} m={mats.glow} />)}
      </Merged>
      {[...holes.left.map((h) => ({ ...h, x: -HALF })), ...holes.right.map((h) => ({ ...h, x: HALF }))].map((h, i) => (
        <mesh key={i} position={[h.x, 1.275, h.z]} rotation-y={Math.PI / 2} material={own.pane}><planeGeometry args={[h.w, 0.85]} /></mesh>
      ))}
      {/* The roof, which is lifted off while the coach is seen from above. */}
      {roof && (
        <>
          <B p={[0, COACH.height + 0.03, 0]} s={[COACH.inner, 0.06, LEN]} m={own.inside} />
          <B p={[0, COACH.height + 0.25, 0]} s={[COACH.width, 0.4, LEN]} m={own.outside} />
        </>
      )}
    </group>
  )
}

/** Partitions, ladders, curtains and cabin walls: the furniture that makes it a coach of its class. */
function Fittings({ plan, mats, rm }: { plan: CoachPlan; mats: AirMats; rm: RailMats }) {
  const curtain = useMemo(() => new THREE.MeshStandardMaterial({ color: plan.klass === '2A' ? '#2f4f8f' : '#7a2f3c', roughness: 0.95, side: THREE.DoubleSide }), [plan.klass])
  useEffect(() => () => curtain.dispose(), [curtain])
  const start = -COACH.usable / 2
  const bays = Array.from({ length: plan.bays + 1 }, (_, b) => start + b * plan.pitch)
  if (plan.layout === 'chair5' || plan.layout === 'chair4') {
    return (
      <Merged key={plan.layout}>
        {/* Luggage racks along both walls, over the windows. */}
        {[-1, 1].map((s) => <B key={s} p={[s * (HALF - 0.3), 2.05, 0]} s={[0.5, 0.04, COACH.usable]} m={mats.steel} />)}
      </Merged>
    )
  }
  return (
    <Merged key={plan.layout}>
      {bays.map((z) => (
        <group key={z}>
          {/* The partition between one bay and the next, on the berth side. */}
          <B p={[-0.55, COACH.height / 2 - 0.1, z]} s={[1.86, COACH.height - 0.2, 0.05]} m={rm.plaster} />
          {plan.layout === 'cabins' && <B p={[0.55, COACH.height / 2, z]} s={[0.05, COACH.height, 0.05]} m={rm.teak} />}
        </group>
      ))}
      {plan.layout === 'cabins' &&
        // The corridor wall, with a sliding door into each cabin.
        Array.from({ length: plan.bays }, (_, c) => start + (c + 0.5) * plan.pitch).map((z) => (
          <group key={`c${z}`}>
            <B p={[0.55, COACH.height / 2, z - plan.pitch * 0.3]} s={[0.05, COACH.height, plan.pitch * 0.4]} m={rm.teak} />
            <B p={[0.55, COACH.height / 2, z + plan.pitch * 0.3]} s={[0.05, COACH.height, plan.pitch * 0.4]} m={rm.teak} />
            <B p={[0.56, 1.25, z]} s={[0.03, 1.4, 0.6]} m={mats.glass} />
          </group>
        ))}
      {plan.berths.filter((b) => b.kind === 'UB' || b.kind === 'SU').map((b) => (
        // A ladder up to each upper berth.
        <group key={`l${b.n}`} position={b.along ? [b.x - 0.32, 0, b.z + 0.7] : [0.37, 0, b.z]}>
          {[-0.12, 0.12].map((d) => <B key={d} p={b.along ? [0, b.y / 2 + 0.2, d] : [0, b.y / 2 + 0.2, d]} s={[0.03, b.y + 0.4, 0.03]} m={mats.steel} />)}
          {span(4, 0.5, b.y - 0.2).map((y) => <B key={y} p={[0, y, 0]} s={[0.03, 0.03, 0.26]} m={mats.steel} />)}
        </group>
      ))}
      {plan.layout === 'bays6' &&
        // Curtains drawn back at the aisle edge of each bay, and along the side berths.
        bays.slice(0, -1).map((z) => (
          <group key={`k${z}`}>
            <B p={[0.42, 1.3, z + 0.3]} s={[0.02, 2.1, 0.5]} m={curtain} />
            <B p={[0.42, 1.3, z + plan.pitch - 0.3]} s={[0.02, 2.1, 0.5]} m={curtain} />
            <B p={[0.82, 1.3, z + plan.pitch / 2]} s={[0.02, 2.1, 0.4]} m={curtain} />
          </group>
        ))}
      {plan.layout === 'bays8' && plan.klass === 'SL' &&
        // Sleeper class has fans instead of air conditioning.
        bays.slice(0, -1).map((z) => <C key={`f${z}`} p={[-0.5, COACH.height - 0.12, z + plan.pitch / 2]} r={0.22} h={0.05} m={mats.dark} />)}
    </Merged>
  )
}

const box = new THREE.BoxGeometry(1, 1, 1)
const tmp = new THREE.Object3D()
const colour = new THREE.Color()

/** Every berth or seat as instances, coloured by whether it is free, taken, under the pointer or yours. */
function Berths({ plan }: { plan: CoachPlan }) {
  const cushions = useRef<THREE.InstancedMesh>(null)
  const backs = useRef<THREE.InstancedMesh>(null)
  const over = useRail((s) => s.overBerth)
  const chosen = useRail((s) => (s.coach === plan.coach.id ? s.berth : null))
  const booked = useRail((s) => s.booked)
  const free = UPHOLSTERY[plan.klass]
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.75 }), [])
  useEffect(() => () => mat.dispose(), [mat])

  useEffect(() => {
    const c = cushions.current
    const k = backs.current
    if (!c || !k) return
    plan.berths.forEach((b, i) => {
      if (b.seat) {
        tmp.position.set(b.x, b.y, b.z)
        tmp.rotation.set(0, 0, 0)
        tmp.scale.set(0.44, 0.1, 0.48)
        tmp.updateMatrix()
        c.setMatrixAt(i, tmp.matrix)
        tmp.position.set(b.x, b.y + 0.36, b.z + 0.24)
        tmp.rotation.set(-0.16, 0, 0)
        tmp.scale.set(0.44, 0.66, 0.09)
      } else {
        tmp.position.set(b.x, b.y, b.z)
        tmp.rotation.set(0, 0, 0)
        tmp.scale.set(b.along ? 0.58 : 1.84, 0.1, b.along ? 1.84 : 0.6)
        tmp.updateMatrix()
        c.setMatrixAt(i, tmp.matrix)
        // A pillow at the window end.
        tmp.position.set(b.along ? b.x : b.x - 0.72, b.y + 0.08, b.along ? b.z - 0.72 : b.z)
        tmp.rotation.set(0, 0, 0)
        tmp.scale.set(b.along ? 0.4 : 0.3, 0.08, b.along ? 0.3 : 0.4)
      }
      tmp.updateMatrix()
      k.setMatrixAt(i, tmp.matrix)
    })
    c.instanceMatrix.needsUpdate = true
    k.instanceMatrix.needsUpdate = true
    c.computeBoundingSphere()
  }, [plan])

  useEffect(() => {
    const c = cushions.current
    const k = backs.current
    if (!c || !k) return
    plan.berths.forEach((b, i) => {
      const hex = b.n === chosen ? '#3EE6D2' : b.taken ? '#55585f' : b.n === over ? '#ffd27a' : free
      colour.set(hex)
      c.setColorAt(i, colour)
      colour.set(b.seat ? (b.n === chosen ? '#3EE6D2' : b.taken ? '#55585f' : b.n === over ? '#ffd27a' : free) : '#f3efe6')
      k.setColorAt(i, colour)
    })
    if (c.instanceColor) c.instanceColor.needsUpdate = true
    if (k.instanceColor) k.instanceColor.needsUpdate = true
  }, [plan, over, chosen, free])

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>, take: boolean) => {
    e.stopPropagation()
    if (booked || e.instanceId === undefined) return
    const b = plan.berths[e.instanceId]
    if (!b) return
    document.body.style.cursor = b.taken ? 'not-allowed' : 'pointer'
    if (take && !b.taken) takeBerth(plan.coach.id, b.n)
    else if (rail.get().overBerth !== b.n) rail.set({ overBerth: b.n })
  }
  const leave = () => {
    document.body.style.cursor = ''
    rail.set({ overBerth: null })
  }
  const handlers = {
    onPointerMove: (e: ThreeEvent<PointerEvent>) => pick(e, false),
    onPointerOut: leave,
    onClick: (e: ThreeEvent<MouseEvent>) => pick(e, true),
  }
  const view = useRail((s) => s.coachView)
  // Named over the berth while choosing from above; at the berth itself the panel says which it is.
  const label = view === 'above' ? plan.berths.find((b) => b.n === (over ?? chosen)) : undefined
  return (
    <>
      <instancedMesh key={`c${plan.coach.id}`} ref={cushions} args={[box, mat, plan.berths.length]} castShadow receiveShadow {...handlers} />
      <instancedMesh key={`b${plan.coach.id}`} ref={backs} args={[box, mat, plan.berths.length]} castShadow {...handlers} />
      {label && (
        <Words
          text={`${label.cabin ? `${label.cabin} · ` : ''}${label.n} ${BERTH_NAMES[label.kind]}${label.taken ? ' · taken' : ''}`}
          p={[label.x, label.y + 0.9, label.z]}
          r={-Math.PI / 2}
          height={0.26}
          color={label.n === chosen ? '#3EE6D2' : label.taken ? '#c9ccd3' : '#ffffff'}
          glow={1.4}
        />
      )}
    </>
  )
}

/** You, on your berth: sitting on a lower berth or a seat, lying on one higher up. */
function Sitter({ plan, mats }: { plan: CoachPlan; mats: AirMats }) {
  const chosen = useRail((s) => (s.coach === plan.coach.id ? s.berth : null))
  const b = plan.berths.find((x) => x.n === chosen)
  if (!b) return null
  const coat = '#2f4f72'
  if (b.seat || b.kind === 'LB' || b.kind === 'SL') {
    // Sitting at the window end, facing along the berth or the way the seat faces.
    const x = b.seat ? b.x : b.along ? b.x : b.x - 0.45
    const z = b.seat ? b.z : b.along ? b.z - 0.5 : b.z
    const turn = b.seat ? Math.PI : b.along ? 0 : Math.PI / 2
    return (
      <group position={[x, b.y + 0.05, z]} rotation-y={turn}>
        <mesh position={[0, 0.42, 0]}><capsuleGeometry args={[0.2, 0.42, 4, 10]} /><meshStandardMaterial color={coat} roughness={0.9} /></mesh>
        <mesh position={[0, 0.9, 0]} material={mats.skin}><sphereGeometry args={[0.14, 12, 10]} /></mesh>
        <mesh position={[0, 0.1, 0.28]} rotation-x={Math.PI / 2}><capsuleGeometry args={[0.08, 0.36, 4, 8]} /><meshStandardMaterial color="#20262f" /></mesh>
      </group>
    )
  }
  // Lying along the berth, head at the window end.
  return (
    <group position={[b.x, b.y + 0.18, b.z]} rotation-y={b.along ? 0 : Math.PI / 2}>
      <mesh rotation-x={Math.PI / 2}><capsuleGeometry args={[0.18, 1.1, 4, 10]} /><meshStandardMaterial color={coat} roughness={0.9} /></mesh>
      <mesh position={[0, 0.05, -0.82]} material={mats.skin}><sphereGeometry args={[0.13, 12, 10]} /></mesh>
    </group>
  )
}

/**
 * Out of the window: the platform on one side, another train on the other. Once booked the train
 * pulls away — the scenery slides past, slowly at first — and after the platform the line runs
 * out between fields under overhead-line masts.
 */
function Outside({ train, mats, rm }: { train: Train; mats: AirMats; rm: RailMats }) {
  const booked = useRail((s) => s.booked)
  const view = useRail((s) => s.coachView)
  const moving = useRef<THREE.Group>(null)
  const repeating = useRef<THREE.Group>(null)
  const platform = useRef<THREE.Group>(null)
  const run = useRef({ gone: 0, speed: 0 })
  const other = LIVERIES[train.kind === 'mail' ? 'intercity' : 'mail']
  const otherMat = useMemo(() => new THREE.MeshStandardMaterial({ color: other.body, roughness: 0.45 }), [other.body])
  const otherWin = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1a2430', emissive: '#ffcf8a', emissiveIntensity: 0.6 }), [])
  useEffect(() => () => [otherMat, otherWin].forEach((m) => m.dispose()), [otherMat, otherWin])
  const PLAT = 300

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const r = run.current
    if (booked) r.speed = Math.min(22, r.speed + dt * 0.9)
    r.gone += r.speed * dt
    // The platform and its train slide back, then are left behind for good.
    if (moving.current) moving.current.position.z = r.gone
    if (platform.current) platform.current.visible = r.gone < PLAT + 80
    // The masts and poles beside the line repeat every 50 m, for as long as the journey lasts.
    if (repeating.current) repeating.current.position.z = r.gone % 50
  })

  return (
    <group>
      <group ref={moving}>
        <group ref={platform}>
          <Merged>
            {/* The island platform on the window side, with its shed and the people waiting on it. */}
            <B p={[-5.9, PLATFORM_Y - 0.45, -PLAT / 2 + 20]} s={[7.6, 0.9, PLAT]} m={rm.concrete} />
            <B p={[-2.35, PLATFORM_Y + 0.005, -PLAT / 2 + 20]} s={[0.14, 0.012, PLAT]} m={rm.edge} />
            {span(14, 10, -PLAT + 30).map((z) => <C key={z} p={[-5.9, PLATFORM_Y + 3.4, z]} r={0.17} h={6.8} m={rm.iron} />)}
            {/* Another train on the far side, waiting for its own evening. */}
            <B p={[5.2, 1.0, -PLAT / 2 + 20]} s={[3.2, 3.1, PLAT]} m={otherMat} />
            <B p={[5.2 - 1.61, 1.35, -PLAT / 2 + 20]} s={[0.02, 0.7, PLAT - 2]} m={otherWin} />
          </Merged>
          {/* The shed roof, only while you are aboard: from above it would hide the coach. */}
          <group visible={view === 'berth'}>
            <Merged>
              <B p={[-4.6, PLATFORM_Y + 7, -PLAT / 2 + 20]} s={[7, 0.08, PLAT]} m={rm.canopy} />
              <B p={[-3.4, PLATFORM_Y + 6.88, -PLAT / 2 + 20]} s={[0.16, 0.06, PLAT]} m={mats.glow} />
              {span(14, 10, -PLAT + 30).map((z) => (
                <mesh key={z} position={[-4.2, PLATFORM_Y + 6.6, z]} rotation-z={0.32} material={rm.iron}><boxGeometry args={[3.8, 0.14, 0.14]} /></mesh>
              ))}
            </Merged>
          </group>
          {span(9, 6, -PLAT + 40).map((z, i) => (
            <group key={z} position={[-4.8 - (i % 3) * 0.9, PLATFORM_Y, z + (i % 2) * 3]}>
              <mesh position={[0, 0.65, 0]}><capsuleGeometry args={[0.2, 0.7, 4, 10]} /><meshStandardMaterial color={['#c2410c', '#1d4ed8', '#be185d', '#15803d'][i % 4]} roughness={0.9} /></mesh>
              <mesh position={[0, 1.45, 0]} material={mats.skin}><sphereGeometry args={[0.14, 10, 8]} /></mesh>
            </group>
          ))}
        </group>
      </group>
      {/* Beyond the station: fields, a track bed, and masts carrying the overhead wire. */}
      <mesh position={[0, -1.4, -200]} rotation-x={-Math.PI / 2} material={rm.lawn}><planeGeometry args={[800, 1200]} /></mesh>
      <mesh position={[0, -1.3, -200]} rotation-x={-Math.PI / 2} material={rm.ballast}><planeGeometry args={[4, 1200]} /></mesh>
      <group ref={repeating}>
        <Merged>
          {span(14, 150, -500).map((z) => (
            <group key={z}>
              <C p={[3.6, 2.6, z]} r={0.12} h={8} m={mats.steel} sides={8} />
              <B p={[1.8, 6.3, z]} s={[3.6, 0.1, 0.1]} m={mats.steel} />
            </group>
          ))}
        </Merged>
      </group>
    </group>
  )
}

/** The camera, easing between the view from above and the view at the berth. */
function Look({ plan, still }: { plan: CoachPlan; still: boolean }) {
  const camera = useThree((s) => s.camera)
  const view = useRail((s) => s.coachView)
  const chosen = useRail((s) => (s.coach === plan.coach.id ? s.berth : null))
  const berth: Berth | null = plan.berths.find((b) => b.n === chosen) ?? null
  const pose = useRef<THREE.Vector3 | null>(null)
  const aim = useRef(new THREE.Vector3())
  const want = useMemo(() => new THREE.Vector3(), [])
  const at = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const shot = shotFor(view, berth)
    want.set(...shot.pos)
    at.set(...shot.look)
    if (!pose.current) {
      pose.current = want.clone()
      aim.current.copy(at)
    }
    const ease = still ? 1 : 1 - Math.exp(-3.2 * dt)
    pose.current.lerp(want, ease)
    aim.current.lerp(at, ease)
    camera.position.copy(pose.current)
    camera.lookAt(aim.current)
    if (camera instanceof THREE.PerspectiveCamera) {
      const fov = camera.fov + (fitFov(shot.fov, camera.aspect) - camera.fov) * Math.min(1, dt * 2.4)
      if (Math.abs(fov - camera.fov) > 0.01) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
  })
  return null
}

export default function CoachWorld({ still }: { still: boolean }) {
  const mats = useAirMats()
  const rm = useRailMats()
  const { env } = useBudget()
  const train = useRail((s) => s.train)
  const coach = useRail((s) => s.coach)
  const view = useRail((s) => s.coachView)
  const plan = useMemo(() => (train && coach ? coachPlan(train, coach) : null), [train, coach])
  if (!train || !plan) return null
  return (
    <Reveal>
      {env && <SkyLight />}
      <EveningSky />
      <hemisphereLight args={['#dfe6f5', '#6a5a48', 1.2]} />
      <directionalLight position={[-60, 40, 50]} intensity={1.6} color="#ffd2a0" />
      <pointLight position={[0, 2.1, 0]} intensity={20} distance={14} decay={1.6} color="#fff1dc" />
      <Shell plan={plan} train={train} mats={mats} roof={view === 'berth'} />
      <Fittings plan={plan} mats={mats} rm={rm} />
      <Berths plan={plan} />
      <Sitter plan={plan} mats={mats} />
      <Outside train={train} mats={mats} rm={rm} />
      <Words text={`${plan.coach.id} · ${train.number} ${train.name.toUpperCase()}`} p={[0, 3.6, -LEN / 2 - 0.4]} height={0.5} color="#ffd27a" glow={1.4} />
      <Look plan={plan} still={still} />
    </Reveal>
  )
}
