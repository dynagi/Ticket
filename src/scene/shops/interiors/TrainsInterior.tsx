import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Vec3 } from '../../../data/categories'
import { useMats } from '../../materials'
import { BODY_FONT, DISPLAY_FONT, canvasTexture, makeLabelTexture, makeSignTexture } from '../../signage'
import { mat4 } from '../../utils'
import { Instances } from '../../world/Instances'
import { Panel, Person, useOwned } from '../kit'

type CoachKind = 'sleeper' | 'ac3' | 'chair'
const L = 3.4
const W = 0.86
const H = 0.95
const FLOOR = 0.42
const TRACK_Z = -2.3

/**
 * A cut-away coach model: the platform side is open so you can see the berths or seats inside.
 * Local x runs along the coach, +z is the open side.
 */
function Coach({ kind, body, stripe, position }: { kind: CoachKind; body: string; stripe: string; position: Vec3 }) {
  const m = useMats()
  const own = useOwned(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: body, roughness: 0.5 }),
      stripe: new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.5 }),
      inner: new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.8 }),
      glass: new THREE.MeshStandardMaterial({ color: '#1a2a3a', emissive: '#ffd9a0', emissiveIntensity: 0.25 }),
      berth: new THREE.MeshStandardMaterial({ color: kind === 'sleeper' ? '#4b5d7a' : kind === 'ac3' ? '#2f6f6a' : '#8f1622', roughness: 0.8 }),
      sheet: new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.9 }),
      curtain: new THREE.MeshStandardMaterial({ color: '#2e5aa8', roughness: 0.9, side: THREE.DoubleSide }),
      box: new THREE.BoxGeometry(1, 1, 1),
      roofGeo: new THREE.CylinderGeometry(W / 2, W / 2, L, 16, 1, true, Math.PI / 2, Math.PI / 2),
      wheelGeo: new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12),
    }),
    [body, stripe, kind],
  )

  const parts = useMemo(() => {
    const berths: THREE.Matrix4[] = []
    const sheets: THREE.Matrix4[] = []
    const curtains: THREE.Matrix4[] = []
    const y0 = FLOOR + 0.03
    if (kind === 'chair') {
      // Rows of seats facing the direction of travel (+x): 3 + 2 across the coach.
      for (let x = -L / 2 + 0.3; x < L / 2 - 0.2; x += 0.34) {
        for (const z of [-0.3, -0.18, -0.06, 0.16, 0.28]) {
          berths.push(mat4([x, y0 + 0.12, z], 0, [0.16, 0.05, 0.1]))
          berths.push(mat4([x - 0.08, y0 + 0.26, z], 0, [0.03, 0.26, 0.1]))
        }
      }
    } else {
      // Bays of berths across the coach (three tiers on each side) and two side berths along the aisle.
      for (let x = -L / 2 + 0.35; x < L / 2 - 0.3; x += 0.62) {
        for (const dx of [-0.14, 0.14]) {
          for (const tier of [0.12, 0.38, 0.64]) {
            berths.push(mat4([x + dx, y0 + tier, -0.12], 0, [0.17, 0.035, 0.56]))
            if (kind === 'ac3') sheets.push(mat4([x + dx, y0 + tier + 0.025, -0.12], 0, [0.15, 0.015, 0.5]))
          }
        }
        for (const tier of [0.12, 0.5]) berths.push(mat4([x, y0 + tier, 0.32], 0, [0.5, 0.035, 0.14]))
        if (kind === 'ac3') curtains.push(mat4([x + 0.31, y0 + 0.42, 0.2], 0, [0.16, 0.7, 0.01]))
      }
    }
    return { berths, sheets, curtains }
  }, [kind])

  return (
    // Models are built at 1:1 length but scaled up across and in height, so the berths read from the door.
    <group position={position} scale={[1, 1.35, 1.35]}>
      {/* Shell: floor, back wall (cream inside, windows), ends, a quarter roof and the skirt */}
      <mesh position={[0, FLOOR, 0]} material={own.body}>
        <boxGeometry args={[L, 0.05, W]} />
      </mesh>
      <mesh position={[0, FLOOR + H / 2, -W / 2]} material={own.body}>
        <boxGeometry args={[L, H, 0.04]} />
      </mesh>
      <mesh position={[0, FLOOR + H / 2, -W / 2 + 0.025]} material={own.inner}>
        <planeGeometry args={[L - 0.05, H - 0.05]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[-L / 2 + 0.3 + i * 0.56, FLOOR + 0.58, -W / 2 + 0.03]} material={own.glass}>
          <planeGeometry args={[0.3, 0.2]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (L / 2), FLOOR + H / 2, 0]} material={own.body}>
          <boxGeometry args={[0.04, H, W]} />
        </mesh>
      ))}
      <mesh position={[0, FLOOR + H, 0]} rotation-z={Math.PI / 2} geometry={own.roofGeo} material={own.body} />
      <mesh position={[0, FLOOR - 0.08, W / 2 - 0.01]} material={own.body}>
        <boxGeometry args={[L, 0.16, 0.03]} />
      </mesh>
      <mesh position={[0, FLOOR - 0.06, W / 2 + 0.006]} material={own.stripe}>
        <boxGeometry args={[L, 0.04, 0.01]} />
      </mesh>
      <mesh position={[0, FLOOR + H - 0.08, -W / 2 - 0.022]} material={own.stripe}>
        <boxGeometry args={[L, 0.05, 0.01]} />
      </mesh>

      <Instances geometry={own.box} material={own.berth} matrices={parts.berths} shadows={false} receive={false} />
      <Instances geometry={own.box} material={own.sheet} matrices={parts.sheets} shadows={false} receive={false} />
      <Instances geometry={own.box} material={own.curtain} matrices={parts.curtains} shadows={false} receive={false} />

      {/* Bogies */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (L / 2 - 0.55), 0.18, 0]}>
          <mesh position={[0, 0.06, 0]} material={m.iron}>
            <boxGeometry args={[0.6, 0.1, 0.5]} />
          </mesh>
          {[-0.18, 0.18].flatMap((x) =>
            [-0.3, 0.3].map((z) => <mesh key={`${x}${z}`} position={[x, -0.05, z]} rotation-x={Math.PI / 2} geometry={own.wheelGeo} material={m.iron} />),
          )}
        </group>
      ))}
    </group>
  )
}

const CITIES: [string, number, number][] = [
  ['Delhi', 470, 120], ['Jaipur', 400, 230], ['Agra', 540, 210], ['Jodhpur', 270, 260], ['Udaipur', 300, 360],
  ['Ahmedabad', 230, 430], ['Mumbai', 260, 560], ['Varanasi', 760, 270], ['Kolkata', 900, 360], ['Bhopal', 520, 380],
]
const LINES: [number, number][] = [[0, 1], [0, 2], [1, 3], [1, 4], [4, 5], [5, 6], [2, 7], [7, 8], [1, 9], [9, 6], [0, 7]]

function RouteMap({ position }: { position: Vec3 }) {
  const own = useOwned(() => ({
    tex: canvasTexture(1024, 640, (ctx, w, h) => {
      ctx.fillStyle = '#f6eadb'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#2a160b'
      ctx.font = `52px ${DISPLAY_FONT}`
      ctx.fillText('Rajpath Rail network', 40, 70)
      ctx.font = `600 24px ${BODY_FONT}`
      ctx.fillStyle = '#6e1e1a'
      ctx.fillText('Book any train between these cities on AURA', 42, 108)
      const colors = ['#c0262d', '#2e5aa8', '#2e8b57', '#ee7b22']
      LINES.forEach(([a, b], i) => {
        ctx.strokeStyle = colors[i % colors.length]
        ctx.lineWidth = 10
        ctx.beginPath()
        ctx.moveTo(CITIES[a][1], CITIES[a][2])
        ctx.lineTo(CITIES[b][1], CITIES[b][2])
        ctx.stroke()
      })
      for (const [name, x, y] of CITIES) {
        ctx.fillStyle = '#fbebd0'
        ctx.strokeStyle = '#2a160b'
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.arc(x, y, 13, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#2a160b'
        ctx.font = `600 26px ${BODY_FONT}`
        ctx.fillText(name, x + 20, y - 14)
      }
    }),
  }))
  return <Panel map={own.tex} size={[4.4, 2.75]} position={position} glow={0.4} />
}

function StationClock({ position }: { position: Vec3 }) {
  const m = useMats()
  const hands = useRef<THREE.Group>(null)
  const own = useOwned(() => ({
    face: new THREE.MeshStandardMaterial({ color: '#fbf3e4', emissive: '#ffe2b0', emissiveIntensity: 0.3 }),
  }))
  useFrame((_, dt) => {
    if (hands.current) hands.current.children[0].rotation.z -= dt * 0.6
  })
  return (
    <group position={position}>
      <mesh rotation-x={Math.PI / 2} material={own.face}>
        <cylinderGeometry args={[0.55, 0.55, 0.08, 32]} />
      </mesh>
      <mesh position={[0, 0, 0.04]} material={m.gold}>
        <torusGeometry args={[0.56, 0.05, 8, 40]} />
      </mesh>
      <group ref={hands} position={[0, 0, 0.06]}>
        <mesh position={[0, 0.2, 0]} material={m.iron}>
          <boxGeometry args={[0.03, 0.42, 0.01]} />
        </mesh>
        <mesh rotation-z={-2} position={[0.12, -0.05, 0]} material={m.iron}>
          <boxGeometry args={[0.04, 0.3, 0.01]} />
        </mesh>
      </group>
    </group>
  )
}

/** Rajpath Rail Booking: a short platform with three cut-away coaches, a route map and a ticket window. */
export default function TrainsInterior() {
  const m = useMats()
  const own = useOwned(() => ({
    sleeper: makeSignTexture({ title: 'Desert Queen Express', subtitle: 'Sleeper · 72 berths', accent: '#3b6fb6', width: 768, height: 150 }),
    ac3: makeSignTexture({ title: 'Monsoon Mail', subtitle: 'AC 3-Tier · 64 berths', accent: '#2f8f8a', width: 768, height: 150 }),
    chair: makeSignTexture({ title: 'Pink City Chair Car', subtitle: 'AC Chair Car · 78 seats', accent: '#c0262d', width: 768, height: 150 }),
    nameboard: canvasTexture(768, 220, (ctx, w, h) => {
      // Classic yellow station name board.
      ctx.fillStyle = '#f2c230'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#1a1a1a'
      ctx.lineWidth = 10
      ctx.strokeRect(8, 8, w - 16, h - 16)
      ctx.fillStyle = '#1a1a1a'
      ctx.textAlign = 'center'
      ctx.font = `600 70px ${BODY_FONT}`
      ctx.fillText('जयपुर बाज़ार', w / 2, 95)
      ctx.font = `600 58px ${BODY_FONT}`
      ctx.fillText('JAIPUR BAZAAR', w / 2, 175)
    }),
    window: makeLabelTexture({ text: 'Ticket window · टिकट', color: '#fbebd0', background: '#6e1e1a', font: BODY_FONT, width: 640, height: 110 }),
    platform: new THREE.MeshStandardMaterial({ color: '#b9a48a', roughness: 0.95 }),
    edge: new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.8 }),
    grille: new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.6, metalness: 0.4 }),
    box: new THREE.BoxGeometry(1, 1, 1),
  }))
  const sleepers = useMemo(() => Array.from({ length: 22 }, (_, i) => mat4([-5.25 + i * 0.5, 0.03, TRACK_Z], 0, [0.16, 0.06, 1])), [])

  return (
    <group>
      {/* Track and sleepers */}
      {[-0.3, 0.3].map((dz) => (
        <mesh key={dz} position={[0, 0.08, TRACK_Z + dz]} material={m.iron}>
          <boxGeometry args={[11, 0.06, 0.05]} />
        </mesh>
      ))}
      <Instances geometry={own.box} material={m.wood} matrices={sleepers} shadows={false} receive={false} />

      <Coach kind="sleeper" body="#2c4f8f" stripe="#f2c230" position={[-3.6, 0, TRACK_Z]} />
      <Coach kind="ac3" body="#e9e2d4" stripe="#2f8f8a" position={[0, 0, TRACK_Z]} />
      <Coach kind="chair" body="#8f1622" stripe="#f2a922" position={[3.6, 0, TRACK_Z]} />
      <Panel map={own.sleeper} size={[2.2, 0.43]} position={[-3.6, 2.6, TRACK_Z - 0.2]} />
      <Panel map={own.ac3} size={[2.2, 0.43]} position={[0, 2.6, TRACK_Z - 0.2]} />
      <Panel map={own.chair} size={[2.2, 0.43]} position={[3.6, 2.6, TRACK_Z - 0.2]} />
      {[-3.6, 0, 3.6].flatMap((x) =>
        [-0.9, 0.9].map((dx) => (
          <mesh key={`${x}${dx}`} position={[x + dx, 3.95, TRACK_Z - 0.25]} material={m.iron}>
            <cylinderGeometry args={[0.012, 0.012, 2.2, 4]} />
          </mesh>
        )),
      )}

      {/* Platform with the yellow safety edge, and a guard waiting by the chair car */}
      <mesh position={[0, 0.12, -0.4]} material={own.platform}>
        <boxGeometry args={[11, 0.24, 2.2]} />
      </mesh>
      <mesh position={[0, 0.245, -1.42]} material={own.edge}>
        <boxGeometry args={[11, 0.01, 0.14]} />
      </mesh>
      <Person position={[4.6, 0.24, -0.3]} rotationY={-0.9} cloth="#2c4f8f" wear="#c0262d" skin="#8d5524" />

      {/* Back wall: route map and station clock; name board on the right wall */}
      <RouteMap position={[-1.2, 3.7, -5.0]} />
      <StationClock position={[3.4, 3.8, -5.0]} />
      <Panel map={own.nameboard} size={[2.2, 0.63]} position={[5.55, 2.7, -0.8]} rotationY={-Math.PI / 2} frame={false} glow={0.3} />

      {/* Ticket window in the left wall */}
      <group position={[-5.55, 0, 1.3]} rotation-y={Math.PI / 2}>
        <mesh position={[0, 1.55, 0.01]} material={m.shade}>
          <planeGeometry args={[1.4, 0.9]} />
        </mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[-0.6 + i * 0.2, 1.55, 0.04]} material={own.grille}>
            <boxGeometry args={[0.025, 0.9, 0.025]} />
          </mesh>
        ))}
        <mesh position={[0, 1.05, 0.15]} material={m.marble}>
          <boxGeometry args={[1.6, 0.06, 0.35]} />
        </mesh>
        <Panel map={own.window} size={[1.6, 0.27]} position={[0, 2.25, 0.03]} glow={0.4} />
      </group>
    </group>
  )
}
