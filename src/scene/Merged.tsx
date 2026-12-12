import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const noRaycast = () => {}

/**
 * Draws its children, which must never move or change, as one mesh per material.
 * A palace of 150 small parts becomes a handful of draw calls.
 */
export default function Merged({ children }: { children: ReactNode }) {
  const root = useRef<THREE.Group>(null)

  useLayoutEffect(() => {
    const group = root.current
    if (!group) return
    group.updateWorldMatrix(true, true)
    const toLocal = group.matrixWorld.clone().invert()
    const byMaterial = new Map<THREE.Material, { parts: THREE.BufferGeometry[]; shadow: boolean; painted: boolean }>()
    const hidden: { mesh: THREE.Mesh; raycast: THREE.Mesh['raycast'] }[] = []
    const matrix = new THREE.Matrix4()
    const instance = new THREE.Matrix4()

    group.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || Array.isArray(mesh.material)) return
      const entry = byMaterial.get(mesh.material) ?? { parts: [], shadow: mesh.material.type !== 'MeshBasicMaterial', painted: mesh.material.vertexColors }
      byMaterial.set(mesh.material, entry)
      const add = (m: THREE.Matrix4) => {
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
        // Painted parts carry their colours in their corners, and have no picture to map.
        const keep = entry.painted ? ['position', 'normal', 'color'] : ['position', 'normal', 'uv']
        for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name)
        if (entry.painted && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3))
        entry.parts.push(g.applyMatrix4(m))
      }
      matrix.multiplyMatrices(toLocal, mesh.matrixWorld)
      const im = mesh as THREE.InstancedMesh
      if (im.isInstancedMesh) {
        for (let i = 0; i < im.count; i++) {
          im.getMatrixAt(i, instance)
          add(instance.premultiply(matrix))
        }
      } else add(matrix)
      hidden.push({ mesh, raycast: mesh.raycast })
    })

    const merged: THREE.Mesh[] = []
    byMaterial.forEach(({ parts, shadow }, material) => {
      const geometry = mergeGeometries(parts)
      parts.forEach((p) => p.dispose())
      if (!geometry) return
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = mesh.receiveShadow = shadow
      merged.push(mesh)
    })
    hidden.forEach(({ mesh }) => {
      mesh.visible = false
      mesh.raycast = noRaycast
    })
    if (merged.length) group.add(...merged)

    return () => {
      merged.forEach((m) => {
        group.remove(m)
        m.geometry.dispose()
      })
      hidden.forEach(({ mesh, raycast }) => {
        mesh.visible = true
        mesh.raycast = raycast
      })
    }
  }, [])

  return <group ref={root}>{children}</group>
}
