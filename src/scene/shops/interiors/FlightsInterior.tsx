import { useEffect, useRef } from 'react'
import { useFrame } from '../../cityFrame'
import * as THREE from 'three'
import type { Vec3 } from '../../../data/categories'
import { useMats } from '../../materials'
import { BODY_FONT, DISPLAY_FONT, canvasTexture, makeLabelTexture, makePosterTexture, makeSignTexture, redraw } from '../../signage'
import { Panel, Pedestal, Person, Stanchions, useOwned } from '../kit'

// Invented airlines. Swap for real partners later.
interface Livery {
  name: string
  code: string
  body: string
  tail: string
  stripe: string
}
const AIRLINES: Record<'peacock' | 'monsoon' | 'saffron' | 'lotus', Livery> = {
  peacock: { name: 'Peacock Air', code: 'PK', body: '#f7f4ee', tail: '#0f6e7a', stripe: '#1f8fa0' },
  monsoon: { name: 'Monsoon Jet', code: 'MJ', body: '#eef2f6', tail: '#27407a', stripe: '#3b7fd1' },
  saffron: { name: 'Saffron Skies', code: 'SS', body: '#fbf3e6', tail: '#e0731f', stripe: '#f2a922' },
  lotus: { name: 'Lotus Airways', code: 'LA', body: '#f8f1f4', tail: '#b0336b', stripe: '#e06a9c' },
}

type Kind = 'narrow' | 'wide' | 'turboprop' | 'regional'
const SPEC: Record<Kind, { L: number; R: number; span: number; sweep: number; highWing: boolean; tTail: boolean }> = {
  narrow: { L: 2.8, R: 0.17, span: 2.6, sweep: 0.45, highWing: false, tTail: false },
  wide: { L: 3.5, R: 0.24, span: 3.3, sweep: 0.5, highWing: false, tTail: false },
  turboprop: { L: 2.3, R: 0.14, span: 2.7, sweep: 0.05, highWing: true, tTail: true },
  regional: { L: 2.4, R: 0.14, span: 2.0, sweep: 0.35, highWing: false, tTail: true },
}

/** A display model of an airliner, nose towards +x, in an invented livery with the airline's name on both sides. */
function Aircraft({ kind, livery, spin = true }: { kind: Kind; livery: Livery; spin?: boolean }) {
  const { L, R, span, sweep, highWing, tTail } = SPEC[kind]
  const props = useRef<THREE.Group>(null)
  const own = useOwned(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: livery.body, roughness: 0.3, metalness: 0.15 }),
      tail: new THREE.MeshStandardMaterial({ color: livery.tail, roughness: 0.4 }),
      stripe: new THREE.MeshStandardMaterial({ color: livery.stripe, roughness: 0.4 }),
      engine: new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: 0.35, metalness: 0.5 }),
      glass: new THREE.MeshStandardMaterial({ color: '#16202b', roughness: 0.2 }),
      nameTex: makeLabelTexture({ text: livery.name, color: livery.tail, width: 512, height: 96 }),
    }),
    [livery],
  )
  const name = useOwned(
    () => ({ mat: new THREE.MeshStandardMaterial({ map: own.nameTex, transparent: true, alphaTest: 0.2, roughness: 0.4 }) }),
    [own],
  )
  useFrame((_, dt) => {
    if (spin) props.current?.children.forEach((p) => (p.rotation.x += dt * 14))
  })

  const fus = L * 0.72
  const wingY = highWing ? R * 0.8 : -R * 0.55
  const engineZ = span * 0.27
  return (
    <group>
      {/* Fuselage, nose and tail cone */}
      <mesh rotation-z={Math.PI / 2} material={own.body}>
        <cylinderGeometry args={[R, R, fus, 20]} />
      </mesh>
      <mesh position={[fus / 2, 0, 0]} scale={[1.7, 1, 1]} material={own.body}>
        <sphereGeometry args={[R, 20, 14]} />
      </mesh>
      <mesh position={[-fus / 2 - L * 0.13, R * 0.18, 0]} rotation-z={Math.PI / 2} material={own.body}>
        <cylinderGeometry args={[R * 0.3, R, L * 0.26, 20]} />
      </mesh>
      {/* Cockpit glass, window line, cheatline and name, both sides */}
      <mesh position={[fus / 2 + R * 0.75, R * 0.35, 0]} rotation-z={-0.5} material={own.glass}>
        <boxGeometry args={[R * 0.5, R * 0.22, R * 1.3]} />
      </mesh>
      {[1, -1].map((s) => (
        <group key={s} rotation-y={s > 0 ? 0 : Math.PI}>
          <mesh position={[0, R * 0.32, R * 0.96]} material={own.glass}>
            <boxGeometry args={[fus * 0.9, R * 0.13, 0.01]} />
          </mesh>
          <mesh position={[0, -R * 0.5, R * 0.88]} material={own.stripe}>
            <boxGeometry args={[fus * 1.02, R * 0.22, 0.01]} />
          </mesh>
          <mesh position={[0, -R * 0.08, R * 1.0]} material={name.mat}>
            <planeGeometry args={[fus * 0.62, fus * 0.62 * (96 / 512)]} />
          </mesh>
        </group>
      ))}
      {/* Wings */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[-L * 0.02, wingY, s * span * 0.26]} rotation-y={s * sweep} material={own.body}>
          <boxGeometry args={[L * 0.16, 0.03, span * 0.5]} />
        </mesh>
      ))}
      {/* Engines */}
      {kind === 'regional'
        ? [1, -1].map((s) => (
            <mesh key={s} position={[-fus * 0.38, R * 0.45, s * R * 1.6]} rotation-z={Math.PI / 2} material={own.engine}>
              <cylinderGeometry args={[R * 0.45, R * 0.38, L * 0.16, 14]} />
            </mesh>
          ))
        : [1, -1].map((s) => (
            <group key={s} position={[L * 0.06 - (kind === 'turboprop' ? 0 : Math.abs(sweep) * 0.2), wingY + (highWing ? -R * 0.25 : -R * 0.55), s * engineZ]}>
              <mesh rotation-z={Math.PI / 2} material={own.engine}>
                <cylinderGeometry args={[R * (kind === 'wide' ? 0.62 : 0.48), R * 0.42, L * 0.15, 16]} />
              </mesh>
              <mesh position={[L * 0.075, 0, 0]} rotation-z={Math.PI / 2} material={own.tail}>
                <cylinderGeometry args={[R * (kind === 'wide' ? 0.64 : 0.5), R * (kind === 'wide' ? 0.64 : 0.5), 0.02, 16]} />
              </mesh>
            </group>
          ))}
      {kind === 'turboprop' && (
        <group ref={props}>
          {[1, -1].map((s) => (
            <group key={s} position={[L * 0.06 + L * 0.085, wingY - R * 0.25, s * engineZ]}>
              {[0, 1, 2, 3].map((i) => (
                <mesh key={i} rotation-x={(i * Math.PI) / 4} material={own.glass}>
                  <boxGeometry args={[0.01, 0.42, 0.04]} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      )}
      {/* Tail fin and tailplane */}
      <mesh position={[-fus / 2 - L * 0.14, R + L * 0.08, 0]} rotation-z={0.45} material={own.tail}>
        <boxGeometry args={[L * 0.15, L * 0.18, 0.03]} />
      </mesh>
      <mesh position={[-fus / 2 - L * 0.17, tTail ? R + L * 0.16 : R * 0.3, 0]} material={tTail ? own.tail : own.body}>
        <boxGeometry args={[L * 0.08, 0.02, L * 0.34]} />
      </mesh>
    </group>
  )
}

// Departures board: rows cycle every few seconds, like a flip board.
const FLIGHTS: [string, string, string, string][] = [
  ['06:40', 'PK 212', 'Goa', 'Boarding'],
  ['07:15', 'MJ 488', 'Mumbai', 'On time'],
  ['08:05', 'SS 107', 'Udaipur', 'On time'],
  ['08:50', 'LA 630', 'Leh', 'Delayed 20m'],
  ['09:30', 'PK 340', 'Kochi', 'On time'],
  ['10:10', 'MJ 902', 'Dubai', 'Check-in'],
  ['11:25', 'SS 215', 'Varanasi', 'On time'],
  ['12:00', 'LA 118', 'Srinagar', 'On time'],
  ['13:45', 'MJ 077', 'Singapore', 'Check-in'],
  ['14:20', 'PK 561', 'Bengaluru', 'On time'],
]
const AIRLINE_BY_CODE: Record<string, Livery> = Object.fromEntries(Object.values(AIRLINES).map((a) => [a.code, a]))

function DeparturesBoard({ position }: { position: Vec3 }) {
  const m = useMats()
  const offset = useRef(0)
  const own = useOwned(() => ({
    tex: canvasTexture(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#12100e'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#f3c872'
      ctx.font = `44px ${DISPLAY_FONT}`
      ctx.textBaseline = 'middle'
      ctx.fillText('Departures', 36, 46)
      ctx.font = `600 34px ${BODY_FONT}`
      ctx.fillText('प्रस्थान', 300, 50)
      ctx.fillStyle = 'rgba(251,235,208,0.5)'
      ctx.font = `600 22px ${BODY_FONT}`
      ;['Time', 'Flight', 'To', 'Airline', 'Status'].forEach((t, i) => ctx.fillText(t, [36, 170, 330, 560, 800][i], 100))
      for (let r = 0; r < 6; r++) {
        const [time, code, dest, status] = FLIGHTS[(r + offset.current) % FLIGHTS.length]
        const y = 150 + r * 58
        // Split-flap cells behind each row.
        ctx.fillStyle = r % 2 ? '#1d1a17' : '#24201c'
        ctx.fillRect(24, y - 25, w - 48, 50)
        ctx.fillStyle = '#fbebd0'
        ctx.font = `600 32px ${BODY_FONT}`
        ctx.fillText(time, 36, y)
        ctx.fillText(code, 170, y)
        ctx.fillText(dest, 330, y)
        const airline = AIRLINE_BY_CODE[code.slice(0, 2)]
        ctx.fillStyle = airline.stripe
        ctx.fillText(airline.name, 560, y)
        ctx.fillStyle = status === 'Boarding' ? '#7fe08a' : status.startsWith('Delayed') ? '#ff8a6a' : '#f3c872'
        ctx.fillText(status, 800, y)
      }
    }),
  }))
  useEffect(() => {
    const id = setInterval(() => {
      offset.current = (offset.current + 1) % FLIGHTS.length
      redraw(own.tex)
    }, 3500)
    return () => clearInterval(id)
  }, [own])
  return (
    <group position={position}>
      <mesh position={[0, 0, -0.06]} material={m.iron}>
        <boxGeometry args={[5.3, 2.75, 0.1]} />
      </mesh>
      <Panel map={own.tex} size={[5.1, 2.55]} position={[0, 0, 0]} glow={0.85} frame={false} />
    </group>
  )
}

function Globe({ position }: { position: Vec3 }) {
  const m = useMats()
  const ball = useRef<THREE.Group>(null)
  const own = useOwned(() => {
    const map = canvasTexture(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#2f6f9a'
      ctx.fillRect(0, 0, w, h)
      // Blobby continents, placed by hand to suggest the map.
      ctx.fillStyle = '#e3c27a'
      const blobs: [number, number, number, number][] = [
        [120, 80, 60, 40], [150, 150, 30, 55], [260, 75, 40, 30], [275, 140, 35, 55], [350, 70, 80, 40], [355, 115, 22, 30], [430, 170, 35, 20],
      ]
      for (const [x, y, rx, ry] of blobs) {
        ctx.beginPath()
        ctx.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'
      for (let x = 0; x < w; x += 32) ctx.strokeRect(x, 0, 0.5, h)
    })
    return { map, mat: new THREE.MeshStandardMaterial({ map, roughness: 0.5 }) }
  })
  useFrame((_, dt) => {
    if (ball.current) ball.current.rotation.y += dt * 0.25
  })
  return (
    <group position={position}>
      <mesh position={[0, 0.5, 0]} material={m.wood}>
        <cylinderGeometry args={[0.06, 0.25, 1, 10]} />
      </mesh>
      <group position={[0, 1.45, 0]} rotation-z={0.41}>
        <group ref={ball}>
          <mesh material={own.mat}>
            <sphereGeometry args={[0.42, 32, 20]} />
          </mesh>
        </group>
        <mesh rotation-y={Math.PI / 2} material={m.gold}>
          <torusGeometry args={[0.47, 0.02, 6, 40, Math.PI * 1.4]} />
        </mesh>
      </group>
    </group>
  )
}

/** Sky Bazaar Travels: a small aviation hall with four airliners, a departures board and a check-in desk. */
export default function FlightsInterior() {
  const m = useMats()
  const hanging = useRef<THREE.Group>(null)
  const prop = useRef<THREE.Group>(null)
  const own = useOwned(() => ({
    peacockBoard: makeSignTexture({ title: 'Peacock Air', subtitle: 'Narrow-body · 180 seats', accent: AIRLINES.peacock.stripe, width: 512, height: 128 }),
    lotusBoard: makeSignTexture({ title: 'Lotus Airways', subtitle: 'Regional jet · 76 seats', accent: AIRLINES.lotus.stripe, width: 512, height: 128 }),
    monsoonBoard: makeSignTexture({ title: 'Monsoon Jet', subtitle: 'Wide-body · 300 seats', accent: AIRLINES.monsoon.stripe, width: 512, height: 128 }),
    saffronBoard: makeSignTexture({ title: 'Saffron Skies', subtitle: 'Turboprop · 70 seats', accent: AIRLINES.saffron.stripe, width: 512, height: 128 }),
    goa: makePosterTexture({ title: 'Goa', tagline: 'Fly Peacock Air from ₹3,299', credit: 'Sky Bazaar Travels', top: '#1f8fa0', bottom: '#f2a922', accent: '#fff1c4', motif: 'sun', art: 'poster-goa' }),
    leh: makePosterTexture({ title: 'Leh', tagline: 'Mountains by morning', credit: 'Lotus Airways', top: '#27407a', bottom: '#b0336b', accent: '#f6eadb', motif: 'moon', art: 'poster-leh' }),
    checkin: makeSignTexture({ title: 'Check-in', subtitle: 'All airlines · Web check-in on AURA', accent: '#4fa3d9', width: 768, height: 160 }),
    carpet: new THREE.MeshStandardMaterial({ color: '#1f4f7a', roughness: 0.95 }),
    screen: new THREE.MeshStandardMaterial({ color: '#0d1620', emissive: '#4fa3d9', emissiveIntensity: 0.6 }),
    belt: new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6 }),
    bag: new THREE.MeshStandardMaterial({ color: '#b0336b', roughness: 0.6 }),
  }))

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (hanging.current) {
      hanging.current.rotation.z = Math.sin(t * 0.5) * 0.04
      hanging.current.position.y = 4.2 + Math.sin(t * 0.7) * 0.03
    }
    if (prop.current) prop.current.rotation.y = Math.sin(t * 0.3) * 0.3 + 0.6
  })

  return (
    <group>
      {/* Runner carpet from the door to the desk */}
      <mesh position={[0, 0.01, 0.6]} rotation-x={-Math.PI / 2} material={own.carpet}>
        <planeGeometry args={[2.4, 8.6]} />
      </mesh>

      {/* Back wall: departures board over the check-in desk */}
      <DeparturesBoard position={[0, 3.4, -5.0]} />
      <Panel map={own.checkin} size={[2.6, 0.54]} position={[0, 1.75, -4.98]} glow={0.4} />
      <group position={[0, 0, -3.7]}>
        <mesh position={[0, 0.5, 0]} material={m.wood}>
          <boxGeometry args={[4.2, 1, 0.7]} />
        </mesh>
        <mesh position={[0, 1.03, 0]} material={m.marble}>
          <boxGeometry args={[4.3, 0.06, 0.8]} />
        </mesh>
        {[-1.2, 1.2].map((x) => (
          <mesh key={x} position={[x, 1.25, -0.15]} rotation-x={-0.2} material={own.screen}>
            <boxGeometry args={[0.45, 0.32, 0.04]} />
          </mesh>
        ))}
        {/* Bag belt and a suitcase on the scale */}
        <mesh position={[2.55, 0.25, 0.1]} material={own.belt}>
          <boxGeometry args={[0.8, 0.5, 0.75]} />
        </mesh>
        <mesh position={[2.55, 0.8, 0.1]} material={own.bag}>
          <boxGeometry args={[0.6, 0.62, 0.3]} />
        </mesh>
        <Person position={[-1.2, 0, -0.7]} cloth="#27407a" wear={null} skin="#8d5524" />
        <Person position={[1.2, 0, -0.7]} cloth="#0f6e7a" wear="#0f6e7a" skin="#c68642" />
      </group>
      <Stanchions points={[[-1.6, -2.4], [-1.6, -0.6], [1.6, -0.6], [1.6, -2.4]]} rope="#1f4f7a" />

      {/* Aircraft on plinths either side */}
      <Pedestal position={[-3.8, 0, -1.4]} height={1.1} radius={0.75}>
        <group position={[0, 0.65, 0]} rotation-y={-1.1} rotation-z={0.08}>
          <Aircraft kind="narrow" livery={AIRLINES.peacock} />
        </group>
        <mesh position={[0, 0.32, 0]} material={m.gold}>
          <cylinderGeometry args={[0.03, 0.05, 0.64, 8]} />
        </mesh>
      </Pedestal>
      <Panel map={own.peacockBoard} size={[1.3, 0.33]} position={[-3.8, 0.6, -0.68]} rotationY={0.25} glow={0.35} />
      <Pedestal position={[3.8, 0, -1.4]} height={1.1} radius={0.75}>
        <group position={[0, 0.6, 0]} rotation-y={-2.04} rotation-z={0.06}>
          <Aircraft kind="regional" livery={AIRLINES.lotus} />
        </group>
        <mesh position={[0, 0.3, 0]} material={m.gold}>
          <cylinderGeometry args={[0.03, 0.05, 0.6, 8]} />
        </mesh>
      </Pedestal>
      <Panel map={own.lotusBoard} size={[1.3, 0.33]} position={[3.8, 0.6, -0.68]} rotationY={-0.25} glow={0.35} />

      {/* Wide-body hanging from the ceiling, turboprop banking near the entrance */}
      <group ref={hanging} position={[0, 4.2, -1.4]}>
        {[-0.9, 0.9].map((x) => (
          <mesh key={x} position={[x, 0.55, 0]} material={m.iron}>
            <cylinderGeometry args={[0.006, 0.006, 1.1, 4]} />
          </mesh>
        ))}
        <group rotation-y={Math.PI}>
          <Aircraft kind="wide" livery={AIRLINES.monsoon} />
        </group>
      </group>
      <Panel map={own.monsoonBoard} size={[1.6, 0.4]} position={[0, 4.95, -2.1]} glow={0.4} />
      <group position={[-3.4, 3.8, 2.4]}>
        <mesh position={[0, 0.7, 0]} material={m.iron}>
          <cylinderGeometry args={[0.006, 0.006, 1.4, 4]} />
        </mesh>
        <group ref={prop} rotation-x={0.25}>
          <Aircraft kind="turboprop" livery={AIRLINES.saffron} />
        </group>
      </group>
      <Panel map={own.saffronBoard} size={[1.3, 0.33]} position={[-5.55, 3.1, 2.4]} rotationY={Math.PI / 2} glow={0.35} />

      {/* Travel posters on the side walls, globe by the door */}
      <Panel map={own.goa} size={[1.3, 1.95]} position={[-5.55, 2.6, -2.6]} rotationY={Math.PI / 2} />
      <Panel map={own.leh} size={[1.3, 1.95]} position={[5.55, 2.6, -2.6]} rotationY={-Math.PI / 2} />
      <Globe position={[4.2, 0, 2.6]} />
    </group>
  )
}
