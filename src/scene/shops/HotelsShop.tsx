import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useMats } from '../materials'
import { Roof, useShop } from '../MarketplaceBuilding'
import Merged from '../Merged'
import { Chhatri, Finial } from '../parts'
import { archGeo, fillInstances, mat4, onionGeo } from '../utils'

const UPPER = { z: -0.7, w: 5.4, d: 3.8, h: 2.6 }

/** Palace hotel: an extra storey of lit arched windows, a great marble dome and corner chhatris. */
export default function HotelsShop() {
  const m = useMats()
  const { mats } = useShop()
  const windows = useRef<THREE.InstancedMesh>(null)

  const matrices = useMemo(() => {
    const out: THREE.Matrix4[] = []
    const front = UPPER.z + UPPER.d / 2 + 0.01
    for (const x of [-2, -1, 0, 1, 2]) out.push(mat4([x, 5.55, front]))
    return out
  }, [])
  useLayoutEffect(() => {
    if (windows.current) fillInstances(windows.current, matrices)
  }, [matrices])

  const top = 5.25 + UPPER.h
  return (
    <Roof>
      <Merged>
      <mesh position={[0, 5.25 + UPPER.h / 2, UPPER.z]} material={m.sandstone}>
        <boxGeometry args={[UPPER.w, UPPER.h, UPPER.d]} />
      </mesh>
      <instancedMesh ref={windows} args={[archGeo(0.55, 1.4), m.city.window, matrices.length]} />
      <mesh position={[0, 5.4, UPPER.z + UPPER.d / 2 + 0.35]} material={mats.trim}>
        <boxGeometry args={[UPPER.w, 0.08, 0.7]} />
      </mesh>
      <mesh position={[0, top + 0.08, UPPER.z]} material={m.carved}>
        <boxGeometry args={[UPPER.w + 0.3, 0.16, UPPER.d + 0.3]} />
      </mesh>
      <mesh position={[0, top + 0.45, UPPER.z]} material={m.carved}>
        <cylinderGeometry args={[1.5, 1.65, 0.6, 32]} />
      </mesh>
      <mesh position={[0, top + 0.75, UPPER.z]} geometry={onionGeo(1.7, 2.7, 36)} material={m.marble} />
      <Finial position={[0, top + 3.4, UPPER.z]} scale={1.2} />
      {[
        [-2.4, -1.6],
        [2.4, -1.6],
        [-2.4, 1.6],
        [2.4, 1.6],
      ].map(([x, dz]) => (
        <Chhatri key={`${x}${dz}`} position={[x, top + 0.16, UPPER.z + dz]} scale={0.75} />
      ))}
      </Merged>
    </Roof>
  )
}
