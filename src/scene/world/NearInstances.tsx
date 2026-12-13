import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '../cityFrame'

const TILE = 56

/**
 * Small details, grouped by the patch of city they stand in. Only patches close to the camera are
 * drawn, so the streets can be full of things without the whole city paying for them.
 */
export function NearInstances({ geometry, material, matrices, colors, reach, beyond = false, shadows = false }: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
  colors?: string[]
  /** How far away they are still drawn, in metres. */
  reach: number
  /** Draw only the ones further off than that instead: the plain stand-ins for something detailed. */
  beyond?: boolean
  shadows?: boolean
}) {
  const root = useRef<THREE.Group>(null)
  const tiles = useMemo(() => {
    const map = new Map<string, { m: THREE.Matrix4[]; c: string[]; x: number; z: number }>()
    matrices.forEach((m, i) => {
      const x = Math.round(m.elements[12] / TILE)
      const z = Math.round(m.elements[14] / TILE)
      const key = `${x},${z}`
      let t = map.get(key)
      if (!t) map.set(key, (t = { m: [], c: [], x: x * TILE, z: z * TILE }))
      t.m.push(m)
      if (colors) t.c.push(colors[i])
    })
    const color = new THREE.Color()
    return [...map.values()].map((t) => {
      const mesh = new THREE.InstancedMesh(geometry, material, t.m.length)
      t.m.forEach((m, i) => mesh.setMatrixAt(i, m))
      t.c.forEach((c, i) => mesh.setColorAt(i, color.set(c)))
      mesh.computeBoundingSphere()
      mesh.castShadow = shadows
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      mesh.visible = false
      mesh.raycast = () => {}
      mesh.userData = { x: t.x, z: t.z, warm: true }
      return mesh
    })
  }, [geometry, material, matrices, colors, shadows])
  useEffect(() => {
    const group = root.current
    group?.add(...tiles)
    return () => {
      group?.remove(...tiles)
      tiles.forEach((t) => t.dispose())
    }
  }, [tiles])
  const turn = useRef(0)
  useFrame(({ camera }) => {
    if (turn.current++ % 6) return
    const { x, y, z } = camera.position
    for (const t of tiles) t.visible = Math.hypot(t.userData.x - x, t.userData.z - z, y * 0.8) < reach + TILE * 0.7 !== beyond
  })
  return <group ref={root} />
}
