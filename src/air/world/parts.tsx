// Small pieces every part of the terminal is built from.

import { useEffect, useMemo } from 'react'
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
 * Lifts the curtain once the world has really drawn. Every world in the terminal renders this on
 * its first frame, so a slow step can never leave the visitor looking at nothing.
 */
export function Ready() {
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        air.set({ ready: true })
        auraStore.set({ curtain: false })
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      air.set({ ready: false })
    }
  }, [])
  return null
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

/** A light that hangs in the roof over a counter. */
export function Downlight({ p, color = '#ffeccd', power = 14 }: { p: Vec3; color?: string; power?: number }) {
  return <pointLight position={p} color={color} intensity={power} distance={18} decay={2} />
}
