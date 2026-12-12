import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import type { Category, Vec3 } from '../../data/categories'
import { shopPose } from '../../data/categories'
import { dayLive } from '../../store/useDayNight'
import { useShopInteraction } from '../CategoryInteraction'
import { useFrame } from '../cityFrame'
import { canvasTexture, redraw } from '../signage'
import { useDisposeOnUnmount } from '../utils'

const box = new THREE.BoxGeometry(1, 1, 1)
const tube = new THREE.CylinderGeometry(1, 1, 1, 28)
const thin = new THREE.CylinderGeometry(1, 1, 1, 10)

/** A block: middle, size, material. */
export function B({ p, s, m, r = 0 }: { p: Vec3; s: Vec3; m: THREE.Material; r?: number }) {
  return <mesh geometry={box} position={p} scale={s} rotation-y={r} material={m} />
}
/** An upright column: foot, radius, height, material. */
export function C({ p, r, h, m, slim = false }: { p: Vec3; r: number; h: number; m: THREE.Material; slim?: boolean }) {
  return <mesh geometry={slim ? thin : tube} position={[p[0], p[1] + h / 2, p[2]]} scale={[r, h, r]} material={m} />
}
export const span = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => (n === 1 ? (from + to) / 2 : from + ((to - from) * i) / (n - 1)))
export const SIDES = [-1, 1] as const

/** Everything in a landmark sits in its entrance hall's space and leads to the same shop. */
export function Site({ category, children }: { category: Category; children: ReactNode }) {
  const { position, rotationY } = shopPose(category)
  return (
    <group position={position} rotation-y={rotationY} {...useShopInteraction(category)}>
      {children}
    </group>
  )
}

/** Free-standing illuminated letters. */
export function Letters({ text, color, width, p, r = 0, font = '800 118px Sora, system-ui, sans-serif' }: { text: string; color: string; width: number; p: Vec3; r?: number; font?: string }) {
  const own = useMemo(() => {
    const w = 1024
    const map = canvasTexture(w, 160, (ctx) => {
      ctx.clearRect(0, 0, w, 160)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = font
      ctx.fillText(text, w / 2, 84, w - 20)
    })
    void document.fonts.load('800 64px Sora').then(() => redraw(map))
    return {
      map,
      material: new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }),
      plane: new THREE.PlaneGeometry(1, 0.15625),
      day: new THREE.Color(color).multiplyScalar(0.9),
      night: new THREE.Color(color).multiplyScalar(2.2),
    }
  }, [text, color, font])
  useDisposeOnUnmount({ a: own.map, b: own.material, c: own.plane })
  useFrame(() => void own.material.color.lerpColors(own.day, own.night, dayLive.glow))
  return <mesh geometry={own.plane} material={own.material} position={p} rotation-y={r} scale={[width, width, 1]} />
}

/** Curved roof: a cross-section drawn front to back, stretched sideways. */
export function roofGeo(length: number, thick: number, profile: (t: number) => [number, number]) {
  const n = 24
  const top: THREE.Vector2[] = []
  const bottom: THREE.Vector2[] = []
  for (let i = 0; i <= n; i++) {
    const [z, y] = profile(i / n)
    top.push(new THREE.Vector2(-z, y + thick))
    bottom.unshift(new THREE.Vector2(-z, y))
  }
  return new THREE.ExtrudeGeometry(new THREE.Shape([...top, ...bottom]), { depth: length, bevelEnabled: false })
    .translate(0, 0, -length / 2)
    .rotateY(Math.PI / 2)
}
