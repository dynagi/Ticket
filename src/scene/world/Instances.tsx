import { cityLive } from '../cityFrame'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { walkToPoint } from '../../store/useAuraStore'
import { fillInstances } from '../utils'

/** Instanced mesh that fills itself from a list of matrices (and colours) once. */
export function Instances({
  geometry,
  material,
  matrices,
  colors,
  cells,
  shadows = true,
  receive = shadows,
  onClick,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
  colors?: THREE.ColorRepresentation[]
  /** For materials that read a picture sheet: the column and row each instance shows. */
  cells?: [number, number][]
  shadows?: boolean
  receive?: boolean
  onClick?: (e: ThreeEvent<MouseEvent>) => void
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    if (ref.current) fillInstances(ref.current, matrices, colors)
  }, [matrices, colors])
  const shape = useMemo(() => {
    if (!cells) return geometry
    // Same vertices, with one extra value per instance.
    const g = new THREE.BufferGeometry()
    g.index = geometry.index
    for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute)
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells.flat()), 2))
    return g
  }, [geometry, cells])
  useEffect(() => () => void (shape !== geometry && shape.dispose()), [shape, geometry])
  if (matrices.length === 0) return null
  return (
    <instancedMesh
      ref={ref}
      args={[shape, material, matrices.length]}
      castShadow={shadows}
      receiveShadow={receive}
      onClick={onClick}
    />
  )
}

/** Click handler for streets and buildings: walk there, along the pavements. Drags are ignored. */
export function walkToClicked(e: ThreeEvent<MouseEvent>) {
  if (cityLive.paused || e.delta > 6) return
  e.stopPropagation()
  walkToPoint(e.point.x, e.point.z)
}
