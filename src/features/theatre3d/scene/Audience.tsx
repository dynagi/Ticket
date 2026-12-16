// People in the booked seats, as in the reference: a shaped torso, upper arms and forearms resting
// on the armrests with hands at the ends, a head turned a little, and hair, all instanced, with
// variety in clothes, skin, lean and height so the rows read as real people. In 3D they all wear
// the glasses; in 4DX they ride the motion bases. In high quality they cast shadows.

import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'

const CLOTH = ['#2b2d42', '#7a1f2b', '#1f4e5f', '#3c3c3c', '#6b4f2a', '#20203a', '#5a2a6e', '#1d5c3a', '#8a8a8a', '#b03a2e', '#d8d2c4', '#2e4a7a']
const SKIN = ['#8d5524', '#c68642', '#e0ac69', '#a0693d', '#7a4a2a', '#d9a066']
/** The torso's outline from the seat up, turned round its middle: hips, waist, chest, shoulders, neck. */
const TORSO: [number, number][] = [[0, 0], [0.15, 0], [0.165, 0.12], [0.175, 0.28], [0.195, 0.38], [0.2, 0.42], [0.17, 0.47], [0.1, 0.5], [0.055, 0.52], [0.05, 0.6], [0, 0.6]]

export default function Audience() {
  const { director, quality } = useRuntime()
  const { hall } = director
  const shadows = quality === 'high'

  const built = useMemo(() => {
    const booked = hall.seats.filter((s) => s.booked)
    const n = Math.max(1, booked.length)
    const geos = [
      new THREE.LatheGeometry(TORSO.map(([x, y]) => new THREE.Vector2(x, y)), 16),
      new THREE.CylinderGeometry(0.045, 0.05, 1, 8),
      new THREE.SphereGeometry(0.045, 8, 6),
      new THREE.SphereGeometry(0.105, 16, 12),
      new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.BoxGeometry(0.2, 0.05, 0.02),
    ]
    const cloth = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 })
    const skin = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })
    const mats = [cloth, skin, new THREE.MeshStandardMaterial({ color: '#120d0b', roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.3, metalness: 0.4 })]
    const body = new THREE.InstancedMesh(geos[0], cloth, n)
    const arms = new THREE.InstancedMesh(geos[1], cloth, n * 4)
    const hands = new THREE.InstancedMesh(geos[2], skin, n * 2)
    const head = new THREE.InstancedMesh(geos[3], skin, n)
    const hair = new THREE.InstancedMesh(geos[4], mats[2], n)
    const glasses = new THREE.InstancedMesh(geos[5], mats[3], n)
    let seed = 11
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
    const d = new THREE.Object3D()
    const UP = new THREE.Vector3(0, 1, 0)
    const v = new THREE.Vector3()
    // A limb from a to b, `r` times the arm's thickness.
    const limb = (i: number, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      v.subVectors(b, a)
      const L = v.length()
      d.position.copy(a).add(b).multiplyScalar(0.5)
      d.quaternion.setFromUnitVectors(UP, v.normalize())
      d.scale.set(r, L, r)
      d.updateMatrix()
      arms.setMatrixAt(i, d.matrix)
    }
    booked.forEach((s, k) => {
      const rec = !!hall.tiers[s.tier].recliner
      const ox = (rnd() - 0.5) * 0.06
      const lean = (rnd() - 0.5) * 0.1
      const by = s.y + s.lift
      const dz = rec ? 0.12 : 0
      const clothes = new THREE.Color(CLOTH[k % CLOTH.length])
      const tone = new THREE.Color(SKIN[(k * 7) % SKIN.length])
      const bx = s.x + ox
      const bz = s.z + 0.12 + dz
      d.position.set(bx, by + 0.47, bz)
      d.rotation.set(rec ? -0.25 : -0.1, 0, lean)
      d.scale.set(1.2, 1, 0.72)
      d.updateMatrix()
      body.setMatrixAt(k, d.matrix)
      body.setColorAt(k, clothes)
      const sy = by + 0.88
      const shz = bz + (rec ? 0.1 : 0.04)
      const hx = bx + lean * 0.5
      const hy = by + 1.2 + (rnd() - 0.5) * 0.06
      const hz = bz + (rec ? 0.12 : 0.03)
      d.position.set(hx, hy, hz)
      d.rotation.set(0, (rnd() - 0.5) * 0.4, lean * 0.5)
      d.scale.set(1, 1.15, 1.05)
      d.updateMatrix()
      head.setMatrixAt(k, d.matrix)
      head.setColorAt(k, tone)
      d.position.y += 0.03
      d.position.z += 0.015
      d.scale.set(1.04, 1.08, 1.07)
      d.updateMatrix()
      hair.setMatrixAt(k, d.matrix)
      d.position.set(hx, hy + 0.01, hz - 0.1)
      d.rotation.set(0, 0, 0)
      d.scale.set(1, 1, 1)
      d.updateMatrix()
      glasses.setMatrixAt(k, d.matrix)
      // Arms down from the shoulders, forearms along the armrests, hands at their ends.
      ;([-1, 1] as const).forEach((sd, j) => {
        const sh = new THREE.Vector3(bx + sd * 0.2, sy, shz)
        const el = new THREE.Vector3(bx + sd * 0.235, by + 0.67, bz - 0.05)
        const hd = new THREE.Vector3(bx + sd * (s.width / 2 - 0.03), by + 0.71, bz - 0.33)
        limb(k * 4 + j * 2, sh, el, 1)
        limb(k * 4 + j * 2 + 1, el, hd, 0.85)
        d.position.copy(hd)
        d.quaternion.identity()
        d.scale.set(1, 1, 1)
        d.updateMatrix()
        hands.setMatrixAt(k * 2 + j, d.matrix)
        hands.setColorAt(k * 2 + j, tone)
      })
      for (let q = 0; q < 4; q++) arms.setColorAt(k * 4 + q, clothes)
    })
    const NB = booked.length
    body.count = head.count = hair.count = glasses.count = NB
    arms.count = NB * 4
    hands.count = NB * 2
    const group = new THREE.Group()
    const meshes = [body, arms, hands, head, hair, glasses]
    for (const m of meshes) {
      m.frustumCulled = false
      if (m !== glasses || hall.cfg.glasses) group.add(m)
    }
    if (shadows) for (const m of [body, arms, head, hair]) m.castShadow = true
    return { group, geos, mats, meshes, moves: hall.seats.some((s) => s.lift > 0) }
  }, [hall, shadows])

  useEffect(
    () => () => {
      built.meshes.forEach((m) => m.dispose())
      built.geos.forEach((g) => g.dispose())
      built.mats.forEach((m) => m.dispose())
    },
    [built],
  )
  useFrame(() => {
    if (built.moves) built.group.position.y = director.motion.heave
  })
  return <primitive object={built.group} />
}
