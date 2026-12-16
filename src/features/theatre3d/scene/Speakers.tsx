// The surround speakers on the side and back walls and, in IMAX and Dolby Atmos, the overhead
// speakers in the ceiling. In Atmos the speakers near the moving sound glow while you watch it.
// When you ask to see the speakers from your seat: outlines of the screen speakers behind the
// screen, with a line and a distance label from your head to each, to the nearest wall surround
// on either side and to the nearest overhead speaker.

import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import type { Speaker, Vec3 } from '../lib/buildLayout'
import { eyeOf } from '../lib/seatMetrics'
import { disposeTree } from '../lib/textures'
import { useTheatre } from '../store/theatreStore'

const YELLOW = '#ffc83d'

function label(text: string) {
  const c = document.createElement('canvas')
  c.width = 300
  c.height = 72
  const g = c.getContext('2d')
  if (g) {
    g.fillStyle = 'rgba(21,26,61,.92)'
    g.beginPath()
    g.roundRect(0, 0, 300, 72, 16)
    g.fill()
    g.fillStyle = YELLOW
    g.font = '600 30px Sora, Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 150, 38)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false }))
  sp.scale.set(1.5, 0.36, 1)
  sp.renderOrder = 12
  return sp
}

const NAMES: Record<string, string> = { L: 'Left', C: 'Centre', R: 'Right', S: 'Sub' }

export default function Speakers() {
  const { director } = useRuntime()
  const { hall, cfg } = director
  const show = useTheatre((s) => s.speakerView && s.mode === 'seated')
  const selected = useTheatre((s) => s.selected)

  const room = useMemo(() => {
    const group = new THREE.Group()
    const shared = new THREE.MeshStandardMaterial({ color: '#0c0c10', roughness: 0.45, emissive: YELLOW, emissiveIntensity: 0 })
    const grille = new THREE.MeshStandardMaterial({ color: '#2c2c34', roughness: 0.8 })
    const steel = new THREE.MeshStandardMaterial({ color: '#8a8f99', roughness: 0.35, metalness: 0.8 })
    const glowing: { mat: THREE.MeshStandardMaterial; at: Vec3 }[] = []
    const body = (at: Vec3) => {
      if (!cfg.atmos) return shared
      const mat = shared.clone()
      glowing.push({ mat, at })
      return mat
    }
    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
      m.position.set(x, y, z)
      parent.add(m)
    }
    const centreY = hall.topY * 0.5 + 1.5
    for (const s of [...hall.speakers.walls, ...hall.speakers.rear]) {
      const g = new THREE.Group()
      g.position.set(...s.at)
      box(0.36, 0.55, 0.34, body(s.at), 0, 0, 0, g)
      box(0.3, 0.48, 0.02, grille, 0, 0, -0.18, g)
      g.lookAt(0, centreY, s.at[2] > cfg.backZ - 1 ? 0 : s.at[2])
      g.rotateY(Math.PI)
      group.add(g)
    }
    for (const s of hall.speakers.overhead) {
      const g = new THREE.Group()
      g.position.set(...s.at)
      box(0.42, 0.34, 0.42, body(s.at), 0, 0, 0, g)
      box(0.36, 0.02, 0.36, grille, 0, -0.18, 0, g)
      box(0.04, 0.5, 0.04, steel, 0, 0.4, 0, g)
      group.add(g)
    }
    return { group, glowing }
  }, [hall, cfg])
  useEffect(() => () => disposeTree(room.group), [room])

  // The glow follows the moving sound; it fades within 5 m.
  useFrame(() => {
    if (!room.glowing.length) return
    const o = director.soundObject
    for (const g of room.glowing) g.mat.emissiveIntensity = o ? Math.max(0, 1 - Math.hypot(o[0] - g.at[0], o[1] - g.at[1], o[2] - g.at[2]) / 5) * 2.5 : 0
  })

  const ghost = useMemo(() => {
    const group = new THREE.Group()
    const mat = new THREE.MeshBasicMaterial({ color: YELLOW, wireframe: true, depthTest: false, transparent: true, opacity: 0.9, fog: false })
    for (const s of hall.speakers.main) {
      const sub = s.key === 'S'
      const m = new THREE.Mesh(new THREE.BoxGeometry(sub ? 1.6 : 1.2, sub ? 1.0 : 2, 0.8), mat)
      m.position.set(...s.at)
      m.renderOrder = 10
      group.add(m)
    }
    return group
  }, [hall])
  useEffect(() => () => disposeTree(ghost), [ghost])

  const lines = useMemo(() => {
    const group = new THREE.Group()
    const s = hall.seats[selected]
    if (!show || !s) return group
    const [x, y, z] = eyeOf(s)
    const e = new THREE.Vector3(x, y, z)
    const o = e.clone().add(new THREE.Vector3(0, -0.3, -0.35))
    const dist = (p: readonly number[]) => Math.hypot(e.x - p[0], e.y - p[1], e.z - p[2])
    const nearest = (list: Speaker[]) => list.slice().sort((a, b) => dist(a.at) - dist(b.at))[0]
    const list: { n: string; p: Vec3 }[] = hall.speakers.main.filter((p) => p.key !== 'T').map((p) => ({ n: NAMES[p.key ?? ''] ?? p.name, p: p.at }))
    for (const side of [-1, 1] as const) {
      const near = nearest(hall.speakers.walls.filter((q) => q.side === side))
      if (near) list.push({ n: side < 0 ? 'L wall' : 'R wall', p: near.at })
    }
    const top = nearest(hall.speakers.overhead)
    if (top) list.push({ n: 'Overhead', p: top.at })
    const lineMat = new THREE.LineBasicMaterial({ color: YELLOW, depthTest: false, transparent: true, opacity: 0.85, fog: false })
    for (const q of list) {
      const P = new THREE.Vector3(...q.p)
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([o, P]), lineMat)
      l.renderOrder = 11
      group.add(l)
      const sp = label(`${q.n} ${dist(q.p).toFixed(1)} m`)
      sp.position.copy(o.clone().lerp(P, 0.55))
      group.add(sp)
    }
    return group
  }, [show, selected, hall])
  useEffect(() => () => disposeTree(lines), [lines])

  return (
    <>
      <primitive object={room.group} />
      <primitive object={ghost} visible={show} />
      <primitive object={lines} />
    </>
  )
}
