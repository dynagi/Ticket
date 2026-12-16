// The hall around the seats, for any format: carpeted stepped floor with LED step lights and
// handrails, walls with fabric acoustic panels, sconces and their warm wash, the ceiling with
// beams and downlights, the stage, curtains and screen masking where the format has them (the
// IMAX room is black instead), exit signs, the side entry with its doors and lit corridor, and
// the row letters. Built once per hall and lit every frame from the director's house lights.

import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { type Hall, onSideScreen } from '../lib/buildLayout'
import { canvasTexture, disposeTree } from '../lib/textures'
import { slatTexture, woodTexture } from '../textures/proceduralTextures'

/*
 * Light levels for three.js's physically based lights, retuned from the reference's old units so
 * each hall looks the same: lit with the house lights up, dark and lit by the screen when down.
 */
const HEMI = 1.6
const HEMI_DARK = 0.09
const HOUSE = 16
const AMBIENT = 0.16
const CORRIDOR = 2.4
const EXIT_GLOW = 0.45
/** The ceiling spotlight that casts the seats' and people's shadows (high quality only). */
const SPOT = 18

const col = (hex: string) => new THREE.Color(hex)

export interface BuiltRoom {
  group: THREE.Group
  hemi: THREE.HemisphereLight
  house: THREE.PointLight[]
  corridor: THREE.PointLight
  discs: THREE.MeshBasicMaterial
  sconces: { lamp: THREE.MeshBasicMaterial; wash: THREE.MeshBasicMaterial }[]
  plaques: THREE.MeshBasicMaterial[]
  doors: { pivot: THREE.Group; dir: number }[]
  spot: THREE.SpotLight | null
}

/** Makes boxes for a group: one shared unit cube, scaled and placed for each box. */
export function boxMaker(root: THREE.Object3D) {
  const unit = new THREE.BoxGeometry(1, 1, 1)
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, par: THREE.Object3D = root) => {
    const o = new THREE.Mesh(unit, m)
    o.scale.set(w, h, d)
    o.position.set(x, y, z)
    par.add(o)
    return o
  }
  return box
}

function build(hall: Hall, anisotropy: number, shadows: boolean): BuiltRoom {
  const S = new THREE.Group()
  const cfg = hall.cfg
  const { roomX: RX, roomHeight: RH, backZ: ZB, screen: SCR } = cfg
  const ZF = hall.frontZ
  const rows = hall.rows
  const top = hall.topY
  const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, rep?: [number, number]) => canvasTexture(w, h, draw, rep, anisotropy)

  const carpetImg = tex(256, 256, (g, w, h) => {
    g.fillStyle = cfg.carpet[0]
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.3)'
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2)
    }
    g.strokeStyle = cfg.carpet[1]
    g.lineWidth = 3
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        g.beginPath()
        g.arc(i * 64 + 32, j * 64 + 32, 13, 0, 7)
        g.stroke()
        g.fillStyle = 'rgba(255,201,60,.16)'
        g.fillRect(i * 64 + 30, j * 64 + 30, 4, 4)
      }
  })
  const carpet = (rx: number, ry: number) => {
    const t = carpetImg.clone()
    t.needsUpdate = true
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(rx, ry)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1, bumpMap: t, bumpScale: 0.012 })
  }
  const fabric = tex(
    128,
    256,
    (g, w, h) => {
      g.fillStyle = '#808080'
      g.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 4) {
        g.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.15})`
        g.fillRect(x, 0, 2, h)
      }
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = 'rgba(255,255,255,.08)'
        g.fillRect(Math.random() * w, Math.random() * h, 1, 2)
      }
    },
    [1, 1],
  )
  const washTex = tex(64, 128, (g, w, h) => {
    const gr = g.createRadialGradient(32, 128, 2, 32, 128, 120)
    gr.addColorStop(0, 'rgba(255,214,160,1)')
    gr.addColorStop(0.35, 'rgba(255,180,110,.45)')
    gr.addColorStop(1, 'rgba(255,160,90,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  })

  const slat = slatTexture(anisotropy)
  const M = {
    wall: new THREE.MeshStandardMaterial({ color: col(cfg.wall), roughness: 0.95 }),
    panel: new THREE.MeshStandardMaterial({ map: fabric, bumpMap: fabric, bumpScale: 0.015, color: col(cfg.panels[0]), roughness: 0.95 }),
    panel2: new THREE.MeshStandardMaterial({ map: slat, bumpMap: slat, bumpScale: 0.03, color: col(cfg.panels[1]), roughness: 0.8 }),
    cloud: new THREE.MeshStandardMaterial({ color: col('#2a2633'), roughness: 0.95 }),
    ceil: new THREE.MeshStandardMaterial({ color: col('#121019'), roughness: 1 }),
    black: new THREE.MeshStandardMaterial({ color: col('#040406'), roughness: 0.95 }),
    curtain: new THREE.MeshStandardMaterial({ color: col('#8a1226'), roughness: 0.82, side: THREE.DoubleSide }),
    arm: new THREE.MeshStandardMaterial({ color: col('#1a1722'), roughness: 0.5, metalness: 0.15 }),
    steel: new THREE.MeshStandardMaterial({ color: col('#3a3c44'), roughness: 0.35, metalness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(anisotropy), roughness: 0.5 }),
    led: new THREE.MeshBasicMaterial({ color: col('#ffcf8a') }),
    ledB: new THREE.MeshBasicMaterial({ color: col('#8fb3ff') }),
  }
  const box = boxMaker(S)

  // Floor: flat front, then a carpeted step per row with LED nosing, and handrails on steep steps.
  const fz0 = rows[0].z - rows[0].pitch / 2
  box(2 * RX, 1, fz0 - ZF, carpet(RX / 2, (fz0 - ZF) / 2), 0, -0.5, (ZF + fz0) / 2)
  rows.forEach((r, i) => {
    const z0 = r.z - r.pitch / 2
    const z1 = i === rows.length - 1 ? ZB : r.z + r.pitch / 2
    const h = r.y + 1
    box(2 * RX, h, z1 - z0, carpet(RX / 2, Math.max(1, (z1 - z0) / 2)), 0, r.y - h / 2, (z0 + z1) / 2)
    if (i > 0 && r.y > rows[i - 1].y + 0.01) {
      for (const x of [...r.aisles, r.x0 - 1.3, r.x1 + 1.3]) box(1.0, 0.035, 0.03, M.led, x, r.y - 0.06, z0 - 0.012)
      box(2 * RX, 0.04, 0.05, M.arm, 0, r.y - 0.02, z0 + 0.01)
      // A tall rise gets a half-step in each aisle, with its own LED nosing.
      const rise = r.y - rows[i - 1].y
      if (rise > 0.3) {
        const pz = rows[i - 1].pitch / 2
        const hh = rise / 2 + 0.5
        for (const x of [...r.aisles, r.x0 - 1.3, r.x1 + 1.3]) {
          box(0.95, hh, pz, carpet(1, 1), x, rows[i - 1].y + rise / 2 - hh / 2, z0 - pz / 2)
          box(0.9, 0.03, 0.03, M.led, x, rows[i - 1].y + rise / 2 - 0.05, z0 - pz - 0.012)
        }
      }
      if (r.y - rows[i - 1].y > 0.4) for (const x of [r.x0 - 0.25, r.x1 + 0.25]) box(0.05, 0.9, 0.05, M.steel, x, r.y + 0.45, z0 + 0.08)
    }
    for (const x of [r.x0 - 1.3, r.x1 + 1.3]) box(0.12, 0.02, 0.12, M.ledB, x, r.y + 0.012, r.z)
  })
  if (top > 2)
    for (const sx of [-1, 1]) {
      const pts = rows.map((r) => new THREE.Vector3(sx * (RX - 0.25), r.y + 0.95, r.z))
      S.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.025, 6, false), M.steel))
    }

  // Walls, with the entry gap high on the left at the back.
  const wallH = RH + 2
  const { z0: dz0, z1: dz1, height: doorH } = hall.door
  box(0.3, wallH, dz0 - ZF + 1, M.wall, -RX - 0.15, wallH / 2 - 1, (ZF - 1 + dz0) / 2)
  box(0.3, wallH, ZB + 0.3 - dz1, M.wall, -RX - 0.15, wallH / 2 - 1, (dz1 + ZB + 0.3) / 2)
  box(0.3, RH - (top + doorH) + 0.3, dz1 - dz0, M.wall, -RX - 0.15, (top + doorH + RH + 0.3) / 2, (dz0 + dz1) / 2)
  box(0.3, top + 1, dz1 - dz0, M.wall, -RX - 0.15, (top - 1) / 2, (dz0 + dz1) / 2)
  box(0.3, wallH, ZB - ZF + 1.3, M.wall, RX + 0.15, wallH / 2 - 1, (ZF - 1 + ZB) / 2)
  box(2 * RX + 0.6, wallH, 0.3, M.black, 0, wallH / 2 - 1, ZF - 1.15)
  box(2 * RX + 0.6, wallH, 0.3, M.wall, 0, wallH / 2 - 1, ZB + 0.15)
  box(2 * RX + 0.6, 0.3, ZB - ZF + 1.6, M.ceil, 0, RH + 0.15, (ZF - 1 + ZB) / 2)
  for (let x = -RX + 2; x <= RX - 2; x += 2.5) box(0.35, 0.5, ZB - ZF + 1, M.black, x, RH - 0.25, (ZF - 1 + ZB) / 2)

  // Acoustic panels, and a sconce with its warm wash on every other one.
  const sconces: BuiltRoom['sconces'] = []
  const washGeo = new THREE.PlaneGeometry(1.1, 2.6)
  for (const sx of [-1, 1]) {
    let k = 0
    for (let z = ZF + 2; z <= ZB - 1.2; z += 1.75) {
      // No panels by the door, or where the wall is a screen.
      if ((sx < 0 && z > dz0 - 1 && z < dz1 + 0.5) || onSideScreen(hall.sides, z)) {
        k++
        continue
      }
      box(0.14, RH * 0.42, 1.62, k % 2 ? M.panel : M.panel2, sx * (RX - 0.07), RH * 0.69, z)
      if (cfg.sconce && k % 2 === 0 && z > ZF + 3) {
        const lamp = new THREE.MeshBasicMaterial({ color: col('#ffcf9a') })
        box(0.16, 0.12, 0.4, lamp, sx * (RX - 0.18), RH * 0.45, z + 0.87)
        const washMat = new THREE.MeshBasicMaterial({ map: washTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8, fog: false })
        const wash = new THREE.Mesh(washGeo, washMat)
        wash.position.set(sx * (RX - 0.03), RH * 0.45 + 1.25, z + 0.87)
        wash.rotation.y = (-sx * Math.PI) / 2
        S.add(wash)
        sconces.push({ lamp, wash: washMat })
      }
      k++
    }
  }

  // Acoustic clouds hanging under the ceiling.
  for (let z = ZF + 5; z < ZB - 2; z += 4) for (const sx of [-1, 1]) box(RX * 0.62, 0.1, 2.0, M.cloud, sx * RX * 0.42, RH - 1.05, z)

  const discs = new THREE.MeshBasicMaterial({ color: col('#ffe2b8') })
  const discGeo = new THREE.CircleGeometry(0.16, 20)
  for (let x = -RX + 4; x <= RX - 4; x += 4)
    for (let z = ZF + 3; z <= ZB - 1; z += 4) {
      const d = new THREE.Mesh(discGeo, discs)
      d.rotation.x = Math.PI / 2
      d.position.set(x, RH - 0.52, z)
      S.add(d)
    }

  const hemi = new THREE.HemisphereLight(col('#ffe6c4'), col('#1a1230'), HEMI / 2)
  S.add(hemi)
  S.add(new THREE.AmbientLight(col('#3b3366'), AMBIENT))
  const house: THREE.PointLight[] = []
  for (const x of [-RX / 2, RX / 2])
    for (const f of [0.2, 0.5, 0.8]) {
      const l = new THREE.PointLight(col('#ffd9a8'), HOUSE, RH * 2.3, 1.6)
      l.position.set(x, RH - 1.3, ZF + (ZB - ZF) * f)
      S.add(l)
      house.push(l)
    }

  // Masking round the screen (with the 3D screen's silver frame), or IMAX's black wall.
  if (cfg.mask) {
    box(SCR.width + 2.6, 1.3, 0.12, M.black, 0, SCR.centreY + SCR.height / 2 + 0.65, SCR.z + 0.02)
    box(SCR.width + 2.6, Math.max(0.4, SCR.centreY - SCR.height / 2 - 0.1), 0.12, M.black, 0, (SCR.centreY - SCR.height / 2) / 2, SCR.z + 0.02)
    for (const s of [-1, 1]) box(1.3, SCR.height + 2.3, 0.12, M.black, s * (SCR.width / 2 + 0.65), SCR.centreY, SCR.z + 0.02)
    if (cfg.glasses) {
      for (const s of [-1, 1]) box(0.06, SCR.height + 0.1, 0.04, M.steel, s * (SCR.width / 2 + 0.03), SCR.centreY, SCR.z + 0.06)
      box(SCR.width + 0.1, 0.06, 0.04, M.steel, 0, SCR.centreY + SCR.height / 2 + 0.03, SCR.z + 0.06)
    }
  } else box(2 * RX, RH, 0.2, M.black, 0, RH / 2, SCR.z - 0.6)
  if (cfg.stage) {
    box(2 * RX, 0.6, 2.4, M.wood, 0, 0.3, SCR.z - 0.1)
    box(2 * RX, 0.06, 0.06, M.led, 0, 0.04, SCR.z + 1.12)
  }
  const drape = (w: number, h: number, x: number, y: number, z: number, waves: number, amp: number) => {
    const g = new THREE.PlaneGeometry(w, h, Math.round(w * 24), 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i)
      p.setZ(i, Math.sin(px * waves) * amp + Math.sin(px * waves * 2.3) * amp * 0.3)
    }
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, M.curtain)
    m.position.set(x, y, z)
    S.add(m)
  }
  if (cfg.curtain) {
    const cw = RX - SCR.width / 2 - 0.6
    drape(cw, RH - 0.9, -(SCR.width / 2 + 0.6 + cw / 2), (RH - 0.9) / 2, SCR.z + 0.3, 9, 0.12)
    drape(cw, RH - 0.9, SCR.width / 2 + 0.6 + cw / 2, (RH - 0.9) / 2, SCR.z + 0.3, 9, 0.12)
    drape(2 * RX, 1.4, 0, RH - 0.9, SCR.z + 0.45, 7, 0.09)
  }

  // Exit signs, each with a little green spill.
  const exitTex = tex(256, 96, (g, w, h) => {
    g.fillStyle = '#0a3d1c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#3dff8a'
    g.font = '700 60px Sora, Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('EXIT', w / 2 + 18, h / 2 + 2)
    g.beginPath()
    g.moveTo(26, 48)
    g.lineTo(52, 28)
    g.lineTo(52, 68)
    g.fill()
  })
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex, fog: false, color: new THREE.Color(0.75, 0.75, 0.75) })
  const exitGeo = new THREE.PlaneGeometry(0.8, 0.3)
  const exitSign = (x: number, y: number, z: number, ry: number) => {
    const m = new THREE.Mesh(exitGeo, exitMat)
    m.position.set(x, y, z)
    m.rotation.y = ry
    S.add(m)
    const l = new THREE.PointLight(col('#3dff8a'), EXIT_GLOW, 3, 2)
    l.position.set(x + Math.sign(-x) * 0.4, y, z)
    S.add(l)
  }
  // By the screen, or just behind the side screens where the walls are screens.
  const exitZ = hall.sides ? hall.sides.z1 + 0.7 : SCR.z + 1.6
  exitSign(-RX + 0.02, 3.4, exitZ, Math.PI / 2)
  exitSign(RX - 0.02, 3.4, exitZ, -Math.PI / 2)
  exitSign(-RX + 0.02, top + 2.85, (dz0 + dz1) / 2, Math.PI / 2)

  // The lit corridor outside the entry, and the two doors.
  const dzm = (dz0 + dz1) / 2
  const corrM = new THREE.MeshStandardMaterial({ color: col('#c9a77c'), roughness: 0.9, side: THREE.BackSide })
  const corr = new THREE.Mesh(new THREE.BoxGeometry(5, 3.4, 7), [new THREE.MeshBasicMaterial({ visible: false }), corrM, corrM, corrM, corrM, corrM])
  corr.position.set(-RX - 2.8, top + 1.7, dzm)
  S.add(corr)
  box(5, 0.05, 7, carpet(2, 3), -RX - 2.8, top + 0.02, dzm)
  const corridor = new THREE.PointLight(col('#ffdcae'), CORRIDOR, 7, 1.5)
  corridor.position.set(-RX - 3, top + 3, dzm)
  S.add(corridor)
  const doors: BuiltRoom['doors'] = []
  for (const [hz, dir] of [
    [dz0, 1],
    [dz1, -1],
  ] as const) {
    const pivot = new THREE.Group()
    pivot.position.set(-RX - 0.15, top, hz)
    box(0.08, doorH - 0.02, 0.79, M.wood, 0, (doorH - 0.02) / 2, dir * 0.4, pivot)
    box(0.1, 0.04, 0.4, M.arm, 0.08, 1.05, dir * 0.45, pivot)
    S.add(pivot)
    doors.push({ pivot, dir })
  }

  // Row letters at both ends of each row, glowing more as the lights go down.
  const plaques: THREE.MeshBasicMaterial[] = []
  const plaqueGeo = new THREE.PlaneGeometry(0.2, 0.2)
  for (const r of rows) {
    const map = tex(64, 64, (g) => {
      g.fillStyle = '#0b0a14'
      g.fillRect(0, 0, 64, 64)
      g.fillStyle = '#b9d0ff'
      g.font = '700 44px Sora, Arial, sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(r.letter, 32, 35)
    })
    const m = new THREE.MeshBasicMaterial({ map })
    plaques.push(m)
    const lift = hall.tiers[r.tier].motion ? 0.22 : 0
    for (const [x, ry] of [
      [r.x0 - 0.06, -Math.PI / 2],
      [r.x1 + 0.06, Math.PI / 2],
    ]) {
      const p = new THREE.Mesh(plaqueGeo, m)
      p.position.set(x, r.y + 0.72 + lift, r.z + 0.1)
      p.rotation.y = ry
      S.add(p)
    }
  }
  carpetImg.dispose()
  // One soft-shadowed spotlight from the ceiling; floors and walls catch the shadows of the seats
  // and people.
  let spot: THREE.SpotLight | null = null
  if (shadows) {
    spot = new THREE.SpotLight(col('#ffe0b8'), 0, RH * 4, 1.05, 0.7, 1.1)
    spot.position.set(0, RH - 0.4, (ZF + ZB) / 2 + 2)
    spot.target.position.set(0, 0, (ZF + ZB) / 2 - 1)
    spot.castShadow = true
    spot.shadow.mapSize.set(1024, 1024)
    spot.shadow.bias = -0.0006
    spot.shadow.radius = 4
    spot.shadow.camera.near = 1
    spot.shadow.camera.far = RH * 4
    S.add(spot, spot.target)
  }
  if (shadows)
    S.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && !(m.material instanceof THREE.MeshBasicMaterial)) m.receiveShadow = true
    })
  return { group: S, hemi, house, corridor, discs, sconces, plaques, doors, spot }
}

export default function Room() {
  const { director, quality } = useRuntime()
  const gl = useThree((s) => s.gl)
  const built = useMemo(() => build(director.hall, quality === 'high' ? Math.min(8, gl.capabilities.getMaxAnisotropy()) : 2, quality === 'high'), [director, quality, gl])
  useEffect(() => () => disposeTree(built.group), [built])
  const lamp = useMemo(() => ({ sconce: new THREE.Color('#ffcf9a'), down: new THREE.Color('#ffe2b8') }), [])
  const tall = director.cfg.roomHeight > 12 ? 1.4 : 1

  useFrame(() => {
    const k = director.H
    built.hemi.intensity = HEMI_DARK + HEMI * k
    // With the shadow light on, the house lights give up a little of their share.
    for (const l of built.house) l.intensity = HOUSE * (built.spot ? 0.8 : 1) * k * tall
    if (built.spot) built.spot.intensity = SPOT * k * (tall > 1 ? 1.5 : 1)
    built.discs.color.copy(lamp.down).multiplyScalar(0.05 + 0.95 * k)
    for (const s of built.sconces) {
      s.lamp.color.copy(lamp.sconce).multiplyScalar(0.12 + 0.88 * k)
      s.wash.opacity = 0.06 + 0.8 * k
    }
    built.corridor.intensity = CORRIDOR * (0.25 + k)
    for (const p of built.plaques) p.color.setScalar(0.35 + 0.65 * (1 - k))
    for (const d of built.doors) d.pivot.rotation.y = d.dir * 1.35 * director.doorOpen
  })
  return <primitive object={built.group} />
}
