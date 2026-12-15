// Choosing a seat. The aircraft is first seen whole, from above the clouds, with its roof turned
// to glass: every class lights up with what it costs. Tap one and the camera flies down into the
// best seat in it; tap a seat and it flies into that. From the seat you see out of its own window,
// so nobody books a seat without knowing what they will be looking at.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { wingGeometry } from './aero'
import CabinWalker from './CabinWalker'
import { cabinPlan, seatBy, type CabinPlan } from '../data/cabin'
import type { Flight } from '../data/flights'
import { air, takeSeat, useAir } from '../store'
import { freeIn, fromPrice, roofGlass, shotFor, zoneOf, type CabinView } from './cabinView'
import { useBudget } from './budget'
import { useWaves } from './staged'
import { useAirMats, type AirMats } from './mats'
import { B, C, Ready, span, Words } from './parts'

const FREE = new THREE.Color('#9fb6cf')
const TAKEN = new THREE.Color('#3b4453')
const MINE = new THREE.Color('#3EE6D2')
const OVER = new THREE.Color('#FFB547')
/** A class that is lit because the pointer is over it. */
const LIT = new THREE.Color('#cfe4ff')

/** Sky and cloud deck: what the aircraft is flying above, and what the window looks out on. */
function Sky() {
  const { clouds, lite } = useBudget()
  const puffCount = lite ? 18 : 46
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
  const sun = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff6e0' }), [])
  const glare = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.22 }), [])
  useEffect(() => () => { dome.dispose(); cloud.dispose(); sun.dispose(); glare.dispose() }, [dome, cloud, sun, glare])
  const puffs = useMemo(
    () =>
      Array.from({ length: puffCount }, (_, i) => ({
        x: Math.sin(i * 2.4) * 160 + ((i * 53) % 90) - 45,
        y: -34 - ((i * 17) % 16),
        z: ((i * 71) % 420) - 150,
        r: 14 + ((i * 29) % 18),
      })),
    [puffCount],
  )
  // The cloudscape slides aft, which is what makes the aircraft look as though it is flying.
  const drift = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (!drift.current) return
    drift.current.position.z -= dt * 7
    if (drift.current.position.z < -420) drift.current.position.z = 0
  })
  return (
    <group>
      <mesh material={dome} renderOrder={-1}>
        <sphereGeometry args={[520, 24, 16]} />
      </mesh>
      {/* The sun, low and ahead, with its glare. */}
      <mesh position={[-180, 60, 380]} material={sun}>
        <sphereGeometry args={[16, 20, 16]} />
      </mesh>
      <mesh position={[-180, 60, 379]} material={glare}>
        <sphereGeometry args={[52, 20, 16]} />
      </mesh>
      <group ref={drift}>
        {puffs.map((p, i) => (
          <group key={i}>
            <mesh position={[p.x, p.y, p.z]} material={cloud} scale={[1, 0.42, 1]}>
              <sphereGeometry args={[p.r, 10, 8]} />
            </mesh>
            {/* A second deck of cloud, further down and further out, for depth. */}
            {clouds > 1 && (
              <mesh position={[p.x * 1.7, p.y - 46, p.z + 210]} material={cloud} scale={[1.4, 0.3, 1.4]}>
                <sphereGeometry args={[p.r, 8, 6]} />
              </mesh>
            )}
          </group>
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
  const wingGeo = useMemo(() => wingGeometry(wing / 2, R * 3.2, R * 1.1, R * 3.0, 0.32), [wing, R])
  const stabGeo = useMemo(() => wingGeometry(wing * 0.2, R * 1.9, R * 0.7, R * 1.5, 0.22), [wing, R])
  const finGeo = useMemo(() => wingGeometry(R * 3.0, R * 2.6, R * 1.1, R * 2.1, 0.26), [R])
  useEffect(() => () => [wingGeo, stabGeo, finGeo].forEach((g) => g.dispose()), [wingGeo, stabGeo, finGeo])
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
      {/* Wings, engines and tail, cut from the same pattern as the aircraft on the stand. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0.55, mid + L * 0.02]} rotation-z={side * 0.055} scale={[side, 1, 1]}>
          <mesh geometry={wingGeo} material={paint} />
          {/* Winglet, turned up at the tip. */}
          <mesh position={[wing / 2 - 0.1, 0.9, -R * 2.2]} rotation-z={-0.42} material={livery}>
            <boxGeometry args={[0.22, 2.4, R * 1.3]} />
          </mesh>
          {/* Engine, slung forward on its pylon. */}
          <group position={[wing * 0.22, -R * 0.75, R * 2.2]}>
            <mesh position={[0, R * 0.5, -R * 0.8]} material={paint}>
              <boxGeometry args={[0.36, R * 1.0, R * 1.8]} />
            </mesh>
            <mesh rotation-x={Math.PI / 2} material={livery}>
              <cylinderGeometry args={[R * 0.5, R * 0.45, R * 2.1, 22, 1, true]} />
            </mesh>
            <mesh position={[0, 0, R * 1.05]} rotation-x={Math.PI / 2} material={trim}>
              <torusGeometry args={[R * 0.48, R * 0.06, 10, 24]} />
            </mesh>
            <mesh position={[0, 0, R * 0.92]} rotation-x={-Math.PI / 2} material={mats.dark}>
              <cylinderGeometry args={[R * 0.45, R * 0.4, 0.1, 22]} />
            </mesh>
          </group>
        </group>
      ))}
      {/* Tailplane and swept fin. */}
      {[-1, 1].map((side) => (
        <group key={`t${side}`} position={[0, 1.5, L + 3.2]} rotation-z={side * 0.08} scale={[side, 1, 1]}>
          <mesh geometry={stabGeo} material={paint} />
        </group>
      ))}
      <group position={[0, 1.1 + R * 0.6, L + 2.6]} rotation-z={Math.PI / 2}>
        <mesh geometry={finGeo} material={livery} />
      </group>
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
  const klass = useAir((s) => s.klass)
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
            {/* A band of light along the floor and the bins, so a class is a lit stretch of the
                aircraft rather than a label hanging over it. */}
            <group position={[0, 0, zone.mid]}>
              {[-1, 1].map((side) => (
                <mesh key={side} position={[side * (plan.width / 2 + 0.22), 0.04, 0]} rotation-x={-Math.PI / 2}>
                  <planeGeometry args={[0.3, zone.deep - 0.4]} />
                  <meshBasicMaterial color={k.id === 'first' ? '#FFB547' : k.id === 'business' ? '#9B7BFF' : '#4FA8FF'} transparent opacity={lit ? 0.95 : 0.4} />
                </mesh>
              ))}
              {[-1, 1].map((side) => (
                <mesh key={`b${side}`} position={[side * (plan.width / 2 - 0.46), 1.68, 0]} rotation-y={(side * Math.PI) / 2}>
                  <planeGeometry args={[zone.deep - 0.4, 0.06]} />
                  <meshBasicMaterial color={k.id === 'first' ? '#FFB547' : k.id === 'business' ? '#9B7BFF' : '#4FA8FF'} transparent opacity={lit ? 0.9 : 0.35} />
                </mesh>
              ))}
              {/* A divider across the aircraft at the front of the class. Not while you are
                  walking the aisle, or you would walk straight through a wall. */}
              {view !== 'walk' && (
              <mesh position={[0, 1.0, -zone.deep / 2]}>
                <boxGeometry args={[plan.width + 0.2, 2.0, 0.06]} />
                <meshStandardMaterial color="#1b2432" roughness={0.6} transparent opacity={0.5} />
              </mesh>
              )}
            </group>
            {/* The lid that catches a tap on a whole class. It only exists while you are looking
                down at the aircraft: once you are inside a class, taps must reach its seats. */}
            {view === 'above' && (
              <mesh
                position={[0, 2.6, zone.mid]}
                onPointerOver={(e) => { e.stopPropagation(); air.set({ overClass: k.id }) }}
                onPointerOut={() => air.get().overClass === k.id && air.set({ overClass: null })}
                onClick={(e) => {
                  e.stopPropagation()
                  // Fly down into the class. Which seat is yours is the next decision, not this one.
                  air.set({ klass: k.id, cabinView: 'class', overClass: null })
                }}
              >
                <boxGeometry args={[plan.width + 1.2, 1.6, zone.deep]} />
                <meshBasicMaterial color={k.id === 'first' ? '#FFB547' : '#4FA8FF'} transparent opacity={lit ? 0.14 : 0.02} depthWrite={false} />
              </mesh>
            )}
            {/* The price, standing over its own stretch of the aircraft. */}
            <group position={[0, lit ? 4.4 : 3.8, zone.mid]}>
              <Words text={k.name.toUpperCase()} p={[0, 0.5, 0]} height={lit ? 0.62 : 0.46} color={lit ? '#ffffff' : '#cfe4ff'} glow={lit ? 1.8 : 0.9} />
              <Words text={free ? `from ₹${fromPrice(plan, k.id).toLocaleString('en-IN')}` : 'full'} p={[0, -0.16, 0]} height={lit ? 0.46 : 0.34} color={free ? (lit ? '#3EE6D2' : '#8fd3ff') : '#ff9c8f'} glow={lit ? 1.6 : 0.8} />
              {lit && view === 'above' && <Words text={`${free} seats left · tap to look inside`} p={[0, -0.6, 0]} height={0.26} color="#e7f2ff" glow={1.2} />}
              {view === 'class' && klass === k.id && <Words text="tap a seat to sit in it" p={[0, -0.6, 0]} height={0.26} color="#3EE6D2" glow={1.4} />}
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
  const heads = useRef<THREE.InstancedMesh>(null)
  const arms = useRef<THREE.InstancedMesh>(null)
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
      // The back leans, the way a seat back does.
      m.makeRotationX(-0.14)
      m.scale(new THREE.Vector3(w, 1, 1))
      m.setPosition(seat.x, 0.78, seat.z - 0.22)
      backs.current?.setMatrixAt(i, m)
      m.makeScale(w * 0.86, 1, 1)
      m.setPosition(seat.x, 1.1, seat.z - 0.27)
      heads.current?.setMatrixAt(i, m)
      // One pair of armrests per seat, as a single thin bar each side.
      m.makeScale(1, 1, 1)
      m.setPosition(seat.x, 0.62, seat.z - 0.04)
      arms.current?.setMatrixAt(i, m)
    })
    if (bases.current) bases.current.instanceMatrix.needsUpdate = true
    if (backs.current) backs.current.instanceMatrix.needsUpdate = true
    if (heads.current) heads.current.instanceMatrix.needsUpdate = true
    if (arms.current) arms.current.instanceMatrix.needsUpdate = true
  }, [plan])

  useLayoutEffect(() => {
    plan.seats.forEach((seat, i) => {
      const colour = seat.id === chosen ? MINE : seat.taken ? TAKEN : seat.id === over ? OVER : seat.klass === overClass ? LIT : FREE
      backs.current?.setColorAt(i, colour)
      bases.current?.setColorAt(i, colour)
      heads.current?.setColorAt(i, colour)
    })
    if (backs.current?.instanceColor) backs.current.instanceColor.needsUpdate = true
    if (bases.current?.instanceColor) bases.current.instanceColor.needsUpdate = true
    if (heads.current?.instanceColor) heads.current.instanceColor.needsUpdate = true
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
      {/* The seat pan is the bigger target from above, so it takes taps as well as the back. */}
      <instancedMesh
        ref={bases}
        args={[undefined, undefined, n]}
        castShadow
        receiveShadow
        onPointerMove={(e) => pick(e, false)}
        onPointerOut={() => air.set({ over: null })}
        onClick={(e) => pick(e, true)}
      >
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
        <boxGeometry args={[1, 0.62, 0.12]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      {/* Headrest and armrests: what makes a box read as a seat. */}
      <instancedMesh ref={heads} args={[undefined, undefined, n]} castShadow>
        <boxGeometry args={[1, 0.22, 0.14]} />
        <meshStandardMaterial roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[undefined, undefined, n]}>
        <boxGeometry args={[0.06, 0.07, 0.44]} />
        <meshStandardMaterial color="#1b2432" roughness={0.5} metalness={0.3} />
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
  const timber = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 0.45, metalness: 0.1 }), [])
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c8a24a', roughness: 0.25, metalness: 1 }), [])
  const linen = useMemo(() => new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.9 }), [])
  const lampMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff3d8', emissive: '#ffd79a', emissiveIntensity: 2.4, roughness: 0.5 }), [])
  const tile = useMemo(() => new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.25, metalness: 0.2 }), [])
  useEffect(
    () => () => [shell, screen, timber, gold, linen, lampMat, tile].forEach((m) => m.dispose()),
    [shell, screen, timber, gold, linen, lampMat, tile],
  )
  if (!first) return null
  // The Residence sits ahead of the first-class suites, in the nose.
  const front = seats.length ? Math.min(...seats.map((s) => s.z)) - first.pitch : 2
  return (
    <group>
      {seats.map((s) => (
        <group key={s.id} position={[s.x, 0, s.z]}>
          {/* Three sides and a door's worth of gap, so it reads as a room. */}
          <B p={[-first.wide / 2 - 0.04, 0.78, 0]} s={[0.08, 1.56, first.pitch * 0.92]} m={shell} />
          <B p={[first.wide / 2 + 0.04, 0.78, 0]} s={[0.08, 1.56, first.pitch * 0.55]} m={shell} />
          <B p={[0, 0.78, -first.pitch / 2]} s={[first.wide + 0.16, 1.56, 0.08]} m={shell} />
          {/* Timber trim and a brass rail along the suite wall. */}
          <B p={[-first.wide / 2 - 0.09, 1.0, 0]} s={[0.03, 0.12, first.pitch * 0.9]} m={timber} />
          <B p={[-first.wide / 2 - 0.1, 0.52, 0]} s={[0.03, 0.04, first.pitch * 0.9]} m={gold} />
          {/* The seat lies flat into a made bed, with a turned-down cover. */}
          <B p={[0, 0.3, 0.12]} s={[first.wide - 0.1, 0.16, first.pitch * 0.8]} m={mats.seat} />
          <B p={[0, 0.39, 0.3]} s={[first.wide - 0.16, 0.04, first.pitch * 0.42]} m={linen} />
          <B p={[0, 0.44, -first.pitch * 0.24]} s={[first.wide * 0.5, 0.1, 0.26]} m={linen} />
          {/* A screen on the bulkhead, a reading lamp and a tray table. */}
          <mesh position={[0, 0.95, -first.pitch / 2 + 0.07]} material={screen}>
            <planeGeometry args={[first.wide * 0.7, 0.44]} />
          </mesh>
          <B p={[first.wide / 2 - 0.06, 0.62, -first.pitch * 0.3]} s={[0.3, 0.04, 0.4]} m={timber} />
          <mesh position={[first.wide / 2 - 0.06, 0.78, -first.pitch * 0.3]} material={lampMat}>
            <sphereGeometry args={[0.055, 10, 8]} />
          </mesh>
          <pointLight position={[first.wide / 2 - 0.06, 0.82, -first.pitch * 0.3]} color="#ffd79a" intensity={2.4} distance={2.4} decay={2} />
          <Words text="SUITE" p={[0, 1.42, -first.pitch / 2 + 0.07]} height={0.08} color="#FFB547" glow={1.2} />
        </group>
      ))}

      {/* The Residence: a sitting room, a bedroom and a shower, right in the nose. */}
      <group position={[0, 0, front]}>
        <B p={[0, 1.1, 0.2]} s={[plan.width + 0.2, 2.2, 0.08]} m={shell} />
        <Words text="THE RESIDENCE" p={[0, 1.55, 0.16]} height={0.16} color="#FFB547" glow={1.6} />
        <B p={[0, 0.02, -2.2]} s={[plan.width - 0.3, 0.04, 4.4]} m={timber} />

        {/* Sitting room: a long sofa, a low table and a big screen. */}
        <group position={[-plan.width / 4, 0, -1.1]}>
          <B p={[0, 0.3, 0]} s={[1.5, 0.3, 0.6]} m={mats.seat} />
          <B p={[0, 0.62, -0.26]} s={[1.5, 0.5, 0.12]} m={mats.seat} />
          <B p={[-0.76, 0.52, 0]} s={[0.1, 0.34, 0.6]} m={timber} />
          <B p={[0.76, 0.52, 0]} s={[0.1, 0.34, 0.6]} m={timber} />
          <B p={[0, 0.3, 0.7]} s={[0.9, 0.06, 0.42]} m={timber} />
          <mesh position={[0, 0.34, 0.7]} material={gold}>
            <cylinderGeometry args={[0.07, 0.07, 0.12, 12]} />
          </mesh>
        </group>
        <mesh position={[plan.width / 4, 1.1, -0.1]} rotation-y={-0.5} material={screen}>
          <planeGeometry args={[1.1, 0.64]} />
        </mesh>

        {/* Bedroom: a double bed under a reading light, behind a timber screen. */}
        <group position={[plan.width / 4, 0, -2.6]}>
          <B p={[0, 0.26, 0]} s={[1.3, 0.3, 2.0]} m={timber} />
          <B p={[0, 0.44, 0]} s={[1.24, 0.14, 1.94]} m={linen} />
          <B p={[0, 0.54, -0.8]} s={[1.0, 0.12, 0.3]} m={linen} />
          <B p={[0, 0.9, -1.04]} s={[1.3, 0.8, 0.06]} m={mats.seat} />
          <mesh position={[0, 1.2, -1.0]} material={lampMat}>
            <boxGeometry args={[0.7, 0.05, 0.05]} />
          </mesh>
          <pointLight position={[0, 1.15, -0.9]} color="#ffd79a" intensity={3.4} distance={3.4} decay={2} />
        </group>
        <B p={[0.1, 1.0, -1.7]} s={[0.06, 2.0, 1.2]} m={timber} />

        {/* Shower room: a glazed cubicle with a rose and a tiled floor. */}
        <group position={[-plan.width / 4 - 0.1, 0, -3.3]}>
          <B p={[0, 0.01, 0]} s={[1.1, 0.03, 1.1]} m={tile} />
          <mesh position={[0, 1.05, 0.54]} material={mats.glass}>
            <planeGeometry args={[1.1, 2.1]} />
          </mesh>
          <mesh position={[0.54, 1.05, 0]} rotation-y={Math.PI / 2} material={mats.glass}>
            <planeGeometry args={[1.1, 2.1]} />
          </mesh>
          <mesh position={[0, 1.95, -0.2]} rotation-x={Math.PI / 2} material={gold}>
            <cylinderGeometry args={[0.1, 0.1, 0.06, 14]} />
          </mesh>
          <C p={[-0.4, 1.1, -0.5]} r={0.02} h={1.6} m={gold} />
          <Words text="SHOWER" p={[0, 2.2, 0]} height={0.1} color="#9fd8ff" glow={1.1} />
        </group>

        <pointLight position={[0, 1.9, -1.8]} color="#ffe6c4" intensity={9} distance={9} decay={2} />
      </group>
    </group>
  )
}

/** The traveller, once they have sat down: seen from behind, as everywhere else in the terminal. */
function Sitter({ plan }: { plan: CabinPlan }) {
  const sitting = useAir((s) => s.sitting)
  const seat = sitting ? seatBy(plan, sitting) : null
  if (!seat) return null
  return (
    <group position={[seat.x, 0, seat.z]}>
      <mesh position={[0, 0.78, -0.04]} castShadow>
        <capsuleGeometry args={[0.2, 0.42, 4, 12]} />
        <meshStandardMaterial color="#2f4f72" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.18, -0.05]} castShadow>
        <sphereGeometry args={[0.145, 16, 12]} />
        <meshStandardMaterial color="#d8a87c" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.23, -0.08]}>
        <sphereGeometry args={[0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        <meshStandardMaterial color="#1b1512" roughness={1} />
      </mesh>
      {/* Knees, out towards the seat in front. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.1, 0.52, 0.22]} rotation-x={Math.PI / 2}>
          <capsuleGeometry args={[0.08, 0.34, 4, 8]} />
          <meshStandardMaterial color="#20262f" roughness={0.95} />
        </mesh>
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
    // Walking the aisle, the walker drives the camera; this keeps its hands off it.
    if (view === 'walk') {
      started.current = false
      return
    }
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
      // From the real time since the last frame, so the flight into a seat takes as long on a slow
      // machine as on a fast one instead of crawling.
      const ease = 1 - Math.exp(-(view === 'seat' ? 1.9 : 2.6) * raw)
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
  const built = useWaves(3, still)
  useEffect(() => () => air.set({ over: null, overClass: null }), [flight])
  return (
    <group>
      <Ready />
      <Sky />
      {plan && mounted ? (
        <>
          {/* The aircraft and its seats first: that is what the visitor came to look at. */}
          <Hull plan={plan} view={view} mats={mats} />
          <Tube plan={plan} mats={mats} />
          <Seats plan={plan} />
          <Look plan={plan} still={still} />
          {/* Then the fittings and the people, a wave a frame, so the tab keeps answering. */}
          {built > 1 && <Zones plan={plan} />}
          {built > 2 && (
            <>
              <Suites plan={plan} mats={mats} />
              <Sitter plan={plan} />
              <CabinWalker plan={plan} mats={mats} still={still} />
            </>
          )}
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
