// Choosing a seat. The aircraft is first seen whole, from above the clouds, with its roof turned
// to glass: every class lights up with what it costs. Tap one and the camera flies down into the
// best seat in it; tap a seat and it flies into that. From the seat you see out of its own window,
// so nobody books a seat without knowing what they will be looking at.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { bestSeats, cabinPlan, seatBy, type CabinPlan } from '../data/cabin'
import type { Flight } from '../data/flights'
import { air, takeSeat, useAir } from '../store'
import { freeIn, fromPrice, roofGlass, shotFor, zoneOf, type CabinView } from './cabinView'
import { useAirMats, type AirMats } from './mats'
import { B, Ready, span, Words } from './parts'

const FREE = new THREE.Color('#9fb6cf')
const TAKEN = new THREE.Color('#3b4453')
const MINE = new THREE.Color('#3EE6D2')
const OVER = new THREE.Color('#FFB547')
/** A class that is lit because the pointer is over it. */
const LIT = new THREE.Color('#cfe4ff')

/** Sky and cloud deck: what the aircraft is flying above, and what the window looks out on. */
function Sky() {
  const dome = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {},
        vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `
          varying vec3 v;
          void main(){
            float h = normalize(v).y * 0.5 + 0.5;
            vec3 top = vec3(0.07, 0.24, 0.55);
            vec3 mid = vec3(0.45, 0.68, 0.92);
            vec3 low = vec3(0.98, 0.86, 0.72);
            vec3 c = mix(low, mid, smoothstep(0.42, 0.56, h));
            c = mix(c, top, smoothstep(0.56, 0.95, h));
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      }),
    [],
  )
  const cloud = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.9 }), [])
  useEffect(() => () => { dome.dispose(); cloud.dispose() }, [dome, cloud])
  const puffs = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        x: Math.sin(i * 2.4) * 160 + ((i * 53) % 90) - 45,
        y: -34 - ((i * 17) % 16),
        z: ((i * 71) % 420) - 150,
        r: 14 + ((i * 29) % 18),
      })),
    [],
  )
  return (
    <group>
      <mesh material={dome} renderOrder={-1}>
        <sphereGeometry args={[520, 24, 16]} />
      </mesh>
      <group>
        {puffs.map((p, i) => (
          <mesh key={i} position={[p.x, p.y, p.z]} material={cloud} scale={[1, 0.42, 1]}>
            <sphereGeometry args={[p.r, 10, 8]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** The aircraft from outside: a glass roof over the cabin, a solid belly under it, wings and tail. */
function Hull({ plan, view, mats }: { plan: CabinPlan; view: CabinView; mats: AirMats }) {
  const R = plan.width / 2 + 0.42
  const mid = plan.length / 2
  const L = plan.length
  const glass = useRef<THREE.MeshPhysicalMaterial>(null)
  const roofMat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#bcd8ee', roughness: 0.08, metalness: 0.1, transmission: 0.7, thickness: 0.3, transparent: true, opacity: 0.1, side: THREE.DoubleSide }),
    [],
  )
  useEffect(() => () => roofMat.dispose(), [roofMat])
  useFrame((_, dt) => {
    // The roof clouds over as you go inside, and clears as you come back out.
    const want = roofGlass(view)
    roofMat.opacity += (want - roofMat.opacity) * Math.min(1, dt * 3)
  })
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ color: '#eef1f6', roughness: 0.32, metalness: 0.28 }), [])
  const livery = useMemo(() => new THREE.MeshStandardMaterial({ color: plan.flight.airline.paint, roughness: 0.4, metalness: 0.2 }), [plan.flight.airline.paint])
  const trim = useMemo(() => new THREE.MeshStandardMaterial({ color: plan.flight.airline.trim, roughness: 0.4, emissive: plan.flight.airline.trim, emissiveIntensity: 0.3 }), [plan.flight.airline.trim])
  useEffect(() => () => { paint.dispose(); livery.dispose(); trim.dispose() }, [paint, livery, trim])
  const wing = plan.width * 2.1
  return (
    <group>
      {/* The belly: the lower half of the tube, which stays solid. */}
      <mesh position={[0, 1.1, mid]} rotation-x={Math.PI / 2} rotation-y={0} material={paint}>
        <cylinderGeometry args={[R, R, L + 3, 30, 1, true, 0, Math.PI]} />
      </mesh>
      {/* The roof: the upper half, which is the glass. */}
      <mesh ref={glass as never} position={[0, 1.1, mid]} rotation-x={Math.PI / 2} material={roofMat}>
        <cylinderGeometry args={[R, R, L + 3, 30, 1, true, Math.PI, Math.PI]} />
      </mesh>
      {/* Nose and tail cones. */}
      <mesh position={[0, 1.1, -2.6]} rotation-x={-Math.PI / 2} material={paint}>
        <coneGeometry args={[R, 4, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 1.1, L + 4.4]} rotation-x={Math.PI / 2} material={paint}>
        <coneGeometry args={[R, 6, 24, 1, true]} />
      </mesh>
      {/* Wings, engines and tail, so it reads as an aircraft from up there. */}
      <mesh position={[0, 0.5, mid + L * 0.02]} material={paint}>
        <boxGeometry args={[wing, 0.3, L * 0.2]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * wing * 0.28, -0.3, mid - L * 0.05]}>
          <mesh rotation-x={Math.PI / 2} material={livery}>
            <cylinderGeometry args={[R * 0.5, R * 0.46, L * 0.13, 18, 1, true]} />
          </mesh>
          <mesh position={[0, 0, L * 0.07]} rotation-x={Math.PI / 2} material={mats.dark}>
            <cylinderGeometry args={[R * 0.46, R * 0.46, 0.2, 18]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.1 + R + 1.9, L + 2]} material={livery}>
        <boxGeometry args={[0.3, R * 2.6, L * 0.12]} />
      </mesh>
      <mesh position={[0, 1.4, L + 3.2]} material={paint}>
        <boxGeometry args={[wing * 0.36, 0.22, L * 0.07]} />
      </mesh>
      <mesh position={[0, 1.1, mid]} rotation-x={Math.PI / 2} material={trim}>
        <cylinderGeometry args={[R + 0.02, R + 0.02, L * 0.9, 30, 1, true, 0.35, 0.35]} />
      </mesh>
    </group>
  )
}

/** The inside: floor, bins, windows and the light in the cabin. */
function Tube({ plan, mats }: { plan: CabinPlan; mats: AirMats }) {
  const R = plan.width / 2 + 0.42
  const mid = plan.length / 2
  const bin = useMemo(() => new THREE.MeshStandardMaterial({ color: '#dfe2e8', roughness: 0.5 }), [])
  const pane = useMemo(() => new THREE.MeshBasicMaterial({ color: '#dff0ff', transparent: true, opacity: 0.22 }), [])
  useEffect(() => () => { bin.dispose(); pane.dispose() }, [bin, pane])
  return (
    <group>
      <mesh position={[0, 0, mid]} rotation-x={-Math.PI / 2} material={mats.carpet} receiveShadow>
        <planeGeometry args={[plan.width + 0.6, plan.length + 2]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <B p={[s * (plan.width / 2 - 0.1), 1.92, mid]} s={[0.78, 0.46, plan.length]} m={bin} />
          {/* The windows are holes in the wall, not lights: the sky beyond shows through them. */}
          {span(Math.round(plan.length / 1.6), 0.8, plan.length - 0.8).map((z) => (
            <mesh key={z} position={[s * (R - 0.02), 1.3, z]} rotation-y={(s * Math.PI) / 2} material={pane}>
              <planeGeometry args={[0.34, 0.4]} />
            </mesh>
          ))}
        </group>
      ))}
      <hemisphereLight args={['#eef4ff', '#38404f', 1.25]} />
      <directionalLight position={[40, 60, -30]} intensity={1.6} />
      {span(Math.max(3, Math.round(plan.length / 7)), 2, plan.length - 2).map((z) => (
        <pointLight key={z} position={[0, 1.85, z]} color="#ffeedd" intensity={7} distance={9} decay={2} />
      ))}
      <B p={[0, 1.05, -0.9]} s={[plan.width + 0.4, 2.1, 0.12]} m={bin} />
      <Words text={`${plan.flight.airline.name.toUpperCase()}  ·  ${plan.flight.number}`} p={[0, 1.5, -0.82]} height={0.13} color={plan.flight.airline.trim} glow={1.1} />
    </group>
  )
}

/**
 * One class, as something to point at: an invisible lid over its stretch of cabin that lights the
 * class up and shows what it costs, and takes you into its best seat when tapped.
 */
function Zones({ plan }: { plan: CabinPlan }) {
  const view = useAir((s) => s.cabinView)
  const over = useAir((s) => s.overClass)
  if (view === 'seat') return null
  return (
    <group>
      {plan.classes.map((k) => {
        const zone = zoneOf(plan, k.id)
        if (!zone) return null
        const lit = over === k.id
        const free = freeIn(plan, k.id)
        return (
          <group key={k.id}>
            <mesh
              position={[0, 2.6, zone.mid]}
              onPointerOver={(e) => { e.stopPropagation(); air.set({ overClass: k.id }) }}
              onPointerOut={() => air.get().overClass === k.id && air.set({ overClass: null })}
              onClick={(e) => {
                e.stopPropagation()
                const best = bestSeats(plan, k.id, 1)[0]
                if (best) takeSeat(best.id, best.rupees, k.id)
                else air.set({ klass: k.id, cabinView: 'class' })
              }}
            >
              <boxGeometry args={[plan.width + 1.2, 1.6, zone.deep]} />
              <meshBasicMaterial color={k.id === 'first' ? '#FFB547' : '#4FA8FF'} transparent opacity={lit ? 0.14 : 0.02} depthWrite={false} />
            </mesh>
            {/* The price, standing over its own stretch of the aircraft. */}
            <group position={[0, lit ? 4.4 : 3.8, zone.mid]}>
              <Words text={k.name.toUpperCase()} p={[0, 0.5, 0]} height={lit ? 0.62 : 0.46} color={lit ? '#ffffff' : '#cfe4ff'} glow={lit ? 1.8 : 0.9} />
              <Words text={free ? `from ₹${fromPrice(plan, k.id).toLocaleString('en-IN')}` : 'full'} p={[0, -0.16, 0]} height={lit ? 0.46 : 0.34} color={free ? (lit ? '#3EE6D2' : '#8fd3ff') : '#ff9c8f'} glow={lit ? 1.6 : 0.8} />
              {lit && <Words text={`${free} seats left · tap to sit`} p={[0, -0.6, 0]} height={0.26} color="#e7f2ff" glow={1.2} />}
            </group>
          </group>
        )
      })}
    </group>
  )
}

/** Every seat, as instanced cushions and backs; the backs are what you click. */
function Seats({ plan }: { plan: CabinPlan }) {
  const backs = useRef<THREE.InstancedMesh>(null)
  const bases = useRef<THREE.InstancedMesh>(null)
  const chosen = useAir((s) => s.seat)
  const over = useAir((s) => s.over)
  const overClass = useAir((s) => s.overClass)
  const n = plan.seats.length

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    plan.seats.forEach((seat, i) => {
      const klass = plan.classes.find((k) => k.id === seat.klass)
      const w = (klass?.wide ?? 0.45) - 0.05
      m.makeScale(w, 1, 1)
      m.setPosition(seat.x, 0.45, seat.z)
      bases.current?.setMatrixAt(i, m)
      m.makeScale(w, 1, 1)
      m.setPosition(seat.x, 0.78, seat.z - 0.22)
      backs.current?.setMatrixAt(i, m)
    })
    if (bases.current) bases.current.instanceMatrix.needsUpdate = true
    if (backs.current) backs.current.instanceMatrix.needsUpdate = true
  }, [plan])

  useLayoutEffect(() => {
    plan.seats.forEach((seat, i) => {
      const colour = seat.id === chosen ? MINE : seat.taken ? TAKEN : seat.id === over ? OVER : seat.klass === overClass ? LIT : FREE
      backs.current?.setColorAt(i, colour)
      bases.current?.setColorAt(i, colour)
    })
    if (backs.current?.instanceColor) backs.current.instanceColor.needsUpdate = true
    if (bases.current?.instanceColor) bases.current.instanceColor.needsUpdate = true
  }, [plan, chosen, over, overClass])

  const pick = (e: { instanceId?: number; stopPropagation: () => void }, click: boolean) => {
    e.stopPropagation()
    const seat = e.instanceId === undefined ? null : plan.seats[e.instanceId]
    if (!seat) return
    if (!click) return air.set({ over: seat.taken ? null : seat.id, overClass: seat.klass })
    if (seat.taken) return
    takeSeat(seat.id, seat.rupees, seat.klass)
  }

  return (
    <group>
      <instancedMesh ref={bases} args={[undefined, undefined, n]} castShadow receiveShadow>
        <boxGeometry args={[1, 0.12, 0.5]} />
        <meshStandardMaterial roughness={0.78} />
      </instancedMesh>
      <instancedMesh
        ref={backs}
        args={[undefined, undefined, n]}
        castShadow
        onPointerMove={(e) => pick(e, false)}
        onPointerOut={() => air.set({ over: null })}
        onClick={(e) => pick(e, true)}
      >
        <boxGeometry args={[1, 0.62, 0.1]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      {[...new Set(plan.seats.map((s) => s.row))].map((row) => {
        const seat = plan.seats.find((s) => s.row === row)
        if (!seat) return null
        return <Words key={row} text={String(row)} p={[-plan.width / 2 + 0.12, 1.66, seat.z]} height={0.1} r={Math.PI / 2} color="#7b8699" />
      })}
    </group>
  )
}

/** First class is not a seat but a suite: its own walls, a bed-length seat and a screen. */
function Suites({ plan, mats }: { plan: CabinPlan; mats: AirMats }) {
  const first = plan.classes.find((k) => k.id === 'first')
  const seats = useMemo(() => plan.seats.filter((s) => s.klass === 'first'), [plan])
  const shell = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.5, metalness: 0.15 }), [])
  const screen = useMemo(() => new THREE.MeshStandardMaterial({ color: '#06202a', emissive: '#4FA8FF', emissiveIntensity: 0.9, roughness: 0.3 }), [])
  useEffect(() => () => { shell.dispose(); screen.dispose() }, [shell, screen])
  if (!first) return null
  return (
    <group>
      {seats.map((s) => (
        <group key={s.id} position={[s.x, 0, s.z]}>
          {/* Three sides and a door's worth of gap, so it reads as a room. */}
          <B p={[-first.wide / 2 - 0.04, 0.78, 0]} s={[0.08, 1.56, first.pitch * 0.92]} m={shell} />
          <B p={[first.wide / 2 + 0.04, 0.78, 0]} s={[0.08, 1.56, first.pitch * 0.55]} m={shell} />
          <B p={[0, 0.78, -first.pitch / 2]} s={[first.wide + 0.16, 1.56, 0.08]} m={shell} />
          {/* The bed the seat lies flat into, and the screen at the end of it. */}
          <B p={[0, 0.3, 0.12]} s={[first.wide - 0.1, 0.16, first.pitch * 0.8]} m={mats.seat} />
          <mesh position={[0, 0.95, -first.pitch / 2 + 0.07]} material={screen}>
            <planeGeometry args={[first.wide * 0.7, 0.44]} />
          </mesh>
          <Words text="THE RESIDENCE" p={[0, 1.42, -first.pitch / 2 + 0.07]} height={0.08} color="#FFB547" glow={1.2} />
        </group>
      ))}
    </group>
  )
}

/** The flight between the three ways of looking at the cabin. */
function Look({ plan, still }: { plan: CabinPlan; still: boolean }) {
  const camera = useThree((s) => s.camera)
  const view = useAir((s) => s.cabinView)
  const klass = useAir((s) => s.klass)
  const sitting = useAir((s) => s.sitting)
  const pose = useRef(new THREE.Vector3())
  const aim = useRef(new THREE.Vector3())
  const started = useRef(false)

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const seat = sitting ? seatBy(plan, sitting) : null
    const shot = shotFor(plan, view, klass, seat)
    const want = new THREE.Vector3(...shot.pos)
    const at = new THREE.Vector3(...shot.look)
    if (!started.current || still) {
      pose.current.copy(want)
      aim.current.copy(at)
      started.current = true
    } else {
      // Slower on the way in than on the way out, so arriving in a seat feels like landing in it.
      const ease = Math.min(1, dt * (view === 'seat' ? 1.9 : 2.6))
      pose.current.lerp(want, ease)
      aim.current.lerp(at, ease)
    }
    camera.position.copy(pose.current)
    camera.lookAt(aim.current)
    if (camera instanceof THREE.PerspectiveCamera) {
      const fov = camera.fov + (shot.fov - camera.fov) * Math.min(1, dt * 2.4)
      if (Math.abs(fov - camera.fov) > 0.01) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
  })
  return null
}

export default function CabinWorld({ flight, still }: { flight: Flight | null; still: boolean }) {
  const mats = useAirMats()
  const plan = useMemo(() => (flight ? cabinPlan(flight) : null), [flight])
  const view = useAir((s) => s.cabinView)
  const [mounted] = useState(() => true)
  useEffect(() => () => air.set({ over: null, overClass: null }), [flight])
  return (
    <group>
      <Ready />
      <Sky />
      {plan && mounted ? (
        <>
          <Hull plan={plan} view={view} mats={mats} />
          <Tube plan={plan} mats={mats} />
          <Suites plan={plan} mats={mats} />
          <Seats plan={plan} />
          <Zones plan={plan} />
          <Look plan={plan} still={still} />
        </>
      ) : (
        <>
          <hemisphereLight args={['#eef4ff', '#38404f', 1.2]} />
          <Words text="No flight chosen yet" p={[0, 1.6, -3]} height={0.3} color="#8fa4bf" glow={0.8} />
        </>
      )}
    </group>
  )
}
