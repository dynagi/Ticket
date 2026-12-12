// Small building blocks shared by the shop interiors.

import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import type { Vec3 } from '../../data/categories'
import { useMats } from '../materials'
import { useDisposeOnUnmount } from '../utils'

type Disposable = { dispose?: () => void }

/** useMemo for textures/materials/geometries made in a component, disposed on unmount. */
export function useOwned<T extends Record<string, Disposable>>(make: () => T, deps: unknown[] = []): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const owned = useMemo(make, deps)
  useDisposeOnUnmount(owned)
  return owned
}

/**
 * A flat picture (sign, poster, board) facing +z, lit faintly from within so it reads in the shade
 * of the shop. Optionally framed in gold.
 */
export function Panel({
  map,
  size,
  position,
  rotationY = 0,
  glow = 0.35,
  frame = true,
  transparent = false,
}: {
  map: THREE.Texture
  size: [number, number]
  position: Vec3
  rotationY?: number
  glow?: number
  frame?: boolean
  transparent?: boolean
}) {
  const m = useMats()
  const own = useOwned(
    () => ({
      mat: new THREE.MeshStandardMaterial({
        map,
        emissive: '#ffffff',
        emissiveMap: map,
        emissiveIntensity: glow,
        roughness: 0.7,
        transparent,
        alphaTest: transparent ? 0.1 : 0,
      }),
    }),
    [map, glow, transparent],
  )
  const [w, h] = size
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh material={own.mat}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {frame &&
        (
          [
            [0, h / 2 + 0.03, w + 0.12, 0.06],
            [0, -h / 2 - 0.03, w + 0.12, 0.06],
            [w / 2 + 0.03, 0, 0.06, h],
            [-w / 2 - 0.03, 0, 0.06, h],
          ] as const
        ).map(([x, y, fw, fh], i) => (
          <mesh key={i} position={[x, y, 0.01]} material={m.gold}>
            <boxGeometry args={[fw, fh, 0.05]} />
          </mesh>
        ))}
    </group>
  )
}

/** A simple standing figure (staff behind counters). Faces +z. */
export function Person({
  position,
  rotationY = 0,
  cloth,
  wear = '#f2a922',
  skin = '#a0673a',
  children,
}: {
  position: Vec3
  rotationY?: number
  cloth: string
  wear?: string | null
  skin?: string
  children?: ReactNode
}) {
  const own = useOwned(
    () => ({
      cloth: new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.9 }),
      skin: new THREE.MeshStandardMaterial({ color: skin, roughness: 0.8 }),
      wear: new THREE.MeshStandardMaterial({ color: wear ?? '#000', roughness: 0.9 }),
    }),
    [cloth, skin, wear],
  )
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, 1.0, 0]} material={own.cloth}>
        <cylinderGeometry args={[0.17, 0.27, 1.0, 12]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.24, 1.12, 0.06]} rotation-x={-0.5} rotation-z={s * 0.12} material={own.cloth}>
          <cylinderGeometry args={[0.05, 0.05, 0.55, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 1.62, 0]} material={own.skin}>
        <sphereGeometry args={[0.14, 14, 12]} />
      </mesh>
      {wear && (
        <mesh position={[0, 1.72, 0]} scale={[1.08, 0.62, 1.08]} material={own.wear}>
          <sphereGeometry args={[0.16, 14, 10]} />
        </mesh>
      )}
      {children}
    </group>
  )
}

/** Round display plinth with a gold rim; children sit on top. */
export function Pedestal({ position, height = 1, radius = 0.7, children }: { position: Vec3; height?: number; radius?: number; children?: ReactNode }) {
  const m = useMats()
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} material={m.marble}>
        <cylinderGeometry args={[radius * 0.85, radius, height, 24]} />
      </mesh>
      <mesh position={[0, height, 0]} rotation-x={Math.PI / 2} material={m.gold}>
        <torusGeometry args={[radius * 0.86, 0.03, 6, 32]} />
      </mesh>
      <group position={[0, height, 0]}>{children}</group>
    </group>
  )
}

/** Thin brass posts joined by a velvet rope, for queues and barriers. */
export function Stanchions({ points, rope = '#8f1622' }: { points: [number, number][]; rope?: string }) {
  const m = useMats()
  const own = useOwned(() => ({ rope: new THREE.MeshStandardMaterial({ color: rope, roughness: 0.8 }) }), [rope])
  return (
    <group>
      {points.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.03, 0]} material={m.gold}>
            <cylinderGeometry args={[0.16, 0.18, 0.06, 14]} />
          </mesh>
          <mesh position={[0, 0.48, 0]} material={m.gold}>
            <cylinderGeometry args={[0.025, 0.025, 0.9, 8]} />
          </mesh>
          <mesh position={[0, 0.95, 0]} material={m.gold}>
            <sphereGeometry args={[0.05, 10, 8]} />
          </mesh>
        </group>
      ))}
      {points.slice(1).map(([x, z], i) => {
        const [px, pz] = points[i]
        const len = Math.hypot(x - px, z - pz)
        return (
          <mesh key={i} position={[(x + px) / 2, 0.82, (z + pz) / 2]} rotation-y={Math.atan2(-(z - pz), x - px)} material={own.rope}>
            <boxGeometry args={[len, 0.04, 0.04]} />
          </mesh>
        )
      })}
    </group>
  )
}

/** A barred ticket window set into a wall (faces +z), with a sign above and a marble ledge. */
export function TicketWindow({ position, rotationY = 0, sign }: { position: Vec3; rotationY?: number; sign: THREE.Texture }) {
  const m = useMats()
  const own = useOwned(() => ({ grille: new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.6, metalness: 0.4 }) }))
  return (
    <group position={position} rotation-y={rotationY}>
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
      <Panel map={sign} size={[1.6, 0.27]} position={[0, 2.25, 0.03]} glow={0.4} />
    </group>
  )
}
