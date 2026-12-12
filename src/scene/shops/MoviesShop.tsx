import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { dayLive } from '../../store/useDayNight'
import { useMats } from '../materials'
import { Front, Roof, useShop } from '../MarketplaceBuilding'
import { fillInstances, mat4, useDisposeOnUnmount } from '../utils'

const BOARD = { w: 5.2, h: 1.4, y: 6.2, z: 2.1 }

function bulbPositions() {
  const out: [number, number, number][] = []
  const hw = BOARD.w / 2 - 0.12
  const hh = BOARD.h / 2 - 0.12
  for (let i = 0; i <= 20; i++) {
    const x = -hw + (i / 20) * hw * 2
    out.push([x, BOARD.y + hh, BOARD.z + 0.17], [x, BOARD.y - hh, BOARD.z + 0.17])
  }
  for (let i = 1; i < 4; i++) {
    const y = BOARD.y - hh + (i / 4) * hh * 2
    out.push([-hw, y, BOARD.z + 0.17], [hw, y, BOARD.z + 0.17])
  }
  return out
}

function Reel({ position, scale, speed }: { position: [number, number, number]; scale: number; speed: number }) {
  const m = useMats()
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z -= dt * speed
  })
  return (
    <group position={position} scale={scale}>
      <group ref={ref}>
        <mesh rotation-x={Math.PI / 2} material={m.iron}>
          <cylinderGeometry args={[0.95, 0.95, 0.1, 32]} />
        </mesh>
        <mesh material={m.gold}>
          <torusGeometry args={[0.95, 0.06, 8, 40]} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0]} rotation-x={Math.PI / 2} material={m.shade}>
              <cylinderGeometry args={[0.22, 0.22, 0.12, 16]} />
            </mesh>
          )
        })}
        <mesh rotation-x={Math.PI / 2} material={m.gold}>
          <cylinderGeometry args={[0.16, 0.16, 0.16, 12]} />
        </mesh>
      </group>
      <mesh position={[0, -0.9, -0.05]} material={m.iron}>
        <boxGeometry args={[0.1, 1.2, 0.1]} />
      </mesh>
    </group>
  )
}

/** Picture palace: a marquee of chasing bulbs, spinning film reels, searchlights and a red carpet. */
export default function MoviesShop() {
  const m = useMats()
  const { mats } = useShop()
  const bulbs = useRef<THREE.InstancedMesh>(null)
  const beams = useRef<THREE.Group>(null)
  const positions = useMemo(bulbPositions, [])
  const matrices = useMemo(() => positions.map((p) => mat4(p)), [positions])

  const own = useMemo(
    () => ({
      bulb: new THREE.MeshBasicMaterial({ toneMapped: false }),
      beam: new THREE.MeshBasicMaterial({
        color: '#ffe2b8',
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      carpet: new THREE.MeshStandardMaterial({ color: '#8f1622', roughness: 0.95 }),
      screen: new THREE.MeshStandardMaterial({ color: '#1a0a06', emissive: '#ffcf8a', emissiveIntensity: 0.25 }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  useLayoutEffect(() => {
    if (bulbs.current) fillInstances(bulbs.current, matrices, matrices.map(() => '#ffffff'))
  }, [matrices])

  const color = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const mesh = bulbs.current
    if (mesh) {
      for (let i = 0; i < positions.length; i++) {
        const on = Math.sin(i * 1.3 - t * 6) > 0.2
        color.setRGB(on ? 3.2 : 0.9, on ? 2.3 : 0.55, on ? 1.1 : 0.25)
        mesh.setColorAt(i, color)
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    // Searchlights only show after dark.
    own.beam.opacity = 0.07 * dayLive.glow
    if (beams.current) {
      beams.current.children[0].rotation.z = 0.35 + Math.sin(t * 0.4) * 0.35
      beams.current.children[1].rotation.z = -0.35 - Math.sin(t * 0.4 + 1.2) * 0.35
    }
  })

  return (
    <group>
      <Roof>
      {/* Marquee board */}
      <mesh position={[0, BOARD.y, BOARD.z]} material={mats.cloth}>
        <boxGeometry args={[BOARD.w, BOARD.h, 0.3]} />
      </mesh>
      <mesh position={[0, BOARD.y, BOARD.z + 0.16]} material={own.screen}>
        <planeGeometry args={[BOARD.w - 0.6, BOARD.h - 0.55]} />
      </mesh>
      <instancedMesh ref={bulbs} args={[undefined, own.bulb, matrices.length]}>
        <sphereGeometry args={[0.07, 8, 6]} />
      </instancedMesh>

      <Reel position={[-1.5, 8.3, 0.4]} scale={0.95} speed={1.1} />
      <Reel position={[1.5, 8.55, 0.1]} scale={1.15} speed={0.8} />

      {/* Premiere searchlights */}
      <group ref={beams}>
        {[-2.9, 2.9].map((x) => (
          <group key={x} position={[x, 5.6, -1.6]}>
            <mesh position={[0, 8, 0]} material={own.beam}>
              <cylinderGeometry args={[1.6, 0.18, 16, 20, 1, true]} />
            </mesh>
          </group>
        ))}
      </group>

      </Roof>

      {/* Red carpet with stanchions */}
      <Front>
      <mesh position={[0, 0.02, 5.3]} rotation-x={-Math.PI / 2} material={own.carpet} receiveShadow>
        <planeGeometry args={[1.8, 3.6]} />
      </mesh>
      {[-1.2, 1.2].flatMap((x) =>
        [4, 6.3].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.45, z]} material={m.gold}>
            <cylinderGeometry args={[0.05, 0.08, 0.9, 8]} />
          </mesh>
        )),
      )}
      </Front>
    </group>
  )
}
