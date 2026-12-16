// The surround speakers on the side and back walls, and, when you ask to see the speakers from
// your seat, outlines of the screen speakers behind the screen with a line and a distance label
// from your head to each of them and to the nearest wall surround on either side.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { eyeOf } from '../lib/seatMetrics'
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

const dispose = (g: THREE.Object3D) =>
  g.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    const mat = m.material as THREE.Material & { map?: THREE.Texture | null }
    mat?.map?.dispose()
    mat?.dispose()
  })

export default function Speakers() {
  const { director } = useRuntime()
  const { layout, hall } = director
  const show = useTheatre((s) => s.speakerView && s.mode === 'seated')
  const selected = useTheatre((s) => s.selected)

  const walls = useMemo(() => {
    const group = new THREE.Group()
    const body = new THREE.MeshStandardMaterial({ color: '#0c0c10', roughness: 0.45 })
    const grille = new THREE.MeshStandardMaterial({ color: '#2c2c34', roughness: 0.8 })
    const boxGeo = new THREE.BoxGeometry(0.36, 0.55, 0.34)
    const grilleGeo = new THREE.BoxGeometry(0.3, 0.48, 0.02)
    for (const s of layout.surrounds) {
      const g = new THREE.Group()
      g.position.set(...s.at)
      g.add(new THREE.Mesh(boxGeo, body))
      const gr = new THREE.Mesh(grilleGeo, grille)
      gr.position.z = -0.18
      g.add(gr)
      g.lookAt(0, 2.5, s.rear ? 0 : s.at[2])
      g.rotateY(Math.PI)
      group.add(g)
    }
    return { group, free: () => [body, grille, boxGeo, grilleGeo].forEach((x) => x.dispose()) }
  }, [layout])
  useEffect(() => () => walls.free(), [walls])

  const ghost = useMemo(() => {
    const group = new THREE.Group()
    const mat = new THREE.MeshBasicMaterial({ color: YELLOW, wireframe: true, depthTest: false, transparent: true, opacity: 0.9, fog: false })
    for (const s of layout.speakers) {
      const sub = s.key === 'S'
      const m = new THREE.Mesh(new THREE.BoxGeometry(sub ? 1.6 : 1.2, sub ? 1.0 : 2, 0.8), mat)
      m.position.set(...s.at)
      m.renderOrder = 10
      group.add(m)
    }
    return group
  }, [layout])
  useEffect(() => () => dispose(ghost), [ghost])

  const lines = useMemo(() => {
    const group = new THREE.Group()
    const s = hall.seats[selected]
    if (!show || !s) return group
    const [x, y, z] = eyeOf(layout, s)
    const e = new THREE.Vector3(x, y, z)
    const o = e.clone().add(new THREE.Vector3(0, -0.3, -0.35))
    const dist = (p: readonly number[]) => Math.hypot(e.x - p[0], e.y - p[1], e.z - p[2])
    const names: Record<string, string> = { L: 'Left', C: 'Centre', R: 'Right', S: 'Sub' }
    const list = [
      ...layout.speakers.map((p) => ({ n: names[p.key ?? ''] ?? p.name, p: p.at })),
      ...([-1, 1] as const).flatMap((side) => {
        const near = layout.surrounds.filter((q) => q.side === side && !q.rear).sort((a, b) => dist(a.at) - dist(b.at))[0]
        return near ? [{ n: side < 0 ? 'L wall' : 'R wall', p: near.at }] : []
      }),
    ]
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
  }, [show, selected, hall, layout])
  useEffect(() => () => dispose(lines), [lines])

  return (
    <>
      <primitive object={walls.group} />
      <primitive object={ghost} visible={show} />
      <primitive object={lines} />
    </>
  )
}
