// The gate end of the concourse: the lounge you wait in, the board counting the boarding down,
// and the bus that pulls up outside to take you to the aircraft.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clock } from '../data/flights'
import { air, useAir } from '../store'
import { APRON_FROM } from './airfield'
import type { AirMats } from './mats'
import { B, C, span, Words, type Vec3 } from './parts'
import { arriveAt, ARRIVE_SECONDS, BUS_STOP, type Pose } from './ride'
import { HALL } from './terminal'

/** A row of linked lounge seats. */
function SeatRow({ p, mats, n = 6, r = 0 }: { p: Vec3; mats: AirMats; n?: number; r?: number }) {
  return (
    <group position={p} rotation-y={r}>
      <B p={[0, 0.2, 0]} s={[n * 0.62, 0.08, 0.5]} m={mats.steel} />
      {span(2, -n * 0.28, n * 0.28).map((x) => <C key={x} p={[x, 0.1, 0]} r={0.04} h={0.2} m={mats.steel} />)}
      {span(n, -n * 0.28, n * 0.28).map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <B p={[0, 0.46, 0]} s={[0.54, 0.08, 0.5]} m={mats.seat} />
          <B p={[0, 0.72, -0.25]} s={[0.54, 0.52, 0.07]} m={mats.seat} />
          <B p={[0.3, 0.6, 0]} s={[0.05, 0.05, 0.46]} m={mats.steel} />
        </group>
      ))}
    </group>
  )
}

/** The apron bus: a flat, wide thing with a lot of glass and two doors. */
export function Bus({ pose, open, mats }: { pose: Pose; open: boolean; mats: AirMats }) {
  const doors = useRef<THREE.Group>(null)
  const left = useRef<THREE.Mesh>(null)
  const right = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    const want = open ? 0.62 : 0
    for (const d of [left.current, right.current]) {
      if (!d) continue
      const sign = d === left.current ? -1 : 1
      d.position.x += (sign * (0.75 + want) - d.position.x) * Math.min(1, dt * 5)
    }
  })
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f6fae', roughness: 0.4, metalness: 0.25 }), [])
  const roof = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e9edf2', roughness: 0.5 }), [])
  // A lit bus at dusk, or you would never pick it out through the terminal's glass.
  const lit = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff4de', emissive: '#ffe3ad', emissiveIntensity: 2.2, roughness: 0.6 }), [])
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 3.4, roughness: 0.4 }), [])
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5a0f0b', emissive: '#ff3b30', emissiveIntensity: 2.2, roughness: 0.5 }), [])
  useEffect(() => () => { lit.dispose(); lamp.dispose(); tail.dispose() }, [lit, lamp, tail])
  return (
    <group position={[pose.x, 0, pose.z]} rotation-y={pose.angle}>
      <B p={[0, 1.7, 0]} s={[3.1, 1.9, 11.5]} m={body} />
      <B p={[0, 2.78, 0]} s={[3.14, 0.3, 11.5]} m={roof} />
      {/* Glass down both sides and across the front. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.57, 2.0, 0]} rotation-y={Math.PI / 2} material={mats.glass}>
          <planeGeometry args={[10.6, 1.2]} />
        </mesh>
      ))}
      <mesh position={[0, 2.0, 5.78]} material={mats.glass}><planeGeometry args={[2.9, 1.2]} /></mesh>
      {/* The two doors on the terminal side, which slide apart. */}
      <group ref={doors} position={[-1.6, 1.6, 1.2]}>
        <mesh ref={left} position={[-0.75, 0, 0]} rotation-y={Math.PI / 2} material={mats.glass}><planeGeometry args={[1.4, 1.8]} /></mesh>
        <mesh ref={right} position={[0.75, 0, 0]} rotation-y={Math.PI / 2} material={mats.glass}><planeGeometry args={[1.4, 1.8]} /></mesh>
      </group>
      {[-1, 1].map((s) => span(2, -3.6, 3.6).map((z) => (
        <mesh key={`${s}${z}`} position={[s * 1.5, 0.45, z]} rotation-z={Math.PI / 2} material={mats.rubber}>
          <cylinderGeometry args={[0.45, 0.45, 0.28, 16]} />
        </mesh>
      )))}
      <Words text="AURA APRON" p={[-1.58, 1.0, -2]} height={0.26} r={-Math.PI / 2} color="#dceeff" />
      {/* Interior lights, a lit destination sign over the windscreen, and headlamps. */}
      <B p={[0, 2.6, 0]} s={[2.6, 0.08, 10.4]} m={lit} />
      <pointLight position={[0, 2.3, 0]} color="#ffe3ad" intensity={16} distance={14} decay={2} />
      <B p={[0, 2.5, 5.7]} s={[2.2, 0.42, 0.08]} m={lit} />
      <Words text="TO THE AIRCRAFT" p={[0, 2.5, 5.76]} height={0.26} color="#2b1d08" />
      {[-1, 1].map((s2) => (
        <group key={`lamp${s2}`}>
          <B p={[s2 * 1.0, 1.0, 5.78]} s={[0.5, 0.3, 0.08]} m={lamp} />
          <pointLight position={[s2 * 1.0, 1.0, 6.2]} color="#fff6e2" intensity={9} distance={22} decay={2} />
        </group>
      ))}
      {/* Tail lights, so it reads as a vehicle from behind as well. */}
      {[-1, 1].map((s2) => (
        <B key={`tail${s2}`} p={[s2 * 1.0, 1.0, -5.78]} s={[0.5, 0.26, 0.08]} m={tail} />
      ))}
    </group>
  )
}

/** The gate: its desk is in the concourse, its lounge and its window are behind it. */
export function GateEnd({ mats }: { mats: AirMats }) {
  const flight = useAir((s) => s.flight)
  const busHere = useAir((s) => s.busHere)
  const riding = useAir((s) => s.step === 'bus')
  const paid = useAir((s) => s.paid)
  const started = useRef<number | null>(null)
  const [pose, setPose] = useState<Pose>(() => arriveAt(0))

  useFrame(({ clock: c }) => {
    // The bus is called once the fare is paid and the visitor is at the gate.
    if (!paid) {
      started.current = null
      if (busHere) air.set({ busHere: false })
      return
    }
    if (started.current === null) started.current = c.elapsedTime
    const since = c.elapsedTime - started.current
    if (riding) return
    const t = Math.min(1, since / ARRIVE_SECONDS)
    setPose(arriveAt(t))
    if (t >= 1 && !busHere) air.set({ busHere: true })
  })

  const glow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0b0d12', emissive: '#ffd27a', emissiveIntensity: 1.4, roughness: 0.4 }), [])
  return (
    <group>
      {/* Carpet, so the lounge reads as somewhere to sit. */}
      <mesh position={[0, 0.005, HALL.back + 13]} rotation-x={-Math.PI / 2} material={mats.carpet} receiveShadow>
        <planeGeometry args={[HALL.half * 2 - 2, 24]} />
      </mesh>
      {span(3, -12, 12).map((x) => (
        <group key={x}>
          <SeatRow p={[x, 0, HALL.back + 9]} mats={mats} />
          <SeatRow p={[x, 0, HALL.back + 15]} mats={mats} r={Math.PI} />
        </group>
      ))}
      {/* The boarding board over the gate door. */}
      <group position={[0, 3.6, HALL.back + 0.4]}>
        <B p={[0, 0, 0]} s={[9, 2.2, 0.16]} m={mats.board} />
        <B p={[0, 0, -0.1]} s={[9, 2.2, 0.03]} m={glow} />
        {flight ? (
          <>
            <Words text={`${flight.number}  ·  ${flight.to.city.toUpperCase()}`} p={[0, 0.55, 0.1]} height={0.42} color="#ffd27a" glow={1.5} />
            <Words text={`${clock(flight.departs)}   GATE ${flight.gate}   STAND ${flight.stand}`} p={[0, -0.05, 0.1]} height={0.3} color="#e6f2ff" glow={1.1} />
            <Words text={busHere ? 'BUS AT THE GATE — BOARD NOW' : paid ? 'BUS ON ITS WAY' : 'PAY AT THE COUNTER TO BOARD'} p={[0, -0.62, 0.1]} height={0.26} color={busHere ? '#3EE6D2' : '#ffb0a0'} glow={1.3} />
          </>
        ) : (
          <Words text="NO FLIGHT YET" p={[0, 0, 0.1]} height={0.4} color="#8795ab" glow={0.8} />
        )}
      </group>
      {/* The gate door itself, out onto the apron. It slides aside once the bus is at the kerb. */}
      {[-1, 1].map((side) => (
        <B key={side} p={[side * (busHere ? 3.3 : 1.1), 1.4, HALL.back + 0.1]} s={[2.2, 2.8, 0.1]} m={busHere ? glow : mats.dark} />
      ))}
      {/* A floodlight on the kerb, so the bus is lit as well as lit up. */}
      <C p={[-6.5, 4, HALL.back - 5]} r={0.12} h={8} m={mats.steel} />
      <spotLight position={[-6.5, 8, HALL.back - 5]} target-position={[BUS_STOP.x, 0, BUS_STOP.z]} angle={0.8} penumbra={0.5} intensity={120} distance={40} decay={2} color="#fff0d2" />
      <Words text="TO THE APRON" p={[0, 2.5, HALL.back - 0.02]} height={0.26} color="#0b0d12" />
      {/* The bus outside, and the steps waiting beside it. */}
      {paid && <Bus pose={riding ? BUS_STOP : pose} open={busHere && !riding} mats={mats} />}
      <mesh position={[0, 0.02, APRON_FROM - 6]} rotation-x={-Math.PI / 2} material={mats.apron}>
        <planeGeometry args={[70, 16]} />
      </mesh>
    </group>
  )
}
