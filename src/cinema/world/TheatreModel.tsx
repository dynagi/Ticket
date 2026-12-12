import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Theatre } from '../../data/cinema/types'
import { archGeo, onionGeo } from '../../scene/utils'
import { flat, makeBeam, makeText, useOwn } from './parts'
import { makeSolid } from './solid'
import { acts, stage } from './stage'

/** Which building a theatre gets: follows its halls, so an IMAX house looks like one. */
export function styleOf(t: Theatre): 'palace' | 'drum' | 'deco' | 'glass' {
  if (t.name.startsWith('Raj Mahal')) return 'palace'
  if (t.formats.includes('IMAX 3D')) return 'drum'
  if (t.formats.includes('Dolby Atmos')) return 'deco'
  return 'glass'
}

export function useTheatreKit() {
  return useOwn(() => ({
    wall: makeSolid('#d9ccff', '#ffffff', { tall: 3 }),
    purple: makeSolid('#4b22d6', '#8d63ff', { tall: 3.4 }),
    glass: makeSolid('#8f78ff', '#dcd2ff', { tall: 3, windows: 0.75 }),
    gold: flat('#ffc83d'),
    white: flat('#ffffff'),
    door: flat('#ffe9a8'),
    neon: flat('#8d63ff'),
    plot: makeSolid('#ffffff', '#ffffff', { tall: 1 }),
    beam: makeBeam('#ffd35c', 0.3),
    shade: flat('#4b22d6', 0.14),
  }))
}
type Kit = ReturnType<typeof useTheatreKit>

function Poster({ art, size, ...place }: { art: THREE.Texture | null; size: [number, number]; position: [number, number, number]; rotation?: [number, number, number] }) {
  return (
    <mesh {...place}>
      <planeGeometry args={size} />
      {art ? <meshBasicMaterial key="art" map={art} toneMapped={false} /> : <meshBasicMaterial key="plain" color="#8d63ff" toneMapped={false} />}
    </mesh>
  )
}

/** A row of little lamps along the canopy. */
function Canopy({ w, y, z, own }: { w: number; y: number; z: number; own: Kit }) {
  return (
    <group position={[0, y, z]}>
      <mesh material={own.purple}>
        <boxGeometry args={[w, 0.16, 0.6]} />
      </mesh>
      <mesh position={[0, -0.03, 0.31]} material={own.gold}>
        <boxGeometry args={[w, 0.05, 0.03]} />
      </mesh>
    </group>
  )
}

function Building({ kind, own, art }: { kind: ReturnType<typeof styleOf>; own: Kit; art: THREE.Texture | null }) {
  if (kind === 'palace')
    return (
      <group>
        <mesh position-y={0.8} material={own.wall}>
          <boxGeometry args={[2.6, 1.6, 1.7]} />
        </mesh>
        <mesh position-y={1.72} material={own.purple}>
          <boxGeometry args={[2.75, 0.24, 1.85]} />
        </mesh>
        <mesh position-y={1.95} material={own.wall}>
          <cylinderGeometry args={[0.72, 0.78, 0.3, 32]} />
        </mesh>
        <mesh position-y={2.1} geometry={onionGeo(0.7, 1, 28)} material={own.gold} />
        {[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => (
            <group key={`${x}${z}`} position={[x * 1.22, 0, z * 0.8]}>
              <mesh position-y={1.05} material={own.wall}>
                <cylinderGeometry args={[0.13, 0.16, 2.1, 14]} />
              </mesh>
              <mesh position-y={2.1} geometry={onionGeo(0.17, 0.3, 14)} material={own.gold} />
            </group>
          )),
        )}
        <mesh position={[0, 0.02, 0.87]} geometry={archGeo(0.62, 0.9)} material={own.door} />
        <Poster art={art} size={[0.5, 0.75]} position={[-0.8, 0.82, 0.87]} />
        <Poster art={art} size={[0.5, 0.75]} position={[0.8, 0.82, 0.87]} />
        <Canopy w={1} y={1.14} z={1.05} own={own} />
      </group>
    )
  if (kind === 'drum')
    return (
      <group>
        <mesh position-y={1.05} material={own.purple}>
          <cylinderGeometry args={[1.3, 1.3, 2.1, 48]} />
        </mesh>
        {[0.35, 0.8, 1.25, 1.7].map((y) => (
          <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={own.neon}>
            <torusGeometry args={[1.31, 0.022, 6, 64]} />
          </mesh>
        ))}
        <mesh position-y={2.15} material={own.wall}>
          <cylinderGeometry args={[1.42, 1.36, 0.14, 48]} />
        </mesh>
        <mesh position={[0, 1.4, 1.28]} material={own.white}>
          <boxGeometry args={[1.9, 1.12, 0.14]} />
        </mesh>
        <Poster art={art} size={[1.8, 1.02]} position={[0, 1.4, 1.36]} />
        <mesh position={[0, 0.34, 1.3]} material={own.door}>
          <boxGeometry args={[1.1, 0.62, 0.1]} />
        </mesh>
        <Canopy w={1.7} y={0.74} z={1.5} own={own} />
      </group>
    )
  if (kind === 'deco')
    return (
      <group>
        <mesh position-y={0.75} material={own.wall}>
          <boxGeometry args={[2.6, 1.5, 1.6]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 1.4 + i * 0.36, -0.1]} material={i % 2 ? own.purple : own.wall}>
            <boxGeometry args={[1.5 - i * 0.36, 0.8, 1.2 - i * 0.22]} />
          </mesh>
        ))}
        <mesh position={[0, 1.75, 0.62]} material={own.purple}>
          <boxGeometry args={[0.36, 2.5, 0.34]} />
        </mesh>
        <mesh position={[0, 1.95, 0.81]} material={own.gold}>
          <boxGeometry args={[0.1, 1.9, 0.04]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * 1.32, 0.75, 0.02]} material={own.purple}>
              <cylinderGeometry args={[0.2, 0.2, 1.56, 20]} />
            </mesh>
            <Poster art={art} size={[0.56, 0.84]} position={[s * 0.78, 0.85, 0.82]} />
          </group>
        ))}
        <mesh position={[0, 0.3, 0.82]} material={own.door}>
          <boxGeometry args={[0.7, 0.56, 0.06]} />
        </mesh>
        <Canopy w={2.4} y={0.36} z={1.02} own={own} />
      </group>
    )
  return (
    <group>
      <mesh position-y={0.6} material={own.glass}>
        <boxGeometry args={[2.2, 1.2, 1.5]} />
      </mesh>
      <mesh position={[0.18, 1.62, 0.1]} material={own.wall}>
        <boxGeometry args={[2.7, 0.84, 1.8]} />
      </mesh>
      <mesh position={[0.18, 2.1, 0.1]} material={own.purple}>
        <boxGeometry args={[2.8, 0.1, 1.9]} />
      </mesh>
      <mesh position={[-1.02, 1.5, -0.2]} material={own.purple}>
        <boxGeometry args={[0.4, 3, 0.5]} />
      </mesh>
      <mesh position={[-1.02, 2.2, 0.07]} material={own.gold}>
        <boxGeometry args={[0.12, 1.2, 0.04]} />
      </mesh>
      <Poster art={art} size={[1.5, 0.72]} position={[0.5, 1.62, 1.02]} />
      <mesh position={[0.2, 0.32, 0.77]} material={own.door}>
        <boxGeometry args={[1, 0.6, 0.05]} />
      </mesh>
      <Canopy w={1.7} y={0.74} z={1} own={own} />
    </group>
  )
}

/** One theatre on the map: its building, number, name and a beam of light when chosen. */
export default function TheatreModel({ theatre, number, at, own, art, still }: { theatre: Theatre; number: number; at: [number, number]; own: Kit; art: THREE.Texture | null; still: boolean }) {
  const body = useRef<THREE.Group>(null)
  const pin = useRef<THREE.Sprite>(null)
  const beam = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const name = useRef<THREE.Sprite>(null)
  const lift = useRef(0)
  const [plain, lit, title] = useMemo(() => {
    const badge = (bg: string, ink: string) =>
      makeText(128, 160, (c) => {
        c.fillStyle = bg
        c.strokeStyle = '#fff'
        c.lineWidth = 8
        c.beginPath()
        c.moveTo(64, 154)
        c.lineTo(40, 108)
        c.arc(64, 62, 54, 2.1, 1.04)
        c.closePath()
        c.fill()
        c.stroke()
        c.fillStyle = ink
        c.font = '800 62px Sora, system-ui, sans-serif'
        c.fillText(String(number), 64, 66)
      })
    const label = makeText(640, 112, (c) => {
      c.font = '800 46px Sora, system-ui, sans-serif'
      const w = Math.min(620, c.measureText(theatre.name).width + 70)
      c.fillStyle = '#151a3d'
      c.beginPath()
      c.roundRect(320 - w / 2, 8, w, 96, 48)
      c.fill()
      c.fillStyle = '#fff'
      c.fillText(theatre.name, 320, 60, 560)
    })
    return [badge('#6c3bff', '#fff'), badge('#ffc83d', '#151a3d'), label]
  }, [theatre.name, number])
  useEffect(() => () => [plain, lit, title].forEach((t) => t.dispose()), [plain, lit, title])

  useFrame(({ clock }, dt) => {
    const s = stage.get()
    const on = s.theatre === theatre.id
    const warm = on || s.lit === theatre.id
    lift.current += ((warm ? 1 : 0) - lift.current) * (still ? 1 : Math.min(1, dt * 7))
    const l = lift.current
    const t = still ? 0 : clock.elapsedTime
    body.current?.scale.setScalar(0.92 + l * 0.2)
    if (pin.current) {
      const k = 0.95 + l * 0.35
      pin.current.position.y = 3.75 + l * 0.35 + Math.sin(t * 1.6 + number) * 0.08
      pin.current.scale.set(k, k * 1.25, 1)
      pin.current.material.map = warm ? lit : plain
    }
    if (name.current) name.current.visible = warm
    if (beam.current) beam.current.visible = on
    if (ring.current) {
      ring.current.visible = warm
      ring.current.rotation.z = t * 0.5
    }
  })

  return (
    <group
      position={[at[0], 0, at[1]]}
      onPointerOver={(e) => {
        e.stopPropagation()
        acts.hover(theatre.id)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        acts.hover(null)
        document.body.style.cursor = ''
      }}
      onClick={(e) => {
        if (e.delta > 6) return
        e.stopPropagation()
        acts.pick(theatre.id)
      }}
    >
      <mesh position-y={0.04} material={own.plot}>
        <cylinderGeometry args={[2.05, 2.1, 0.08, 6]} />
      </mesh>
      <mesh ref={ring} position-y={0.11} rotation-x={-Math.PI / 2} material={own.gold} visible={false}>
        <ringGeometry args={[1.94, 2.04, 6]} />
      </mesh>
      <group ref={body} position-y={0.08}>
        <Building kind={styleOf(theatre)} own={own} art={art} />
      </group>
      <mesh ref={beam} position-y={7} rotation-x={Math.PI} material={own.beam} visible={false}>
        <cylinderGeometry args={[1.9, 1.9, 14, 40, 1, true]} />
      </mesh>
      <sprite ref={pin} renderOrder={8}>
        <spriteMaterial map={plain} toneMapped={false} depthTest={false} transparent />
      </sprite>
      <sprite ref={name} position-y={5.2} scale={[3.7, 0.65, 1]} renderOrder={9} visible={false}>
        <spriteMaterial map={title} toneMapped={false} depthTest={false} transparent />
      </sprite>
    </group>
  )
}
