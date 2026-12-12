import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment as EnvMap, Sky } from '@react-three/drei'
import * as THREE from 'three'
import type { DeviceTier } from '../hooks/useDeviceTier'
import { navLive } from '../navigation/graph'

const SUN: [number, number, number] = [-60, 9, -100]
/** Direction the sunlight travels from (normalised later); low in the west for long golden-hour shadows. */
const SUN_OFFSET = new THREE.Vector3(-32, 30, 16)

/** Golden-hour sky, haze and lighting. One shadow-casting sun, whose shadow box follows the camera. */
export default function Environment({ tier }: { tier: DeviceTier }) {
  const shadowSize = tier === 'desktop' ? 2048 : 1024
  const sun = useRef<THREE.DirectionalLight>(null)
  const scene = useThree((s) => s.scene)
  const extent = useRef(0)

  useFrame(() => {
    const light = sun.current
    if (light) {
      const fx = navLive.focusX
      const fz = navLive.focusZ
      light.position.set(fx + SUN_OFFSET.x, SUN_OFFSET.y, fz + SUN_OFFSET.z)
      light.target.position.set(fx, 0, fz)
      light.target.updateMatrixWorld()
      // Tight shadows at street level, a wider box from the air.
      const want = navLive.street ? 32 : 70
      if (want !== extent.current) {
        extent.current = want
        const cam = light.shadow.camera
        cam.left = cam.bottom = -want
        cam.right = cam.top = want
        cam.updateProjectionMatrix()
      }
    }
    const fog = scene.fog as THREE.Fog | null
    if (fog) {
      // Haze closes in at street level and opens up for the aerial view.
      const near = navLive.street ? 45 : 190
      const far = navLive.street ? 190 : 560
      fog.near += (near - fog.near) * 0.05
      fog.far += (far - fog.far) * 0.05
    }
  })

  return (
    <>
      <Sky distance={4500} sunPosition={SUN} turbidity={7} rayleigh={2.6} mieCoefficient={0.006} mieDirectionalG={0.86} />
      <fog attach="fog" args={['#eeae7a', 190, 560]} />

      {/* Image-based lighting from the same sunset sky, for warm reflections on gold and marble. */}
      <EnvMap frames={1} resolution={128} environmentIntensity={0.55}>
        <Sky distance={4500} sunPosition={SUN} turbidity={7} rayleigh={2.6} mieCoefficient={0.006} mieDirectionalG={0.86} />
      </EnvMap>

      <hemisphereLight args={['#ffd2a0', '#6a3a1f', 0.85]} />
      <ambientLight intensity={0.18} color="#ffcf9a" />
      <directionalLight
        ref={sun}
        intensity={2.6}
        color="#ffb26a"
        castShadow={tier !== 'mobile'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      {/* Soft fill from the right so shop fronts facing away from the sun stay readable. */}
      <directionalLight position={[30, 14, 12]} intensity={0.6} color="#ffc895" />
    </>
  )
}
