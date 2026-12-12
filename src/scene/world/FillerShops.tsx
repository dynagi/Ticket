import { useMemo } from 'react'
import * as THREE from 'three'
import { useMats } from '../materials'
import { archGeo, mat4, onionGeo, seededRandom, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'
import { LOT_DEPTH, LOTS } from './layout'

const D = LOT_DEPTH
const GOODS = ['#e3a21a', '#b22222', '#6b8e23', '#f28c28', '#6a1b9a', '#f4d03f', '#c2185b', '#2e5aa8', '#f6e7c8']

/**
 * The everyday bazaar between the ticket shops: two- and three-storey shop-houses in Jaipur pink,
 * ochre and Jodhpur blue, each with an open shop front, a counter of goods, a striped awning,
 * arched upper windows and sometimes a jharokha balcony, rooftop dome or water tank.
 */
export default function FillerShops() {
  const m = useMats()

  const own = useMemo(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      plane: new THREE.PlaneGeometry(1, 1),
      tankGeo: new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12),
      window: archGeo(0.75, 1.35),
      dome: onionGeo(1, 1, 16),
      body: new THREE.MeshStandardMaterial({ color: new THREE.Color(1.55, 1.45, 1.35), roughness: 0.9, map: m.sandstone.map, normalMap: m.sandstone.normalMap }),
      tint: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      cloth: new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }),
      recess: new THREE.MeshStandardMaterial({ color: '#2a150b', emissive: '#ff9a4a', emissiveIntensity: 0.12, roughness: 1 }),
      darkWindow: new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 1 }),
      tank: new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.7 }),
    }),
    [m],
  )
  // Shared textures belong to the materials provider; only dispose what was created here.
  useDisposeOnUnmount({
    a: own.box, b: own.plane, c: own.tankGeo, e: own.tint, f: own.cloth, g: own.recess, h: own.darkWindow, i: own.tank, j: own.body,
  })

  const data = useMemo(() => {
    const rand = seededRandom(77)
    const out = {
      body: [] as THREE.Matrix4[], bodyC: [] as string[],
      recess: [] as THREE.Matrix4[],
      counter: [] as THREE.Matrix4[],
      goods: [] as THREE.Matrix4[], goodsC: [] as string[],
      awning: [] as THREE.Matrix4[], awningC: [] as string[],
      sign: [] as THREE.Matrix4[], signC: [] as string[],
      cornice: [] as THREE.Matrix4[],
      lit: [] as THREE.Matrix4[], dark: [] as THREE.Matrix4[],
      jharokha: [] as THREE.Matrix4[], jDome: [] as THREE.Matrix4[], bracket: [] as THREE.Matrix4[],
      tank: [] as THREE.Matrix4[], roofDome: [] as THREE.Matrix4[], drum: [] as THREE.Matrix4[],
    }
    for (const lot of LOTS) {
      const base = mat4([lot.x, 0, lot.z], lot.rotY)
      const at = (p: [number, number, number], s: number | [number, number, number] = 1, rx = 0) => base.clone().multiply(mat4(p, 0, s, rx))
      const { w, h } = lot
      const f = D / 2

      out.body.push(at([0, h / 2, 0], [w, h, D]))
      out.bodyC.push(lot.facade)
      out.recess.push(at([0, 1.42, f + 0.01], [w - 1, 2.55, 1]))
      out.counter.push(at([0, 0.45, f + 0.4], [w - 1.6, 0.9, 0.75]))
      const n = Math.max(3, Math.floor((w - 1.8) / 0.6))
      for (let i = 0; i < n; i++) {
        const x = -(w - 2) / 2 + ((i + 0.5) / n) * (w - 2)
        out.goods.push(at([x, 0.98, f + 0.4], [0.42, 0.14 + rand() * 0.14, 0.5]))
        out.goodsC.push(GOODS[Math.floor(rand() * GOODS.length)])
      }
      out.sign.push(at([0, 2.92, f + 0.02], [w - 1.2, 0.42, 1]))
      out.signC.push(lot.awning)
      out.awning.push(at([0, 3.18, f + 0.75], [w - 0.3, 0.05, 1.6], 0.32))
      out.awningC.push(lot.awning)

      for (let k = 1; k <= lot.floors; k++) {
        out.cornice.push(at([0, k * 3.4 - 0.05, f + 0.08], [w + 0.15, 0.16, 0.3]))
      }
      out.cornice.push(at([0, h + 0.22, f - 0.1], [w + 0.1, 0.45, 0.25]))

      const cols = Math.max(2, Math.floor(w / 2.1))
      for (let k = 1; k < lot.floors; k++) {
        for (let c = 0; c < cols; c++) {
          const x = -w / 2 + ((c + 0.5) / cols) * w
          if (lot.jharokha && k === 1 && Math.abs(x) < 1) continue
          ;(rand() < 0.35 ? out.lit : out.dark).push(at([x, k * 3.4 + 0.55, f + 0.02]))
        }
      }
      if (lot.jharokha) {
        out.bracket.push(at([0, 3.95, f + 0.4], [1.7, 0.16, 0.9]))
        out.jharokha.push(at([0, 4.75, f + 0.35], [1.4, 1.45, 0.75]))
        out.jDome.push(at([0, 5.47, f + 0.35], [0.62, 0.8, 0.45]))
      }
      if (lot.tank) out.tank.push(at([w / 2 - 1, h + 0.55, -1.6]))
      if (lot.dome) {
        out.drum.push(at([-w / 4, h + 0.2, -0.8], [1.9, 0.4, 1.9]))
        out.roofDome.push(at([-w / 4, h + 0.4, -0.8], [0.95, 1.4, 0.95]))
      }
    }
    return out
  }, [])

  return (
    <group>
      <Instances geometry={own.box} material={own.body} matrices={data.body} colors={data.bodyC} onClick={walkToClicked} />
      <Instances geometry={own.plane} material={own.recess} matrices={data.recess} shadows={false} receive />
      <Instances geometry={own.box} material={m.wood} matrices={data.counter} />
      <Instances geometry={own.box} material={own.tint} matrices={data.goods} colors={data.goodsC} shadows={false} />
      <Instances geometry={own.plane} material={own.tint} matrices={data.sign} colors={data.signC} shadows={false} />
      <Instances geometry={own.box} material={own.cloth} matrices={data.awning} colors={data.awningC} />
      <Instances geometry={own.box} material={m.carved} matrices={data.cornice} />
      <Instances geometry={own.window} material={m.windowGlow} matrices={data.lit} shadows={false} receive={false} />
      <Instances geometry={own.window} material={own.darkWindow} matrices={data.dark} shadows={false} receive={false} />
      <Instances geometry={own.box} material={m.carved} matrices={data.bracket} />
      <Instances geometry={own.box} material={m.marble} matrices={data.jharokha} />
      <Instances geometry={own.dome} material={m.marble} matrices={data.jDome} />
      <Instances geometry={own.tankGeo} material={own.tank} matrices={data.tank} />
      <Instances geometry={own.box} material={m.carved} matrices={data.drum} />
      <Instances geometry={own.dome} material={m.marble} matrices={data.roofDome} />
    </group>
  )
}
