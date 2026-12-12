import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useMats } from '../materials'
import { Front, Roof, useShop } from '../MarketplaceBuilding'
import { Finial } from '../parts'
import { fillInstances, mat4, useDisposeOnUnmount } from '../utils'

const TENT = { r: 3.3, h: 2.3, base: 6.55, z: -0.2 }
const LIGHTS = 28

/** Grand entertainment pavilion: a striped shamiana tent ringed with twinkling lights and two tall diyas. */
export default function EventsShop() {
  const m = useMats()
  const { category } = useShop()
  const lights = useRef<THREE.InstancedMesh>(null)
  const flames = useRef<THREE.Group>(null)

  const own = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 8
    const ctx = canvas.getContext('2d')!
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? '#f6e7c8' : category.color
      ctx.fillRect(i * 16, 0, 16, 8)
    }
    const stripes = new THREE.CanvasTexture(canvas)
    stripes.colorSpace = THREE.SRGBColorSpace
    return {
      stripes,
      tent: new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9, side: THREE.DoubleSide }),
      bulb: new THREE.MeshBasicMaterial({ toneMapped: false }),
      flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.6), toneMapped: false }),
    }
  }, [category.color])
  useDisposeOnUnmount(own)

  const matrices = useMemo(
    () =>
      Array.from({ length: LIGHTS }, (_, i) => {
        const a = (i / LIGHTS) * Math.PI * 2
        return mat4([Math.cos(a) * (TENT.r + 0.02), TENT.base - 0.05, TENT.z + Math.sin(a) * (TENT.r + 0.02)])
      }),
    [],
  )
  useLayoutEffect(() => {
    if (lights.current) fillInstances(lights.current, matrices, matrices.map(() => '#ffffff'))
  }, [matrices])

  const color = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const mesh = lights.current
    if (mesh) {
      for (let i = 0; i < LIGHTS; i++) {
        const k = 0.55 + 0.45 * Math.sin(t * 2.2 + i * 2.4)
        color.setRGB(3 * k, 2.1 * k, 1.1 * k)
        mesh.setColorAt(i, color)
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    flames.current?.children.forEach((f, i) => {
      f.scale.set(1, 0.85 + Math.sin(t * 9 + i * 3) * 0.15, 1)
    })
  })

  return (
    <group>
      <Roof>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6
        return (
          <mesh key={i} position={[Math.cos(a) * 3, 5.9, TENT.z + Math.sin(a) * 3]} material={m.gold}>
            <cylinderGeometry args={[0.05, 0.05, 1.3, 6]} />
          </mesh>
        )
      })}
      <mesh position={[0, TENT.base + TENT.h / 2, TENT.z]} material={own.tent}>
        <coneGeometry args={[TENT.r, TENT.h, 16, 1, true]} />
      </mesh>
      <mesh position={[0, TENT.base - 0.15, TENT.z]} material={own.tent}>
        <cylinderGeometry args={[TENT.r, TENT.r, 0.3, 16, 1, true]} />
      </mesh>
      <instancedMesh ref={lights} args={[undefined, own.bulb, LIGHTS]}>
        <sphereGeometry args={[0.07, 8, 6]} />
      </instancedMesh>
      <Finial position={[0, TENT.base + TENT.h - 0.05, TENT.z]} scale={1} />

      </Roof>

      {/* Tall brass diyas flanking the steps */}
      <Front>
      <group ref={flames}>
        {[-2, 2].map((x) => (
          <mesh key={x} position={[x, 2.1, 4.3]} material={own.flame}>
            <coneGeometry args={[0.09, 0.32, 8]} />
          </mesh>
        ))}
      </group>
      {[-2, 2].map((x) => (
        <group key={x} position={[x, 0, 4.3]}>
          <mesh position={[0, 0.1, 0]} material={m.gold}>
            <cylinderGeometry args={[0.35, 0.4, 0.2, 12]} />
          </mesh>
          <mesh position={[0, 1, 0]} material={m.gold}>
            <cylinderGeometry args={[0.05, 0.08, 1.7, 8]} />
          </mesh>
          <mesh position={[0, 1.88, 0]} material={m.gold}>
            <cylinderGeometry args={[0.26, 0.1, 0.12, 12]} />
          </mesh>
        </group>
      ))}
      </Front>
    </group>
  )
}
