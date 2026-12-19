// Small pieces the station needs that the airport's kit does not quite cover: a curtain that tells
// the station's own store when the world is ready, and a chase camera that knows the station walls.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { auraStore } from '../../store/useAuraStore'
import { rail } from '../store'
import { obstacles, standable } from './station'

/**
 * Shows a world only once its shaders are compiled, then lifts the curtain — the airport's
 * `Reveal`, reporting to the station's store. See src/air/world/parts.tsx for why: compiling on
 * the first frame froze Windows browsers long enough to offer to kill the page.
 */
export function Reveal({ built = true, children }: { built?: boolean; children: ReactNode }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const group = useRef<THREE.Group>(null)
  const shown = useRef(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!built || ready) return
    let live = true
    const raf = requestAnimationFrame(() => {
      const world = group.current
      if (!world) return
      const stage = new THREE.Scene()
      stage.environment = scene.environment
      stage.fog = scene.fog
      const done = () => live && setReady(true)
      gl.compileAsync(world, camera, stage).then(done, done)
    })
    return () => {
      live = false
      cancelAnimationFrame(raf)
    }
  }, [built, ready, gl, scene, camera])

  useEffect(() => {
    if (!ready) return
    shown.current = true
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        rail.set({ ready: true })
        auraStore.set({ curtain: false })
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      shown.current = false
      rail.set({ ready: false })
    }
  }, [ready])

  useFrame(({ gl: renderer, scene: all, camera: eye }) => {
    if (shown.current) renderer.render(all, eye)
  }, 1)

  return <group ref={group}>{children}</group>
}

/** How far behind the traveller the camera rides, how high, and where it looks. */
export interface Boom {
  back: number
  up: number
  /** Height of the point it looks at, and how far ahead of the traveller that point is. */
  aim: number
  ahead: number
  /** How far to the traveller's right the camera and its aim slide, so what they face sits left of
   * the panel on a wide screen. */
  side?: number
}

/** Over the shoulder, for walking the halls. */
export const CLOSE: Boom = { back: 4.6, up: 2.5, aim: 1.6, ahead: 2.4 }
/** Stood well back in the forecourt, so the whole façade and its dome are in the picture. */
export const WIDE: Boom = { back: 26, up: 4, aim: 20, ahead: 30 }

/**
 * Standing at a place, the camera steps back to take in the whole of it: the route map over the
 * reservation windows, the stall's sign, the board hung high over the concourse.
 */
export const AT_PLACE: Partial<Record<string, Boom>> = {
  booking: { back: 7.2, up: 2.6, aim: 4.4, ahead: 3, side: 1.6 },
  chai: { back: 5.6, up: 2.7, aim: 1.9, ahead: 2, side: 1.2 },
  payment: { back: 6, up: 2.6, aim: 2.4, ahead: 3, side: 1.6 },
  board: { back: 4, up: 1.9, aim: 7.4, ahead: 8, side: 3.2 },
  platform: { back: 5.2, up: 2.4, aim: 2.2, ahead: 4, side: 1.2 },
}

/**
 * The shot for a traveller standing at (x, z) facing `angle` (0 faces +z). The boom shortens in
 * steps until the camera stands somewhere a person could stand, so it never looks through a wall.
 */
export function chaseShot(x: number, z: number, angle: number, boom: Boom, boxes = obstacles()) {
  const fx = Math.sin(angle)
  const fz = Math.cos(angle)
  // The traveller's right, along the floor.
  const rx = -fz
  const rz = fx
  let side = boom.side ?? 0
  let reach = boom.back
  // The wide shot stands out in the street, where there is nothing to bump into.
  if (boom.back < 10) {
    while (side > 0.2 && !standable(x - fx * reach + rx * side, z - fz * reach + rz * side, boxes)) side -= 0.4
    while (reach > 0.4 && !standable(x - fx * reach + rx * side, z - fz * reach + rz * side, boxes)) reach -= 0.4
  }
  const k = reach / boom.back
  return {
    pos: [x - fx * reach + rx * side, 1.2 + (boom.up - 1.2) * Math.max(0.35, k), z - fz * reach + rz * side] as [number, number, number],
    aim: [x + fx * boom.ahead + rx * side, boom.aim, z + fz * boom.ahead + rz * side] as [number, number, number],
    reach,
  }
}

/**
 * An evening over Mumbai: deep blue overhead, through violet to a band of orange where the sun
 * went down over the Arabian Sea, to the west. Converted to the screen's colour space, so the
 * colours come out as written rather than nearly black.
 */
export function EveningSky({ radius = 950 }: { radius?: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          high: { value: new THREE.Color('#203a78') },
          mid: { value: new THREE.Color('#6a5a96') },
          band: { value: new THREE.Color('#f09a5c') },
          low: { value: new THREE.Color('#2b2436') },
        },
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 high; uniform vec3 mid; uniform vec3 band; uniform vec3 low;
          varying vec3 vWorld;
          void main() {
            vec3 d = normalize(vWorld - cameraPosition);
            float h = d.y;
            // The west, where the sun has gone down, glows; the east is already night.
            float west = pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(-0.85, 0.0, 0.5)))), 2.0);
            vec3 col = mix(mid, high, smoothstep(0.12, 0.6, h));
            col = mix(mix(band, mid, 0.55 - west * 0.55), col, smoothstep(0.0, 0.16 + west * 0.1, h));
            col = mix(low, col, smoothstep(-0.06, 0.01, h));
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[radius, 32, 20]} />
    </mesh>
  )
}
