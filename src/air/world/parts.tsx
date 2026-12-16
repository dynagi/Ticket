// Small pieces every part of the terminal is built from.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { auraStore } from '../../store/useAuraStore'
import { air } from '../store'
import { textTexture } from './mats'

export type Vec3 = [number, number, number]

/** A box. */
export function B({ p, s, m, r = 0 }: { p: Vec3; s: Vec3; m: THREE.Material; r?: number }) {
  return <mesh position={p} rotation-y={r} material={m} castShadow receiveShadow><boxGeometry args={s} /></mesh>
}

/** A cylinder, standing up unless it is laid down by a rotation outside. */
export function C({ p, r, h, m, r2 = r, rot = 0, sides = 16 }: { p: Vec3; r: number; h: number; m: THREE.Material; r2?: number; rot?: number; sides?: number }) {
  return <mesh position={p} rotation-y={rot} material={m} castShadow receiveShadow><cylinderGeometry args={[r, r2, h, sides]} /></mesh>
}

export const span = (n: number, from: number, to: number) =>
  Array.from({ length: n }, (_, i) => (n === 1 ? (from + to) / 2 : from + ((to - from) * i) / (n - 1)))

/**
 * Shows a world only once its shaders are ready, and then lifts the curtain.
 *
 * A shader is compiled the first time something drawn with it reaches the screen, and until it is
 * done the page can do nothing else — on Windows, where every shader is translated for Direct3D,
 * a new world took long enough for the browser to offer to kill the page. So no frame is drawn
 * while the world is being built and its shaders compiled: the browser compiles them on its own
 * threads, the page goes on answering, and the first frame drawn is one that is ready.
 *
 * `built` says the world has finished arriving, for one that is built a wave at a time.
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
    // One frame on, so everything built in the last wave is in place with its final materials.
    const raf = requestAnimationFrame(() => {
      const world = group.current
      if (!world) return
      // Compile against a stand-in with the real scene's sky and fog but none of its contents,
      // so the lights counted are this world's own — the city behind it is hidden and draws none —
      // and only this world's materials are compiled.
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
    // Two frames drawn, then the curtain goes up on a world that is really there.
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        air.set({ ready: true })
        auraStore.set({ curtain: false })
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      shown.current = false
      air.set({ ready: false })
    }
  }, [ready])

  // Taking over the drawing: until the world is ready, no frame is drawn at all.
  useFrame(({ gl: renderer, scene: all, camera: eye }) => {
    if (shown.current) renderer.render(all, eye)
  }, 1)

  return <group ref={group}>{children}</group>
}

/** Words painted on a plane: counter names, board rows, gate numbers. */
export function Words({ text, color = '#ffffff', p, height = 0.5, r = 0, font, glow = 0 }: { text: string; color?: string; p: Vec3; height?: number; r?: number; font?: string; glow?: number }) {
  const tex = useMemo(() => textTexture(text, color, font), [text, color, font])
  const mat = useMemo(
    () =>
      // Built without the glow keys when there is no glow: three warns about a key whose value is
      // undefined, and a sign without light would print that warning once for every word in the hall.
      new THREE.MeshStandardMaterial({
        map: tex ?? undefined,
        transparent: true,
        depthWrite: false,
        roughness: 0.6,
        side: THREE.DoubleSide,
        ...(glow && tex ? { emissive: new THREE.Color(color), emissiveMap: tex, emissiveIntensity: glow } : {}),
      }),
    [tex, color, glow],
  )
  useEffect(() => () => { mat.dispose(); tex?.dispose() }, [mat, tex])
  if (!tex) return null
  const w = (tex.image as HTMLCanvasElement).width / (tex.image as HTMLCanvasElement).height
  return (
    <mesh position={p} rotation-y={r} material={mat} renderOrder={2}>
      <planeGeometry args={[height * w, height]} />
    </mesh>
  )
}

