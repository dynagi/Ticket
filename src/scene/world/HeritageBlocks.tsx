import { useMemo } from 'react'
import * as THREE from 'three'
import { useMats } from '../materials'
import { mat4, onionGeo, seededRandom, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'
import { HERITAGE, LOT_DEPTH, LOTS } from './layout'

const F = LOT_DEPTH / 2

/**
 * The buildings along the streets: restored sandstone blocks near the plaza, glass ones further out,
 * all with lit shop windows at street level. Golden domes sit on thin rings of neon.
 */
export default function HeritageBlocks() {
  const m = useMats()
  const { city } = m
  const own = useMemo(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      plane: new THREE.PlaneGeometry(1, 1),
      ring: new THREE.TorusGeometry(1, 0.045, 6, 36).rotateX(Math.PI / 2),
      column: new THREE.CylinderGeometry(0.09, 0.12, 1, 6),
      dome: onionGeo(1, 1, 18),
    }),
    [],
  )
  // The dome comes from the shared geometry cache, so it isn't disposed here.
  useDisposeOnUnmount({ a: own.box, b: own.plane, c: own.ring, d: own.column })

  const data = useMemo(() => {
    const rand = seededRandom(88)
    const out = {
      terrace: [] as THREE.Matrix4[], solar: [] as THREE.Matrix4[], garden: [] as THREE.Matrix4[],
      stone: [] as THREE.Matrix4[], stoneC: [] as string[],
      glass: [] as THREE.Matrix4[], glassC: [] as string[],
      front: [] as THREE.Matrix4[],
      sign: [] as THREE.Matrix4[], signC: [] as string[],
      trim: [] as THREE.Matrix4[], steel: [] as THREE.Matrix4[],
      dome: [] as THREE.Matrix4[], column: [] as THREE.Matrix4[],
      ringCyan: [] as THREE.Matrix4[], ringSaffron: [] as THREE.Matrix4[],
    }
    /** Chhatri: six slim columns, a slab, a neon ring and a golden dome. */
    const chhatri = (x: number, y: number, z: number, r: number, i: number) => {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2
        out.column.push(mat4([x + Math.cos(a) * r * 0.82, y + 0.65, z + Math.sin(a) * r * 0.82], 0, [1, 1.3, 1]))
      }
      out.trim.push(mat4([x, y + 1.38, z], 0, [r * 2.1, 0.16, r * 2.1]))
      out.dome.push(mat4([x, y + 1.45, z], 0, [r, r * 1.5, r]))
      ;(i % 2 ? out.ringCyan : out.ringSaffron).push(mat4([x, y + 1.5, z], 0, r * 1.12))
    }

    /** What's on a flat roof: tiled terrace, then solar panels or a few planters. */
    const roof = (base: THREE.Matrix4, w: number, d: number, h: number, busy: boolean) => {
      const at = (p: [number, number, number], s: [number, number, number], rx = 0) => base.clone().multiply(mat4(p, 0, s, rx))
      out.terrace.push(at([0, h + 0.17, 0], [w - 0.5, 0.3, d - 0.5]))
      if (busy) return
      if (rand() < 0.4) {
        for (const z of [-0.26, 0.04, 0.34]) out.solar.push(at([0, h + 0.75, z * d], [w * 0.68, 0.07, d * 0.2], 0.38))
      } else if (rand() < 0.45) {
        for (let k = 0; k < 3; k++) out.garden.push(at([(rand() - 0.5) * w * 0.6, h + 0.55, (rand() - 0.5) * d * 0.6], [1.5, 0.55 + rand() * 0.5, 1.2]))
      }
    }

    LOTS.forEach((lot, i) => {
      const base = mat4([lot.x, 0, lot.z], lot.rotY)
      const at = (p: [number, number, number], s: [number, number, number]) => base.clone().multiply(mat4(p, 0, s))
      const { w, h } = lot
      ;(lot.modern ? out.glass : out.stone).push(at([0, h / 2, 0], [w, h, LOT_DEPTH]))
      ;(lot.modern ? out.glassC : out.stoneC).push(lot.tint)
      out.front.push(at([0, 1.45, F + 0.03], [w - 0.9, 2.6, 1]))
      out.sign.push(at([0, 3.05, F + 0.1], [w - 1.2, 0.2, 0.12]))
      out.signC.push(lot.sign)
      ;(lot.modern ? out.steel : out.trim).push(at([0, 3.35, F + 0.45], [w - 0.3, 0.12, 1]))
      out.trim.push(at([0, h + 0.15, 0], [w + 0.2, 0.3, LOT_DEPTH + 0.2]))
      roof(base, w, LOT_DEPTH, h, lot.dome)
      if (lot.dome) {
        // Towards the street, where it can be seen from below.
        const fx = Math.sin(lot.rotY)
        const fz = Math.cos(lot.rotY)
        chhatri(lot.x + fx * 1.6, h + 0.3, lot.z + fz * 1.6, 1.35, i)
      }
    })
    HERITAGE.forEach((b, i) => {
      out.stone.push(mat4([b.x, b.h / 2, b.z], 0, [b.w, b.h, b.d]))
      out.stoneC.push(b.tint)
      out.trim.push(mat4([b.x, b.h + 0.15, b.z], 0, [b.w + 0.2, 0.3, b.d + 0.2]))
      roof(mat4([b.x, 0, b.z]), b.w, b.d, b.h, b.dome)
      if (b.dome) chhatri(b.x, b.h + 0.3, b.z, 1.7, i)
    })
    return out
  }, [])

  return (
    <group>
      <Instances geometry={own.box} material={city.stone} matrices={data.stone} colors={data.stoneC} onClick={walkToClicked} />
      <Instances geometry={own.box} material={city.glass} matrices={data.glass} colors={data.glassC} onClick={walkToClicked} />
      <Instances geometry={own.plane} material={city.storefront} matrices={data.front} shadows={false} />
      <Instances geometry={own.box} material={city.sign} matrices={data.sign} colors={data.signC} shadows={false} />
      <Instances geometry={own.box} material={m.carved} matrices={data.trim} />
      <Instances geometry={own.box} material={city.terrace} matrices={data.terrace} shadows={false} receive />
      <Instances geometry={own.box} material={city.solar} matrices={data.solar} shadows={false} receive />
      <Instances geometry={own.box} material={city.garden} matrices={data.garden} shadows={false} receive />
      <Instances geometry={own.box} material={city.steel} matrices={data.steel} shadows={false} />
      <Instances geometry={own.column} material={m.carved} matrices={data.column} shadows={false} />
      <Instances geometry={own.dome} material={m.gold} matrices={data.dome} />
      <Instances geometry={own.ring} material={city.neonCyan} matrices={data.ringCyan} shadows={false} />
      <Instances geometry={own.ring} material={city.neonSaffron} matrices={data.ringSaffron} shadows={false} />
    </group>
  )
}
