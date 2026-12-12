import { useMemo } from 'react'
import * as THREE from 'three'
import type { Vec3 } from '../../../data/categories'
import { useMats } from '../../materials'
import { canvasTexture, makePosterTexture, makeSignTexture } from '../../signage'
import { archGeo, mat4, onionGeo } from '../../utils'
import { Instances } from '../../world/Instances'
import { Panel, Person, useOwned } from '../kit'

type RoomKind = 'heritage' | 'deluxe' | 'standard'
const RW = 2.8
const RD = 1.6
const RH = 1.3
const PLINTH = 0.75

/** The view through every diorama window: a lake at sunset with a palace on the far shore. */
function makeViewTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6)
    sky.addColorStop(0, '#f08a4b')
    sky.addColorStop(1, '#ffd29a')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h * 0.6)
    ctx.fillStyle = '#5a7fa0'
    ctx.fillRect(0, h * 0.6, w, h * 0.4)
    ctx.fillStyle = '#fff1c4'
    ctx.beginPath()
    ctx.arc(w * 0.7, h * 0.45, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f6eadb'
    ctx.fillRect(w * 0.15, h * 0.48, w * 0.4, h * 0.12)
    ctx.beginPath()
    ctx.arc(w * 0.35, h * 0.48, 22, Math.PI, 0)
    ctx.fill()
  })
}

/**
 * A cut-away model of a hotel room on a plinth: floor, back and left walls, a window with a view,
 * and furniture for the room type. Open at the front and top so you can look in.
 */
function RoomDiorama({ kind, position, view }: { kind: RoomKind; position: Vec3; view: THREE.Texture }) {
  const m = useMats()
  const own = useOwned(
    () => ({
      wall: new THREE.MeshStandardMaterial({ color: kind === 'heritage' ? '#e9a38c' : kind === 'deluxe' ? '#e8efe9' : '#f1e4cf', roughness: 0.9 }),
      accent: new THREE.MeshStandardMaterial({ color: kind === 'heritage' ? '#8f1622' : kind === 'deluxe' ? '#2f6f6a' : '#c9a46a', roughness: 0.8 }),
      floor: new THREE.MeshStandardMaterial({ color: kind === 'deluxe' ? '#7a5a40' : '#c9a37a', roughness: 0.6 }),
      sheet: new THREE.MeshStandardMaterial({ color: '#fbf6ee', roughness: 0.9 }),
      rug: new THREE.MeshStandardMaterial({ color: kind === 'heritage' ? '#6e1e1a' : '#a9b8c2', roughness: 1 }),
      view: new THREE.MeshBasicMaterial({ map: view, toneMapped: false }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.8), toneMapped: false }),
      tv: new THREE.MeshStandardMaterial({ color: '#0d1620', emissive: '#4fa3d9', emissiveIntensity: 0.5 }),
      box: new THREE.BoxGeometry(1, 1, 1),
    }),
    [kind, view],
  )

  // Furniture as instanced boxes per material, built from a short list.
  const furniture = useMemo(() => {
    const wood: THREE.Matrix4[] = []
    const sheet: THREE.Matrix4[] = []
    const accent: THREE.Matrix4[] = []
    const bed = (x: number, z: number, w: number, d: number, tall: boolean) => {
      wood.push(mat4([x, 0.08, z], 0, [w + 0.06, 0.16, d + 0.04]))
      sheet.push(mat4([x, 0.2, z + 0.05], 0, [w, 0.1, d - 0.1]))
      accent.push(mat4([x, 0.255, z + d * 0.18], 0, [w + 0.01, 0.02, d * 0.55]))
      sheet.push(mat4([x, 0.27, z - d / 2 + 0.12], 0, [w * 0.8, 0.07, 0.14]))
      wood.push(mat4([x, tall ? 0.38 : 0.28, z - d / 2 - 0.02], 0, [w + 0.06, tall ? 0.6 : 0.4, 0.05]))
    }
    const table = (x: number, z: number) => wood.push(mat4([x, 0.12, z], 0, [0.18, 0.24, 0.18]))
    if (kind === 'heritage') {
      bed(-0.2, -0.2, 0.85, 0.95, true)
      for (const [x, z] of [[-0.64, -0.7], [0.24, -0.7], [-0.64, 0.27], [0.24, 0.27]]) wood.push(mat4([x, 0.42, z], 0, [0.04, 0.84, 0.04]))
      accent.push(mat4([-0.2, 0.86, -0.21], 0, [0.92, 0.04, 1.02]))
      table(-0.85, -0.55)
      table(0.45, -0.55)
      wood.push(mat4([0.95, 0.15, 0.3], -0.5, [0.32, 0.3, 0.32]))
      accent.push(mat4([0.95, 0.33, 0.3], -0.5, [0.3, 0.06, 0.3]))
    } else if (kind === 'deluxe') {
      bed(-0.25, -0.2, 0.9, 0.95, false)
      table(-0.85, -0.55)
      table(0.35, -0.55)
      accent.push(mat4([0.95, 0.13, 0.25], 0, [0.35, 0.26, 0.8]))
      accent.push(mat4([1.08, 0.3, 0.25], 0, [0.1, 0.3, 0.8]))
    } else {
      bed(-0.55, -0.2, 0.5, 0.95, false)
      bed(0.25, -0.2, 0.5, 0.95, false)
      table(-0.15, -0.55)
      wood.push(mat4([0.95, 0.2, 0.3], 0, [0.4, 0.04, 0.4]))
    }
    return { wood, sheet, accent }
  }, [kind])

  return (
    <group position={position}>
      {/* Plinth */}
      <mesh position={[0, PLINTH / 2, 0]} material={m.wood}>
        <boxGeometry args={[RW + 0.2, PLINTH, RD + 0.2]} />
      </mesh>
      <mesh position={[0, PLINTH, RD / 2 + 0.1]} material={m.gold}>
        <boxGeometry args={[RW + 0.24, 0.05, 0.04]} />
      </mesh>
      <group position={[0, PLINTH + 0.025, 0]}>
        <mesh position={[0, 0.01, 0]} rotation-x={-Math.PI / 2} material={own.floor}>
          <planeGeometry args={[RW, RD]} />
        </mesh>
        <mesh position={[0, 0.015, 0.1]} rotation-x={-Math.PI / 2} material={own.rug}>
          <planeGeometry args={[RW * 0.5, RD * 0.5]} />
        </mesh>
        <mesh position={[0, RH / 2, -RD / 2]} material={own.wall}>
          <boxGeometry args={[RW, RH, 0.05]} />
        </mesh>
        <mesh position={[-RW / 2, RH / 2, 0]} material={own.wall}>
          <boxGeometry args={[0.05, RH, RD]} />
        </mesh>
        {/* Window with a view in the back wall (an arched jharokha for the heritage suite) */}
        {kind === 'heritage' ? (
          <mesh position={[0.85, 0.35, -RD / 2 + 0.03]} geometry={archGeo(0.5, 0.75)} material={own.view} />
        ) : (
          <mesh position={[0.75, 0.75, -RD / 2 + 0.03]} material={own.view}>
            <planeGeometry args={[kind === 'deluxe' ? 0.9 : 0.5, 0.6]} />
          </mesh>
        )}
        {kind === 'heritage' && <mesh position={[0.85, 1.12, -RD / 2 + 0.15]} geometry={onionGeo(0.28, 0.3)} material={m.marble} />}
        {kind === 'deluxe' && (
          <mesh position={[-RW / 2 + 0.04, 0.7, 0.1]} rotation-y={Math.PI / 2} material={own.tv}>
            <planeGeometry args={[0.55, 0.32]} />
          </mesh>
        )}
        <Instances geometry={own.box} material={m.wood} matrices={furniture.wood} shadows={false} receive={false} />
        <Instances geometry={own.box} material={own.sheet} matrices={furniture.sheet} shadows={false} receive={false} />
        <Instances geometry={own.box} material={own.accent} matrices={furniture.accent} shadows={false} receive={false} />
        {/* Bedside lamps */}
        {(kind === 'standard' ? [-0.15] : [-0.85, kind === 'heritage' ? 0.45 : 0.35]).map((x) => (
          <mesh key={x} position={[x, 0.32, -0.55]} material={own.lamp}>
            <cylinderGeometry args={[0.05, 0.07, 0.1, 10]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Haveli Stays: reception with a bell and key rack, three room dioramas and a stand of brochures. */
export default function HotelsInterior() {
  const m = useMats()
  const own = useOwned(() => ({
    view: makeViewTexture(),
    heritage: makeSignTexture({ title: 'Heritage Suite', subtitle: 'Four-poster bed · lake view', accent: '#c0262d', width: 640, height: 150 }),
    deluxe: makeSignTexture({ title: 'Deluxe Room', subtitle: 'King bed · city view', accent: '#2f8f8a', width: 640, height: 150 }),
    standard: makeSignTexture({ title: 'Standard Room', subtitle: 'Twin beds · courtyard view', accent: '#d9a441', width: 640, height: 150 }),
    banner: makeSignTexture({ title: 'Walk through the room before you book', subtitle: 'Haveli Stays · on AURA', accent: '#d9a441', width: 1024, height: 170 }),
    lake: makePosterTexture({ title: 'Lake Palace', tagline: 'Udaipur stays from the water', credit: 'Haveli Stays', top: '#f08a4b', bottom: '#27407a', accent: '#fff1c4', motif: 'sun' }),
    dunes: makePosterTexture({ title: 'Desert Camp', tagline: 'Nights under the stars, Jaisalmer', credit: 'Haveli Stays', top: '#1b1f3a', bottom: '#e0731f', accent: '#f6eadb', motif: 'moon' }),
    hills: makePosterTexture({ title: 'Hill Retreat', tagline: 'Cool mornings in Mount Abu', credit: 'Haveli Stays', top: '#2e8b57', bottom: '#f2a922', accent: '#fbf3e6', motif: 'wave' }),
    keyboard: new THREE.MeshStandardMaterial({ color: '#4a2a17', roughness: 0.8 }),
    key: new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.8, roughness: 0.3 }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 1.0), toneMapped: false }),
    box: new THREE.BoxGeometry(1, 1, 1),
  }))
  const keys = useMemo(() => {
    const out: THREE.Matrix4[] = []
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) if ((r * 6 + c) % 5 !== 2) out.push(mat4([-0.6 + c * 0.24, 0.3 - r * 0.28, 0.05], 0, [0.05, 0.16, 0.02]))
    return out
  }, [])

  return (
    <group>
      {/* Three rooms along the back */}
      <RoomDiorama kind="heritage" position={[-3.7, 0, -3.8]} view={own.view} />
      <RoomDiorama kind="deluxe" position={[0, 0, -3.8]} view={own.view} />
      <RoomDiorama kind="standard" position={[3.7, 0, -3.8]} view={own.view} />
      <Panel map={own.heritage} size={[1.5, 0.35]} position={[-3.7, 0.45, -2.88]} />
      <Panel map={own.deluxe} size={[1.5, 0.35]} position={[0, 0.45, -2.88]} />
      <Panel map={own.standard} size={[1.5, 0.35]} position={[3.7, 0.45, -2.88]} />
      <Panel map={own.banner} size={[6, 1]} position={[0, 3.7, -4.98]} glow={0.45} />

      {/* Reception: desk, bell, guest-book, a clerk and the key rack behind */}
      <group position={[-3.4, 0, 0.6]} rotation-y={0.45}>
        <mesh position={[0, 0.55, 0]} material={m.wood}>
          <boxGeometry args={[2.2, 1.1, 0.65]} />
        </mesh>
        <mesh position={[0, 1.13, 0]} material={m.marble}>
          <boxGeometry args={[2.3, 0.06, 0.75]} />
        </mesh>
        <mesh position={[0, 0.55, 0.33]} material={m.gold}>
          <boxGeometry args={[2.22, 0.06, 0.02]} />
        </mesh>
        <mesh position={[0.6, 1.17, 0.1]} material={m.gold}>
          <sphereGeometry args={[0.09, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh position={[-0.4, 1.18, 0.05]} rotation-y={0.2} material={own.keyboard}>
          <boxGeometry args={[0.4, 0.04, 0.28]} />
        </mesh>
        <Person position={[0, 0, -0.7]} cloth="#6e1e1a" wear="#d9a441" skin="#a0673a" />
      </group>
      <group position={[-5.55, 2.1, 0.4]} rotation-y={Math.PI / 2}>
        <mesh material={own.keyboard}>
          <boxGeometry args={[1.6, 1, 0.06]} />
        </mesh>
        <Instances geometry={own.box} material={own.key} matrices={keys} shadows={false} receive={false} />
      </group>

      {/* Brochure stand */}
      <group position={[4.2, 0, 1.2]} rotation-y={-0.5}>
        <mesh position={[0, 0.7, -0.1]} rotation-x={-0.25} material={m.wood}>
          <boxGeometry args={[1.3, 1.4, 0.06]} />
        </mesh>
        <Panel map={own.lake} size={[0.36, 0.54]} position={[-0.42, 1.0, 0.0]} frame={false} />
        <Panel map={own.dunes} size={[0.36, 0.54]} position={[0, 1.0, 0.0]} frame={false} />
        <Panel map={own.hills} size={[0.36, 0.54]} position={[0.42, 1.0, 0.0]} frame={false} />
        <Panel map={own.dunes} size={[0.36, 0.54]} position={[-0.42, 0.4, 0.14]} frame={false} />
        <Panel map={own.lake} size={[0.36, 0.54]} position={[0, 0.4, 0.14]} frame={false} />
        <Panel map={own.hills} size={[0.36, 0.54]} position={[0.42, 0.4, 0.14]} frame={false} />
      </group>
      <Panel map={own.lake} size={[1.3, 1.95]} position={[5.55, 2.7, -1.7]} rotationY={-Math.PI / 2} />

      {/* Chandelier */}
      <group position={[0, 4.3, -0.4]}>
        <mesh position={[0, 0.4, 0]} material={m.gold}>
          <cylinderGeometry args={[0.01, 0.01, 0.8, 4]} />
        </mesh>
        {[0.55, 0.35].map((r, i) => (
          <group key={r} position={[0, -i * 0.3, 0]}>
            <mesh rotation-x={Math.PI / 2} material={m.gold}>
              <torusGeometry args={[r, 0.025, 6, 32]} />
            </mesh>
            {Array.from({ length: 8 - i * 3 }, (_, k) => {
              const a = (k / (8 - i * 3)) * Math.PI * 2
              return (
                <mesh key={k} position={[Math.cos(a) * r, 0.08, Math.sin(a) * r]} material={own.bulb}>
                  <sphereGeometry args={[0.05, 8, 6]} />
                </mesh>
              )
            })}
          </group>
        ))}
      </group>
    </group>
  )
}
