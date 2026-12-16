// People in the booked seats: a body, a head and hair for each, as three instanced meshes, with
// a little variety in clothes, skin, lean and height so the rows read as real people.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useRuntime } from '../context'

const CLOTH = ['#2b2d42', '#7a1f2b', '#1f4e5f', '#3c3c3c', '#6b4f2a', '#20203a', '#5a2a6e', '#1d5c3a', '#8a8a8a', '#b03a2e']
const SKIN = ['#8d5524', '#c68642', '#e0ac69', '#a0693d', '#7a4a2a', '#d9a066']

export default function Audience() {
  const { director } = useRuntime()
  const { hall } = director

  const built = useMemo(() => {
    const booked = hall.seats.filter((s) => s.booked)
    const n = Math.max(1, booked.length)
    const geos = [new THREE.CylinderGeometry(0.15, 0.2, 0.62, 12), new THREE.SphereGeometry(0.105, 14, 12), new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)]
    const mats = [new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: '#120d0b', roughness: 0.8 })]
    const body = new THREE.InstancedMesh(geos[0], mats[0], n)
    const head = new THREE.InstancedMesh(geos[1], mats[1], n)
    const hair = new THREE.InstancedMesh(geos[2], mats[2], n)
    let seed = 11
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
    const d = new THREE.Object3D()
    const col = new THREE.Color()
    booked.forEach((s, k) => {
      const ox = (rnd() - 0.5) * 0.08
      const lean = (rnd() - 0.5) * 0.12
      const hy = s.y + 1.2 + (rnd() - 0.5) * 0.1
      const dz = s.tier === 'recliner' ? 0.14 : 0
      d.position.set(s.x + ox, s.y + 0.8, s.z + 0.16 + dz)
      d.rotation.set(-0.05, 0, lean)
      d.scale.set(1.25, 1, 0.8)
      d.updateMatrix()
      body.setMatrixAt(k, d.matrix)
      body.setColorAt(k, col.set(CLOTH[k % CLOTH.length]))
      d.position.set(s.x + ox + lean * 0.3, hy, s.z + 0.12 + dz)
      d.rotation.set(0, 0, 0)
      d.scale.set(1, 1.12, 1)
      d.updateMatrix()
      head.setMatrixAt(k, d.matrix)
      head.setColorAt(k, col.set(SKIN[k % SKIN.length]))
      d.position.y += 0.025
      d.position.z += 0.015
      d.scale.set(1.03, 1.1, 1.05)
      d.updateMatrix()
      hair.setMatrixAt(k, d.matrix)
    })
    const group = new THREE.Group()
    for (const m of [body, head, hair]) {
      m.count = booked.length
      m.frustumCulled = false
      group.add(m)
    }
    return { group, geos, mats, meshes: [body, head, hair] }
  }, [hall])

  useEffect(
    () => () => {
      built.meshes.forEach((m) => m.dispose())
      built.geos.forEach((g) => g.dispose())
      built.mats.forEach((m) => m.dispose())
    },
    [built],
  )
  return <primitive object={built.group} />
}
