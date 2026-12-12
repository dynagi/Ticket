import { useMemo } from 'react'
import * as THREE from 'three'
import { BUILDINGS, type Style } from '../../city/buildings'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { BLADES, SHOP_NAMES, STOREFRONT_CELLS } from '../cityTextures'
import { useMats } from '../materials'
import { mat4, onionGeo, seededRandom, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'

const KINDS = STOREFRONT_CELLS.cols * STOREFRONT_CELLS.rows
const STYLES: Style[] = ['glass', 'fins', 'brick', 'stone', 'homes', 'round']

/** Instances being gathered for one draw call. */
class Bag {
  m: THREE.Matrix4[] = []
  c: string[] = []
  cells: [number, number][] = []
}

/**
 * Every building that isn't a landmark. Walls are boxes wearing a window texture, so six styles of
 * architecture with their roofs, ledges, shop fronts and signs take about forty draw calls.
 */
export default function Buildings({ tier }: { tier: DeviceTier }) {
  const m = useMats()
  const { city } = m
  const own = useMemo(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 28),
      plane: new THREE.PlaneGeometry(1, 1),
      ring: new THREE.TorusGeometry(1, 0.045, 6, 32).rotateX(Math.PI / 2),
      halo: new THREE.TorusGeometry(0.5, 0.012, 6, 40).rotateX(Math.PI / 2),
      disc: new THREE.CylinderGeometry(1, 1, 1, 20),
      column: new THREE.CylinderGeometry(0.09, 0.12, 1, 6),
      mast: new THREE.CylinderGeometry(0.12, 0.35, 1, 6).translate(0, 0.5, 0),
      ball: new THREE.SphereGeometry(0.55, 8, 6),
      cone: new THREE.ConeGeometry(1.15, 0.8, 10),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  const data = useMemo(() => {
    const rand = seededRandom(88)
    const wallBags = () => Object.fromEntries(STYLES.map((s) => [s, new Bag()])) as Record<Style, Bag>
    const walls = wallBags()
    const far = wallBags()
    const l = {
      slab: new Bag(), trim: new Bag(), steel: new Bag(), terrace: new Bag(), garden: new Bag(), solar: new Bag(), pads: new Bag(), padRings: new Bag(),
      masts: new Bag(), beacons: new Bag(), tanks: new Bag(), tankRoofs: new Bag(), domes: new Bag(), columns: new Bag(), plant: new Bag(), discs: new Bag(),
      front: new Bag(), name: new Bag(), awning: new Bag(), strip: new Bag(), blade: new Bag(),
      cyan: new Bag(), saffron: new Bag(), violet: new Bag(), haloCyan: new Bag(), haloViolet: new Bag(),
    }
    let shops = 0

    BUILDINGS.forEach((b, i) => {
      // Phones and tablets get a thinner skyline.
      if (b.far && ((tier === 'mobile' && i % 2) || (tier === 'tablet' && i % 3 === 0))) return
      const base = mat4([b.x, 0, b.z], b.rotY)
      const put = (bag: Bag, p: [number, number, number], s: [number, number, number] = [1, 1, 1], rx = 0) => void bag.m.push(base.clone().multiply(mat4(p, 0, s, rx)))
      const shell = (b.far ? far : walls)[b.style]
      const round = b.style === 'round'
      const old = b.style === 'stone' || b.style === 'brick'
      let { w, d } = b
      const wall = (y0: number, y1: number) => {
        put(shell, [0, (y0 + y1) / 2, 0], [w, y1 - y0, d])
        shell.c.push(b.tint)
      }

      let y = 0
      if (round) {
        w = d = Math.min(w, d) - 0.4
        if (b.shop) {
          // A square base keeps the street wall unbroken.
          put(walls.glass, [0, 2.8, 0], [b.w, 5.6, b.d])
          walls.glass.c.push(b.tint)
          put(l.slab, [0, 5.7, 0], [b.w + 0.3, 0.3, b.d + 0.3])
          y = 5.6
        }
      }
      // Taller buildings step in on the way up, above where shops and screens hang.
      const steps = round ? 0 : b.h > 52 ? 2 : b.h > 25 && b.style !== 'homes' ? 1 : 0
      for (let k = 0; k < steps; k++) {
        const top = b.h * (k === 0 ? 0.64 + rand() * 0.12 : 0.87)
        wall(y, top)
        put(l.slab, [0, top + 0.1, 0], [w + 0.25, 0.2, d + 0.25])
        y = top
        w *= 0.76
        d *= 0.76
      }
      wall(y, b.h)

      const top = b.h
      if (round) put(l.discs, [0, top + 0.2, 0], [w / 2 + 0.2, 0.4, d / 2 + 0.2])
      else put(old ? l.trim : l.slab, [0, top + 0.2, 0], [w + 0.4, 0.4, d + 0.4])

      if (b.crown && round) put(b.crown === 'violet' ? l.haloViolet : l.haloCyan, [0, top + 0.1, 0], [w + 0.5, 6, d + 0.5])
      else if (b.crown) {
        const rim = l[b.crown]
        for (const s of [1, -1]) {
          put(rim, [0, top + 0.1, s * (d / 2 + 0.24)], [w + 0.6, 0.2, 0.12])
          put(rim, [s * (w / 2 + 0.24), top + 0.1, 0], [0.12, 0.2, d + 0.6])
          // Neon running down the front corners of the tall ones.
          if (!b.far && b.h > 24) put(rim, [s * (b.w / 2 + 0.02), b.h * 0.31 + 2, b.d / 2 + 0.02], [0.13, b.h * 0.62 - 4, 0.13])
        }
      }

      const roof = top + 0.4
      if (b.roof === 'garden') {
        for (let k = 0; k < (b.far ? 2 : 4); k++) {
          const s = 0.9 + rand() * 1.1
          put(l.garden, [(rand() - 0.5) * w * 0.6, roof + s * 0.35, (rand() - 0.5) * d * 0.6], [s * 1.5, s * 0.8, s * 1.3])
        }
      } else if (b.roof === 'helipad') {
        const r = Math.min(w, d) * 0.36
        put(l.pads, [0, roof + 0.12, 0], [r, 0.24, r])
        put(l.padRings, [0, roof + 0.28, 0], [r * 0.8, 1.5, r * 0.8])
      } else if (b.roof === 'mast') {
        const h = 5 + b.h * 0.12
        put(l.masts, [0, roof, 0], [1, h, 1])
        put(l.beacons, [0, roof + h, 0])
      } else if (b.roof === 'tank') {
        const tx = (rand() - 0.5) * w * 0.4
        const tz = (rand() - 0.5) * d * 0.4
        put(l.tanks, [tx, roof + 2.3, tz], [1.05, 1.9, 1.05])
        put(l.tankRoofs, [tx, roof + 3.6, tz])
        for (const sx of [1, -1]) for (const sz of [1, -1]) put(l.columns, [tx + sx * 0.7, roof + 0.7, tz + sz * 0.7], [1, 1.4, 1])
      } else if (b.roof === 'solar') {
        for (const z of [-0.26, 0.04, 0.34]) put(l.solar, [0, roof + 0.5, z * d], [w * 0.68, 0.07, d * 0.2], 0.38)
      } else if (b.roof === 'dome') {
        // Chhatri: slim columns, a slab, a ring of neon and a golden dome, set towards the street.
        const r = Math.min(1.5, w * 0.22)
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2
          put(l.columns, [Math.cos(a) * r * 0.82, roof + 0.65, 1.4 + Math.sin(a) * r * 0.82], [1, 1.3, 1])
        }
        put(l.trim, [0, roof + 1.38, 1.4], [r * 2.1, 0.16, r * 2.1])
        put(l.domes, [0, roof + 1.45, 1.4], [r, r * 1.5, r])
        put(l.padRings, [0, roof + 1.5, 1.4], [r * 1.12, 1, r * 1.12])
      }
      if (b.far) return

      // Lift housings and air handling, so no roof is bare.
      if (b.roof !== 'dome' && b.roof !== 'board') put(l.plant, [(rand() < 0.5 ? -1 : 1) * w * 0.3, roof + 0.8, -d * 0.3], [w * 0.22, 1.6, d * 0.22])
      if (b.style === 'stone' && b.h < 16) put(l.terrace, [0, top + 0.3, 0], [w - 0.4, 0.3, d - 0.4])
      if (b.style === 'brick') put(l.trim, [0, top - 1.5, 0], [w + 0.3, 0.22, d + 0.3])
      if (!b.shop) return

      const front = b.d / 2
      const n = Math.max(1, Math.round(b.w / 7.5))
      const bay = (b.w - 0.7) / n
      for (let k = 0; k < n; k++) {
        const kind = (shops * 5 + k * 3) % KINDS
        const x = -b.w / 2 + 0.35 + bay * (k + 0.5)
        const board = Math.min(bay - 0.5, 4.4)
        put(l.front, [x, 1.55, front + 0.03], [bay - 0.4, 2.8, 1])
        l.front.cells.push([kind % STOREFRONT_CELLS.cols, Math.floor(kind / STOREFRONT_CELLS.cols)])
        put(l.name, [x, 3.5, front + 0.12], [board, board / 4.6, 1])
        l.name.cells.push([kind, shops % SHOP_NAMES.rows])
        if (b.h < 24) {
          put(l.awning, [x, 2.98, front + 0.62], [bay - 0.3, 0.06, 1.25], 0.2)
          l.awning.c.push(b.sign)
        }
        shops++
      }
      put(l.strip, [0, 4.12, front + 0.1], [b.w - 0.3, 0.1, 0.1])
      l.strip.c.push(b.sign)
      put(old ? l.trim : l.steel, [0, 4.28, front + 0.28], [b.w - 0.1, 0.16, 0.56])
      if (b.h > 9.5 && (b.district === 'centre' || b.district === 'show' || rand() < 0.42)) {
        const h = Math.min(7, b.h - 6)
        put(l.blade, [(rand() < 0.5 ? 1 : -1) * (b.w / 2 - 0.4), 4.9 + h / 2, front + 1.05], [0.22, h, h / 4])
        const word = Math.floor(rand() * BLADES.cols * BLADES.rows)
        l.blade.cells.push([word % BLADES.cols, Math.floor(word / BLADES.cols)])
      }
    })
    return { walls, far, l }
  }, [tier])

  const { walls, far, l } = data
  return (
    <group>
      {STYLES.map((k) => (
        <group key={k}>
          <Instances geometry={k === 'round' ? own.tube : own.box} material={city[k]} matrices={walls[k].m} colors={walls[k].c} onClick={walkToClicked} />
          <Instances geometry={k === 'round' ? own.tube : own.box} material={city[k]} matrices={far[k].m} colors={far[k].c} shadows={false} />
        </group>
      ))}
      <Instances geometry={own.plane} material={city.storefront} matrices={l.front.m} cells={l.front.cells} shadows={false} />
      <Instances geometry={own.plane} material={city.shopName} matrices={l.name.m} cells={l.name.cells} shadows={false} />
      <Instances geometry={own.box} material={city.blade} matrices={l.blade.m} cells={l.blade.cells} shadows={false} />
      <Instances geometry={own.box} material={city.awning} matrices={l.awning.m} colors={l.awning.c} />
      <Instances geometry={own.box} material={city.sign} matrices={l.strip.m} colors={l.strip.c} shadows={false} />
      <Instances geometry={own.box} material={city.concrete} matrices={l.slab.m} shadows={false} receive />
      <Instances geometry={own.disc} material={city.concrete} matrices={l.discs.m} shadows={false} receive />
      <Instances geometry={own.box} material={city.concrete} matrices={l.plant.m} shadows={false} receive />
      <Instances geometry={own.box} material={m.carved} matrices={l.trim.m} />
      <Instances geometry={own.box} material={city.steel} matrices={l.steel.m} shadows={false} />
      <Instances geometry={own.box} material={city.terrace} matrices={l.terrace.m} shadows={false} receive />
      <Instances geometry={own.box} material={city.garden} matrices={l.garden.m} shadows={false} receive />
      <Instances geometry={own.box} material={city.solar} matrices={l.solar.m} shadows={false} receive />
      <Instances geometry={own.disc} material={city.black} matrices={l.pads.m} shadows={false} receive />
      <Instances geometry={own.ring} material={city.neonSaffron} matrices={l.padRings.m} shadows={false} />
      <Instances geometry={own.mast} material={city.steel} matrices={l.masts.m} shadows={false} />
      <Instances geometry={own.ball} material={city.aviation} matrices={l.beacons.m} shadows={false} />
      <Instances geometry={own.disc} material={city.tank} matrices={l.tanks.m} shadows={false} receive />
      <Instances geometry={own.cone} material={city.tank} matrices={l.tankRoofs.m} shadows={false} />
      <Instances geometry={own.column} material={m.carved} matrices={l.columns.m} shadows={false} />
      {/* The dome comes from the shared geometry cache, so it isn't disposed here. */}
      <Instances geometry={onionGeo(1, 1, 18)} material={m.gold} matrices={l.domes.m} />
      <Instances geometry={own.box} material={city.neonCyan} matrices={l.cyan.m} shadows={false} />
      <Instances geometry={own.box} material={city.neonSaffron} matrices={l.saffron.m} shadows={false} />
      <Instances geometry={own.box} material={city.neonViolet} matrices={l.violet.m} shadows={false} />
      <Instances geometry={own.halo} material={city.neonCyan} matrices={l.haloCyan.m} shadows={false} />
      <Instances geometry={own.halo} material={city.neonViolet} matrices={l.haloViolet.m} shadows={false} />
    </group>
  )
}
