import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type { Vec3 } from '../../../data/categories'
import { useMats } from '../../materials'
import { BODY_FONT, DISPLAY_FONT, canvasTexture, makeLabelTexture, makeSignTexture } from '../../signage'
import { Panel, Person, TicketWindow, useOwned } from '../kit'

type BusKind = 'sleeper' | 'seater' | 'ac'
interface Operator {
  name: string
  body: string
  stripe: string
  destination: string
}

const BL = 2.7
const BW = 0.72

/** A scale model coach, nose towards +x, with the operator's name on both sides and a lit destination board. */
function Bus({ kind, op }: { kind: BusKind; op: Operator }) {
  const m = useMats()
  const H = kind === 'sleeper' ? 1.0 : 0.9
  const own = useOwned(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: op.body, roughness: 0.35, metalness: 0.1 }),
      stripe: new THREE.MeshStandardMaterial({ color: op.stripe, roughness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({
        color: kind === 'ac' ? '#1b3550' : '#1a2028',
        emissive: '#ffcf90',
        emissiveIntensity: kind === 'sleeper' ? 0.12 : 0.06,
        roughness: 0.45,
      }),
      tyre: new THREE.MeshStandardMaterial({ color: '#1b1714', roughness: 0.9 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.6), toneMapped: false }),
      nameTex: makeLabelTexture({ text: op.name, color: op.stripe, width: 512, height: 96 }),
      destTex: makeLabelTexture({ text: op.destination, color: '#ffb02e', background: '#120c08', font: BODY_FONT, width: 512, height: 80 }),
    }),
    [op, kind],
  )
  const labels = useOwned(
    () => ({
      name: new THREE.MeshStandardMaterial({ map: own.nameTex, transparent: true, alphaTest: 0.2 }),
      dest: new THREE.MeshBasicMaterial({ map: own.destTex, toneMapped: false }),
    }),
    [own],
  )
  const y0 = 0.2
  const windowRows = kind === 'sleeper' ? [y0 + H * 0.42, y0 + H * 0.78] : [y0 + H * 0.66]
  const rowH = kind === 'sleeper' ? H * 0.17 : H * 0.3
  return (
    <group>
      <RoundedBox args={[BL, H, BW]} radius={0.08} smoothness={3} position={[0, y0 + H / 2, 0]} material={own.body} />
      {[1, -1].map((s) => (
        <group key={s} rotation-y={s > 0 ? 0 : Math.PI}>
          {windowRows.map((y) => (
            <mesh key={y} position={[-0.12, y, BW / 2 + 0.003]} material={own.glass}>
              <boxGeometry args={[BL - 0.6, rowH, 0.01]} />
            </mesh>
          ))}
          {/* Window pillars on the seater so it reads as individual windows */}
          {kind !== 'ac' &&
            Array.from({ length: 6 }, (_, i) => (
              <mesh key={i} position={[-BL / 2 + 0.55 + i * 0.36, windowRows[windowRows.length - 1], BW / 2 + 0.006]} material={own.body}>
                <boxGeometry args={[0.03, rowH, 0.01]} />
              </mesh>
            ))}
          <mesh position={[0, y0 + H * 0.2, BW / 2 + 0.004]} material={own.stripe}>
            <boxGeometry args={[BL - 0.1, H * 0.09, 0.01]} />
          </mesh>
          <mesh position={[-0.1, y0 + (kind === 'sleeper' ? H * 0.6 : H * 0.38), BW / 2 + 0.006]} material={labels.name}>
            <planeGeometry args={[1.5, 1.5 * (96 / 512)]} />
          </mesh>
        </group>
      ))}
      {/* Windscreen, destination board and headlamps */}
      <mesh position={[BL / 2 + 0.002, y0 + H * 0.6, 0]} rotation-y={Math.PI / 2} material={own.glass}>
        <planeGeometry args={[BW - 0.12, H * 0.42]} />
      </mesh>
      <mesh position={[BL / 2 + 0.004, y0 + H * 0.9, 0]} rotation-y={Math.PI / 2} material={labels.dest}>
        <planeGeometry args={[BW - 0.14, 0.1]} />
      </mesh>
      {[-0.24, 0.24].map((z) => (
        <mesh key={z} position={[BL / 2 + 0.01, y0 + 0.16, z]} material={own.lamp}>
          <sphereGeometry args={[0.035, 8, 6]} />
        </mesh>
      ))}
      {[-0.85, 0.9].flatMap((x) =>
        [-0.34, 0.34].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.17, z]} rotation-x={Math.PI / 2} material={own.tyre}>
            <cylinderGeometry args={[0.17, 0.17, 0.12, 16]} />
          </mesh>
        )),
      )}
      {kind === 'sleeper' && (
        <mesh position={[0, y0 + H + 0.03, 0]} material={m.iron}>
          <boxGeometry args={[BL * 0.6, 0.04, BW * 0.8]} />
        </mesh>
      )}
    </group>
  )
}

const OPERATORS: Record<BusKind, Operator> = {
  sleeper: { name: 'Desert Wind Travels', body: '#5b2a86', stripe: '#f2a922', destination: 'JAIPUR → UDAIPUR' },
  seater: { name: 'Rajpath Travels', body: '#e07a2e', stripe: '#fbebd0', destination: 'JAIPUR → AJMER' },
  ac: { name: 'Neelkanth Coaches', body: '#f3f1ec', stripe: '#2e5aa8', destination: 'JAIPUR → DELHI' },
}

function Turntable({ position, rotationY, spin = false, kind }: { position: Vec3; rotationY: number; spin?: boolean; kind: BusKind }) {
  const m = useMats()
  const top = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (spin && top.current) top.current.rotation.y += dt * 0.18
  })
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} material={m.marble}>
        <cylinderGeometry args={[1.65, 1.7, 0.12, 40]} />
      </mesh>
      <mesh position={[0, 0.125, 0]} rotation-x={Math.PI / 2} material={m.gold}>
        <torusGeometry args={[1.62, 0.025, 6, 48]} />
      </mesh>
      <group ref={top} position={[0, 0.12, 0]} rotation-y={rotationY}>
        <Bus kind={kind} op={OPERATORS[kind]} />
      </group>
    </group>
  )
}

const ROUTES: [string, string, string, string][] = [
  ['Udaipur', '22:30', 'Desert Wind', 'AC Sleeper'],
  ['Delhi', '06:00', 'Neelkanth', 'AC Seater'],
  ['Ajmer', '07:15', 'Rajpath', 'Seater'],
  ['Jodhpur', '21:45', 'Desert Wind', 'AC Sleeper'],
  ['Agra', '08:30', 'Rajpath', 'Seater'],
  ['Ahmedabad', '19:00', 'Neelkanth', 'Semi-sleeper'],
]

/** Rajpath Travels bus stand: three coaches on turntables, operator boards, a route board and a ticket window. */
export default function BusesInterior() {
  const m = useMats()
  const own = useOwned(() => ({
    sleeperBoard: makeSignTexture({ title: 'Desert Wind Travels', subtitle: 'AC Sleeper · 2+1 berths', accent: '#9b5bd0', width: 640, height: 150 }),
    seaterBoard: makeSignTexture({ title: 'Rajpath Travels', subtitle: 'Seater · 2+2 · 40 seats', accent: '#e07a2e', width: 640, height: 150 }),
    acBoard: makeSignTexture({ title: 'Neelkanth Coaches', subtitle: 'AC Semi-sleeper · 36 seats', accent: '#3b7fd1', width: 640, height: 150 }),
    routes: canvasTexture(1024, 560, (ctx, w) => {
      ctx.fillStyle = '#2a160b'
      ctx.fillRect(0, 0, w, 560)
      ctx.fillStyle = '#f3c872'
      ctx.font = `50px ${DISPLAY_FONT}`
      ctx.fillText('Buses from the bazaar', 40, 70)
      ctx.font = `600 24px ${BODY_FONT}`
      ctx.fillStyle = 'rgba(251,235,208,0.6)'
      ;['To', 'Leaves', 'Operator', 'Coach'].forEach((t, i) => ctx.fillText(t, [40, 330, 520, 760][i], 125))
      ROUTES.forEach(([to, time, op, coach], r) => {
        const y = 180 + r * 60
        ctx.fillStyle = r % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)'
        ctx.fillRect(28, y - 34, w - 56, 52)
        ctx.fillStyle = '#fbebd0'
        ctx.font = `600 32px ${BODY_FONT}`
        ctx.fillText(to, 40, y)
        ctx.fillText(time, 330, y)
        ctx.fillStyle = '#f3c872'
        ctx.fillText(op, 520, y)
        ctx.fillStyle = '#fbebd0'
        ctx.fillText(coach, 760, y)
      })
    }),
    window: makeLabelTexture({ text: 'Tickets · टिकट', color: '#fbebd0', background: '#6e1e1a', font: BODY_FONT, width: 640, height: 110 }),
    case1: new THREE.MeshStandardMaterial({ color: '#7a4b2a', roughness: 0.9 }),
    case2: new THREE.MeshStandardMaterial({ color: '#2e6f8e', roughness: 0.7 }),
    case3: new THREE.MeshStandardMaterial({ color: '#c0262d', roughness: 0.7 }),
    trunk: new THREE.MeshStandardMaterial({ color: '#4d6b4f', roughness: 0.5, metalness: 0.4 }),
    bundle: new THREE.MeshStandardMaterial({ color: '#e9c46a', roughness: 1 }),
  }))

  return (
    <group>
      <Turntable position={[-3.7, 0, -2.0]} rotationY={0.55} kind="sleeper" />
      <Turntable position={[0, 0, -3.0]} rotationY={0} kind="ac" spin />
      <Turntable position={[3.7, 0, -2.0]} rotationY={Math.PI - 0.55} kind="seater" />
      {(
        [
          [own.sleeperBoard, -3.7, -0.1, 0.25],
          [own.acBoard, 0, -1.05, 0],
          [own.seaterBoard, 3.7, -0.1, -0.25],
        ] as const
      ).map(([map, x, z, r], i) => (
        <group key={i} position={[x, 0, z]} rotation-y={r}>
          <mesh position={[0, 0.2, -0.03]} material={m.iron}>
            <boxGeometry args={[0.05, 0.4, 0.05]} />
          </mesh>
          <Panel map={map} size={[1.3, 0.3]} position={[0, 0.42, 0]} />
        </group>
      ))}

      <Panel map={own.routes} size={[4.6, 2.5]} position={[0, 3.55, -4.98]} glow={0.7} />

      {/* Luggage waiting to be loaded */}
      <group position={[-4.3, 0, 2.2]} rotation-y={0.4}>
        <mesh position={[0, 0.3, 0]} material={own.case1}>
          <boxGeometry args={[0.75, 0.6, 0.35]} />
        </mesh>
        <mesh position={[0.1, 0.78, 0]} material={own.case2}>
          <boxGeometry args={[0.6, 0.36, 0.3]} />
        </mesh>
        <mesh position={[0.65, 0.2, 0.25]} material={own.trunk}>
          <boxGeometry args={[0.55, 0.4, 0.45]} />
        </mesh>
        <mesh position={[-0.45, 0.22, 0.45]} material={own.bundle}>
          <sphereGeometry args={[0.28, 12, 10]} />
        </mesh>
        <mesh position={[0.05, 1.05, 0.02]} material={own.case3}>
          <boxGeometry args={[0.42, 0.2, 0.26]} />
        </mesh>
      </group>
      <Person position={[-3.3, 0, 2.6]} rotationY={0.9} cloth="#f6efe0" wear="#c0262d" skin="#7a4a2a" />
      <TicketWindow position={[5.55, 0, 1.2]} rotationY={-Math.PI / 2} sign={own.window} />
    </group>
  )
}
