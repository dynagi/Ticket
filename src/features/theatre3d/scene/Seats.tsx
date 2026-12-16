// Every seat in the hall as instanced meshes: padded cushions and backs in tufted velvet with a
// soft sheen, the plastic shell behind each back, armrests, arm stands, cup holders, a contact
// shadow on the floor under each seat, and the recliners' footrests; in 4DX also the motion bases (one per four seats), the head unit
// on each seat back with its two jets, and the water button on the armrest. Colours come from
// the step you are at: tier colours on the seat map, grey for booked, yellow for yours and for
// the one under the pointer; real velvet and leather once you sit down. They repaint only when
// something changes, never every frame. In 4DX the whole block heaves with the motion.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { roundedBox } from '../geometry/roundedBox'
import { contactShadowTexture, tuftTexture } from '../textures/proceduralTextures'
import { useTheatreStore } from '../store/theatreStore'

const BOOKED = new THREE.Color('#3e3b4c')
const HELD = new THREE.Color('#ff9f1c')
const MINE = new THREE.Color('#ffc83d')
const HOVER = new THREE.Color('#ffe9a6')

export default function Seats() {
  const { director, quality } = useRuntime()
  const store = useTheatreStore()
  const { hall } = director
  const shadows = quality === 'high'

  const built = useMemo(() => {
    const seats = hall.seats
    const NS = seats.length
    const NA = NS + hall.rows.length * 4
    const unit = new THREE.BoxGeometry(1, 1, 1)
    // Padded shapes: the cushion lies flat, the back stands up; shells and armrests are firmer.
    const cushionGeo = roundedBox(0.22).rotateX(-Math.PI / 2)
    const backGeo = roundedBox(0.22)
    const shellGeo = roundedBox(0.15)
    const armGeo = roundedBox(0.3)
    const blotGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const tuft = tuftTexture(8)
    const blot = contactShadowTexture()
    const cupGeo = new THREE.CylinderGeometry(0.045, 0.04, 0.07, 12, 1, true)
    const nozGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8)
    const btnGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.012, 10)
    // Velvet: a soft sheen at grazing angles over the tufted weave.
    const seatMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.8, map: tuft, bumpMap: tuft, bumpScale: 0.035, sheen: 1, sheenColor: new THREE.Color(0.2, 0.18, 0.22), sheenRoughness: 0.6 })
    const shellMat = new THREE.MeshStandardMaterial({ color: '#2c2a33', roughness: 0.45, metalness: 0 })
    const blotMat = new THREE.MeshBasicMaterial({ map: blot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    const armMat = new THREE.MeshStandardMaterial({ color: '#1a1722', roughness: 0.5, metalness: 0.15 })
    const steelMat = new THREE.MeshStandardMaterial({ color: '#8a8f99', roughness: 0.35, metalness: 0.8 })
    const nozMat = new THREE.MeshBasicMaterial({ color: '#6fd3ff' })
    const btnMat = new THREE.MeshBasicMaterial({ color: '#4fb6ff' })
    const recliners = seats.filter((s) => hall.tiers[s.tier].recliner).map((s) => s.index)
    const moving = seats.filter((s) => hall.tiers[s.tier].motion).length
    const cushion = new THREE.InstancedMesh(cushionGeo, seatMat, NS)
    const back = new THREE.InstancedMesh(backGeo, seatMat, NS)
    const shell = new THREE.InstancedMesh(shellGeo, shellMat, NS)
    const contact = new THREE.InstancedMesh(blotGeo, blotMat, NS)
    const arms = new THREE.InstancedMesh(armGeo, armMat, NA)
    const stands = new THREE.InstancedMesh(unit, armMat, NA)
    const cups = new THREE.InstancedMesh(cupGeo, armMat, NA)
    const foot = new THREE.InstancedMesh(unit, seatMat, Math.max(1, recliners.length))
    const bases = new THREE.InstancedMesh(unit, steelMat, Math.max(1, Math.ceil(moving / 4) + hall.rows.length))
    const heads = new THREE.InstancedMesh(unit, armMat, Math.max(1, moving))
    const jets = new THREE.InstancedMesh(nozGeo, nozMat, Math.max(1, moving * 2))
    const buttons = new THREE.InstancedMesh(btnGeo, btnMat, Math.max(1, moving))
    const d = new THREE.Object3D()
    const put = (im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0) => {
      d.position.set(x, y, z)
      d.rotation.set(rx, 0, 0)
      d.scale.set(sx, sy, sz)
      d.updateMatrix()
      im.setMatrixAt(i, d.matrix)
    }
    let ai = 0
    let fi = 0
    let mi = 0
    let bi = 0
    seats.forEach((s, i) => {
      const t = hall.tiers[s.tier]
      const rec = !!t.recliner
      const { x, z, width: w } = s
      const y = s.y + s.lift
      if (rec) {
        put(cushion, i, x, y + 0.46, z, w * 0.78, 0.24, 0.64, -0.04)
        put(back, i, x, y + 0.98, z + 0.38, w * 0.8, 1.02, 0.22, 0.2)
        put(shell, i, x, y + 0.98, z + 0.52, w * 0.84, 1.04, 0.08, 0.2)
        put(foot, fi++, x, y + 0.28, z - 0.44, w * 0.7, 0.22, 0.3, 0.3)
      } else if (t.motion) {
        put(cushion, i, x, y + 0.44, z + 0.02, w * 0.82, 0.15, 0.52, -0.06)
        put(back, i, x, y + 0.95, z + 0.3, w * 0.84, 1.0, 0.14, 0.14)
        put(shell, i, x, y + 0.95, z + 0.4, w * 0.88, 1.02, 0.06, 0.14)
        put(heads, mi, x, y + 1.42, z + 0.37, w * 0.62, 0.14, 0.2, 0.14)
        put(jets, mi * 2, x - 0.09, y + 1.4, z + 0.48, 1, 1, 1, Math.PI / 2)
        put(jets, mi * 2 + 1, x + 0.09, y + 1.4, z + 0.48, 1, 1, 1, Math.PI / 2)
        put(buttons, mi, x - w / 2, y + 0.685, z - 0.18, 1, 1, 1)
        mi++
        if (s.pos % 4 === 0) {
          const n = Math.min(4, hall.rows[s.row].blocks[s.block] - s.pos)
          put(bases, bi++, x + (w * (n - 1)) / 2, s.y + 0.11, z + 0.05, w * n - 0.06, 0.22, 0.95)
        }
      } else {
        put(cushion, i, x, y + 0.44, z + 0.02, w * 0.84, 0.13, 0.5, -0.06)
        put(back, i, x, y + 0.87, z + 0.3, w * 0.86, 0.82, 0.12, 0.16)
        put(shell, i, x, y + 0.86, z + 0.39, w * 0.9, 0.86, 0.06, 0.16)
      }
      put(contact, i, x, s.y + 0.012, z + 0.08, w * 1.45, 1, 1.05)
      const aw = rec ? 0.16 : 0.07
      const sw = rec ? 0.14 : 0.06
      const arm = (ax: number) => {
        put(arms, ai, ax, y + (rec ? 0.68 : 0.64), z + 0.06, aw, 0.07, rec ? 0.7 : 0.56)
        put(stands, ai, ax, y + 0.32, z + 0.1, sw, 0.64, rec ? 0.6 : 0.5)
        put(cups, ai, ax, y + 0.64, z - 0.26, rec ? 1.4 : 1, 1, 1)
        ai++
      }
      arm(x - w / 2)
      const nx = seats[i + 1]
      if (!nx || nx.row !== s.row || nx.block !== s.block) arm(x + w / 2)
    })
    arms.count = stands.count = cups.count = ai
    foot.count = fi
    heads.count = buttons.count = mi
    jets.count = mi * 2
    bases.count = bi
    const meshes = [cushion, back, shell, contact, arms, stands, cups, foot, bases, heads, jets, buttons]
    if (shadows) for (const m of [cushion, back, shell, arms]) m.castShadow = true
    const group = new THREE.Group()
    for (const m of meshes) {
      m.frustumCulled = false
      if (m.count > 0) group.add(m)
    }
    // Instance colours start white, so they exist before the first paint.
    const white = new THREE.Color(1, 1, 1)
    for (let i = 0; i < NS; i++) {
      cushion.setColorAt(i, white)
      back.setColorAt(i, white)
    }
    for (let k = 0; k < fi; k++) foot.setColorAt(k, white)
    return {
      group,
      cushion,
      back,
      foot,
      recliners,
      meshes,
      geos: [unit, cushionGeo, backGeo, shellGeo, armGeo, blotGeo, cupGeo, nozGeo, btnGeo],
      mats: [seatMat, shellMat, blotMat, armMat, steelMat, nozMat, btnMat],
      textures: [tuft, blot],
      moves: moving > 0,
    }
  }, [hall, shadows])

  useEffect(() => {
    director.pickables = [built.back, built.cushion]
    return () => {
      director.pickables = []
      for (const m of built.meshes) m.dispose()
      built.geos.forEach((g) => g.dispose())
      built.mats.forEach((m) => m.dispose())
      built.textures.forEach((t) => t.dispose())
    }
  }, [built, director])

  const painted = useRef({ version: -1, sel: -2, held: -2, focus: '' as string | null })
  const c = useMemo(() => new THREE.Color(), [])
  const realCols = useMemo(() => Object.fromEntries(hall.cfg.tiers.map((t) => [t.key, new THREE.Color(t.real)])), [hall])
  const mapCols = useMemo(() => Object.fromEntries(hall.cfg.tiers.map((t) => [t.key, new THREE.Color(t.colour)])), [hall])

  useFrame(() => {
    if (built.moves) built.group.position.y = director.motion.heave
    const st = store.get()
    const p = painted.current
    if (p.version === director.paintVersion && p.sel === st.selected && p.held === st.held && p.focus === st.focusTier) return
    p.version = director.paintVersion
    p.sel = st.selected
    p.held = st.held
    p.focus = st.focusTier
    const colour = (i: number) => {
      const s = hall.seats[i]
      if (director.real) {
        c.copy(realCols[s.tier])
        if (s.booked) c.multiplyScalar(0.85)
        return c
      }
      c.copy(s.booked ? BOOKED : mapCols[s.tier])
      if (i === st.held) c.copy(HELD)
      if (i === st.selected) c.copy(MINE)
      if (i === director.hovered && !s.booked) c.copy(HOVER)
      if (st.focusTier && s.tier !== st.focusTier) c.multiplyScalar(0.28)
      return c
    }
    for (let i = 0; i < hall.seats.length; i++) {
      colour(i)
      built.cushion.setColorAt(i, c)
      built.back.setColorAt(i, c.multiplyScalar(0.82))
    }
    built.recliners.forEach((si, k) => built.foot.setColorAt(k, colour(si)))
    for (const m of [built.cushion, built.back, built.foot]) if (m.instanceColor) m.instanceColor.needsUpdate = true
  })

  return <primitive object={built.group} />
}
