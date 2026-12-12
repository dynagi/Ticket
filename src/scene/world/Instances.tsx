import { cityLive } from '../cityFrame'
import { useLayoutEffect, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { nearestNode } from '../../navigation/graph'
import { walkTo } from '../../store/useAuraStore'
import { fillInstances } from '../utils'

/** Instanced mesh that fills itself from a list of matrices (and colours) once. */
export function Instances({
  geometry,
  material,
  matrices,
  colors,
  shadows = true,
  receive = shadows,
  onClick,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
  colors?: THREE.ColorRepresentation[]
  shadows?: boolean
  receive?: boolean
  onClick?: (e: ThreeEvent<MouseEvent>) => void
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    if (ref.current) fillInstances(ref.current, matrices, colors)
  }, [matrices, colors])
  if (matrices.length === 0) return null
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, matrices.length]}
      castShadow={shadows}
      receiveShadow={receive}
      onClick={onClick}
    />
  )
}

/** Click handler for streets and buildings: walk to the nearest point on the street. Drags are ignored. */
export function walkToClicked(e: ThreeEvent<MouseEvent>) {
  if (cityLive.paused || e.delta > 6) return
  e.stopPropagation()
  walkTo(nearestNode(e.point.x, e.point.z).id)
}
