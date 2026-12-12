import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useMats } from '../materials'
import { useDisposeOnUnmount } from '../utils'

/** Radius, height and spin of each hovering ring. */
const RINGS = [
  { r: 2.9, y: 2.6, tilt: 0.1, speed: 0.5, saffron: false },
  { r: 2.3, y: 4.6, tilt: -0.14, speed: -0.65, saffron: true },
  { r: 1.8, y: 6.4, tilt: 0.16, speed: 0.8, saffron: false },
  { r: 1.3, y: 7.9, tilt: -0.1, speed: -1, saffron: true },
]

/** The heart of the plaza: a projector plinth throwing up a column of light, stacked rings and the AURA name. */
export default function Beacon() {
  const { city, carved } = useMats()
  const rings = useRef<THREE.Group>(null)
  const word = useRef<THREE.Group>(null)

  const own = useMemo(
    () => ({
      ring: new THREE.TorusGeometry(1, 0.035, 8, 72).rotateX(Math.PI / 2),
      column: new THREE.CylinderGeometry(1.5, 0.75, 30, 32, 1, true).translate(0, 15, 0),
      word: new THREE.PlaneGeometry(15, 4.7),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const list = rings.current?.children
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const { y, tilt, speed } = RINGS[i]
        list[i].position.y = y + Math.sin(t * 0.9 + i * 1.3) * 0.18
        list[i].rotation.set(tilt, t * speed, tilt * 0.6)
      }
    }
    if (word.current) {
      word.current.position.y = 12.4 + Math.sin(t * 0.7) * 0.22
      // Always readable: turn to face the camera, staying upright.
      word.current.rotation.y = Math.atan2(camera.position.x, camera.position.z)
    }
  })

  return (
    <group>
      <mesh position-y={0.2} material={carved} castShadow receiveShadow>
        <cylinderGeometry args={[3.4, 3.7, 0.4, 48]} />
      </mesh>
      <mesh position-y={0.62} material={city.steel} castShadow receiveShadow>
        <cylinderGeometry args={[1.9, 2.5, 0.5, 48]} />
      </mesh>
      <mesh position-y={0.88} material={city.neonCyan}>
        <cylinderGeometry args={[1.1, 1.1, 0.04, 48]} />
      </mesh>
      <mesh position-y={0.42} rotation-x={Math.PI / 2} material={city.neonSaffron}>
        <torusGeometry args={[3.42, 0.05, 6, 72]} />
      </mesh>
      <mesh position-y={0.9} geometry={own.column} material={city.column} renderOrder={2} />
      <group ref={rings}>
        {RINGS.map(({ r, saffron }) => (
          <mesh key={r} geometry={own.ring} scale={[r, 1.6, r]} material={saffron ? city.neonSaffron : city.neonCyan} />
        ))}
      </group>
      <group ref={word}>
        <mesh geometry={own.word} material={city.hologram} renderOrder={3} />
      </group>
    </group>
  )
}
