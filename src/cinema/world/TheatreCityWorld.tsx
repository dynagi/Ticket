// The walkable theatre district: a city built from the real positions of its cinemas, seen from
// the pavement. Walk with W/A/S/D or the arrow keys, drag to look round, click a cinema to choose
// it, or walk up to its doors and press Enter.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { seeded } from '../../data/cinema/random'
import type { City, Theatre } from '../../data/cinema/types'
import { doorstep, planCity, ROAD_HALF, SIZE, STREET, walk, type CityPlan, type Point } from '../../city/theatreCity'
import { flat, makeText, Ready, Sky, useCleanScene, useOwn } from './parts'
import { makeSolid } from './solid'
import { acts, stage, useStage } from './stage'
import { styleOf } from './TheatreModel'
import { walker } from './walker'

const EYE = 1.68
const PACE = 7.4
const RUN = 13
const TURN = 0.0032

// ------------------------------------------------------------------ Materials

const useKit = () =>
  useOwn(() => ({
    house: makeSolid('#cfc0f7', '#ffffff', { tall: 16, windows: 0.42 }),
    tower: makeSolid('#b3a2ef', '#f4f0ff', { tall: 26, windows: 0.55 }),
    tree: makeSolid('#6fc79a', '#bdf0d2', { tall: 5 }),
    trunk: flat('#8a6a52'),
    wall: makeSolid('#efe6ff', '#ffffff', { tall: 15 }),
    purple: makeSolid('#4b22d6', '#8d63ff', { tall: 16 }),
    glass: makeSolid('#8f78ff', '#dcd2ff', { tall: 15, windows: 0.8 }),
    gold: flat('#ffc83d'),
    door: flat('#2a1b5e'),
    glassDoor: flat('#9fd4ff', 0.5),
    neon: flat('#ff6aa2'),
    kerb: flat('#efe9fb'),
    stone: makeSolid('#e8d9c0', '#fff7ea', { tall: 14 }),
    front: makeSolid('#6d4bd8', '#c7b2ff', { tall: 14, windows: 0.9 }),
    bulb: flat('#fff0bb'),
    plant: flat('#5b5473'),
    column: flat('#f3e8d6'),
    step: flat('#ded2ef'),
  }))
type Kit = ReturnType<typeof useKit>

// ------------------------------------------------------------------ Streets

/** The whole district's ground, roads and markings drawn once onto one texture. */
function Ground({ plan }: { plan: CityPlan }) {
  const map = useMemo(
    () =>
      makeText(2048, 2048, (c, w) => {
        const k = w / (SIZE * 2)
        const at = (v: number) => (v + SIZE) * k
        c.fillStyle = '#d9cffa'
        c.fillRect(0, 0, w, w)
        const draw = (width: number, colour: string, dash?: number) => {
          c.strokeStyle = colour
          c.lineWidth = width * k
          c.setLineDash(dash ? [dash * k, dash * k] : [])
          for (const r of plan.roads) {
            c.beginPath()
            if (r.axis === 'h') {
              c.moveTo(at(r.from), at(r.at))
              c.lineTo(at(r.to), at(r.at))
            } else {
              c.moveTo(at(r.at), at(r.from))
              c.lineTo(at(r.at), at(r.to))
            }
            c.stroke()
          }
          c.setLineDash([])
        }
        // Pavement, then the carriageway, then the centre line.
        draw((ROAD_HALF + 3.2) * 2, '#f1ecfd')
        draw(ROAD_HALF * 2, '#5a5478')
        draw(0.3, '#ffe08a', 4)
        // A plaza where the visitor arrives.
        c.fillStyle = '#f6efff'
        c.beginPath()
        c.arc(at(0), at(0), 13 * k, 0, 7)
        c.fill()
        c.strokeStyle = '#c9b6ff'
        c.lineWidth = 0.5 * k
        c.stroke()
      }),
    [plan],
  )
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow={false}>
      <planeGeometry args={[SIZE * 2, SIZE * 2]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  )
}

/** Ordinary buildings and street trees, all in two draw calls. */
function Blocks({ plan, id, own }: { plan: CityPlan; id: string; own: Kit }) {
  const low = useRef<THREE.InstancedMesh>(null)
  const high = useRef<THREE.InstancedMesh>(null)
  const leaves = useRef<THREE.InstancedMesh>(null)
  const trunks = useRef<THREE.InstancedMesh>(null)
  const sets = useMemo(() => {
    const rand = seeded(`look:${id}`)
    const q = (y: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), y)
    const lows: THREE.Matrix4[] = []
    const highs: THREE.Matrix4[] = []
    for (const p of plan.fill) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.h / 2, p.z), q(p.rotY), new THREE.Vector3(p.w, p.h, p.d))
      ;(p.h > 15 ? highs : lows).push(m)
    }
    const crowns = plan.trees.map((t) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, 2.6 + t.r, t.z), q(rand() * 6), new THREE.Vector3(t.r, t.r * 1.25, t.r)))
    const stems = plan.trees.map((t) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, 1.4, t.z), q(0), new THREE.Vector3(0.3, 2.8, 0.3)))
    return { lows, highs, crowns, stems }
  }, [plan, id])
  useLayoutEffect(() => {
    for (const [ref, list] of [[low, sets.lows], [high, sets.highs], [leaves, sets.crowns], [trunks, sets.stems]] as const) {
      const m = ref.current
      if (!m) continue
      list.forEach((x, i) => m.setMatrixAt(i, x))
      m.instanceMatrix.needsUpdate = true
      m.count = list.length
    }
  }, [sets])
  return (
    <>
      <instancedMesh key={`l${sets.lows.length}`} ref={low} args={[undefined, undefined, Math.max(1, sets.lows.length)]} material={own.house} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
      <instancedMesh key={`h${sets.highs.length}`} ref={high} args={[undefined, undefined, Math.max(1, sets.highs.length)]} material={own.tower} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
      <instancedMesh key={`c${sets.crowns.length}`} ref={leaves} args={[undefined, undefined, Math.max(1, sets.crowns.length)]} material={own.tree} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
      </instancedMesh>
      <instancedMesh key={`s${sets.stems.length}`} ref={trunks} args={[undefined, undefined, Math.max(1, sets.stems.length)]} material={own.trunk} frustumCulled={false}>
        <cylinderGeometry args={[1, 1.2, 1, 6]} />
      </instancedMesh>
    </>
  )
}

// ------------------------------------------------------------------ A cinema on its street

/** The row of bulbs along a canopy edge, chasing one after another. */
function Bulbs({ width, y, z, own, still, seed }: { width: number; y: number; z: number; own: Kit; still: boolean; seed: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const count = Math.max(6, Math.round(width / 0.8))
  const places = useMemo(() => {
    const q = new THREE.Quaternion()
    return Array.from({ length: count }, (_, i) =>
      new THREE.Matrix4().compose(new THREE.Vector3(-width / 2 + (i * width) / (count - 1), 0, 0), q, new THREE.Vector3(0.11, 0.11, 0.11)),
    )
  }, [count, width])
  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    places.forEach((x, i) => m.setMatrixAt(i, x))
    m.instanceMatrix.needsUpdate = true
  }, [places])
  const colour = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m || still) return
    const t = clock.elapsedTime * 2.6 + seed
    for (let i = 0; i < count; i++) {
      colour.setScalar(0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t - i * 0.7)))
      m.setColorAt(i, colour)
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} position={[0, y, z]} material={own.bulb} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 5]} />
    </instancedMesh>
  )
}

function Cinema({
  theatre, number, plot, own, art, still,
}: {
  theatre: Theatre
  number: number
  plot: CityPlan['theatres'][number]
  own: Kit
  art: THREE.Texture | null
  still: boolean
}) {
  const kind = styleOf(theatre)
  const { w, d, h } = plot
  const sign = useMemo(
    () =>
      makeText(1024, 160, (c) => {
        c.font = '800 70px Sora, system-ui, sans-serif'
        const text = theatre.name.length > 26 ? `${theatre.name.slice(0, 25)}…` : theatre.name
        c.fillStyle = '#1b1040'
        c.beginPath()
        c.roundRect(8, 10, 1008, 140, 40)
        c.fill()
        c.strokeStyle = '#ffc83d'
        c.lineWidth = 7
        c.stroke()
        c.fillStyle = '#ffe9a8'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(text, 512, 84, 940)
      }),
    [theatre.name],
  )
  const badge = useMemo(
    () =>
      makeText(256, 256, (c) => {
        c.fillStyle = '#6c3bff'
        c.beginPath()
        c.arc(128, 128, 112, 0, 7)
        c.fill()
        c.strokeStyle = '#fff'
        c.lineWidth = 12
        c.stroke()
        c.fillStyle = '#fff'
        c.font = '800 128px Sora, system-ui, sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(String(number), 128, 136)
      }),
    [number],
  )
  useEffect(() => () => [sign, badge].forEach((t) => t.dispose()), [sign, badge])

  const glow = useRef<THREE.Mesh>(null)
  const marquee = useRef<THREE.Mesh>(null)
  const doors = useRef<(THREE.Group | null)[]>([null, null])
  const inside = useRef<THREE.Mesh>(null)
  const warmth = useRef(0)
  const open = useRef(0)
  useFrame(({ clock }, dt) => {
    const s = stage.get()
    const warm = s.theatre === theatre.id || s.lit === theatre.id || s.near === theatre.id
    // The doors stand open while you walk in, and ajar when you are on the doorstep.
    const want = s.entering === theatre.id ? 1 : s.near === theatre.id ? 0.18 : 0
    open.current += (want - open.current) * (still ? 1 : Math.min(1, dt * 3.6))
    const swing = open.current * 1.15
    doors.current[0]?.rotation.set(0, -swing, 0)
    doors.current[1]?.rotation.set(0, swing, 0)
    if (inside.current) {
      const m = inside.current.material as THREE.MeshBasicMaterial
      m.opacity = open.current * 0.85
      inside.current.visible = open.current > 0.02
    }
    warmth.current += ((warm ? 1 : 0) - warmth.current) * (still ? 1 : Math.min(1, dt * 8))
    if (glow.current) {
      glow.current.visible = warmth.current > 0.02
      const m = glow.current.material as THREE.MeshBasicMaterial
      m.opacity = warmth.current * 0.55
      glow.current.rotation.z = still ? 0 : clock.elapsedTime * 0.4
    }
    if (marquee.current) {
      const m = marquee.current.material as THREE.MeshBasicMaterial
      m.opacity = 0.55 + warmth.current * 0.45 + (still ? 0 : Math.sin(clock.elapsedTime * 3 + number) * 0.06)
    }
  })

  const body = own[kind === 'glass' ? 'glass' : kind === 'drum' ? 'purple' : 'wall']
  // The front faces -z inside this group, and the group is turned to face its street.
  return (
    <group
      position={[plot.x, 0, plot.z]}
      rotation-y={plot.rotY}
      onPointerOver={(e) => {
        e.stopPropagation()
        acts.hover(theatre.id)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        acts.hover(null)
        document.body.style.cursor = ''
      }}
      onClick={(e) => {
        if (e.delta > 6) return
        e.stopPropagation()
        acts.pick(theatre.id)
      }}
    >
      {/* The hall itself: the big windowless box that holds the screens. */}
      <mesh position-y={h / 2} material={body}>
        {kind === 'drum' ? <cylinderGeometry args={[w / 2, w / 2, h, 24]} /> : <boxGeometry args={[w, h, d]} />}
      </mesh>
      {/* The glazed front, lower and wider than the hall behind it: the foyer you can see into. */}
      <mesh position={[0, 3.1, -d / 2 - 1.1]} material={own.front}>
        <boxGeometry args={[w * 0.96, 6.2, 2.4]} />
      </mesh>
      {/* A stone band along the top of the front. */}
      <mesh position={[0, 6.45, -d / 2 - 1.1]} material={own.stone}>
        <boxGeometry args={[w * 0.99, 0.5, 2.7]} />
      </mesh>
      {/* Steps up to the doors, as nearly every cinema has. */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 0.09 + i * 0.18, -d / 2 - 2.5 - i * 0.42]} material={own.step}>
          <boxGeometry args={[w * 0.78 - i * 0.7, 0.18, 0.95]} />
        </mesh>
      ))}
      {/* A tower of a sign up the corner, as Indian single screens have. */}
      {kind !== 'glass' && (
        <mesh position={[w / 2 - 1.4, h * 0.62, -d / 2 - 0.4]} material={own.purple}>
          <boxGeometry args={[2.6, h * 1.05, 1.2]} />
        </mesh>
      )}
      {/* The blade sign standing proud of the front, lit down its edge. */}
      <mesh position={[-(w / 2 - 1.2), h * 0.52, -d / 2 - 2.3]} material={own.purple}>
        <boxGeometry args={[0.5, h * 0.78, 2.2]} />
      </mesh>
      {/* Plant and ducts on the roof. */}
      {[-1, 0.4].map((k, i) => (
        <mesh key={i} position={[k * w * 0.26, h + 0.7, (i - 0.5) * d * 0.3]} material={own.plant}>
          <boxGeometry args={[3.2 - i, 1.4, 2.4]} />
        </mesh>
      ))}
      {/* Canopy over the doors, on two columns. */}
      <mesh position={[0, 4.4, -d / 2 - 1.9]} material={own.purple}>
        <boxGeometry args={[w * 0.82, 0.5, 3.8]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (w * 0.37), 2.1, -d / 2 - 3.5]} material={own.column}>
          <cylinderGeometry args={[0.28, 0.32, 4.2, 10]} />
        </mesh>
      ))}
      {/* Bulbs along the edge of the canopy. */}
      <Bulbs width={w * 0.8} y={4.12} z={-d / 2 - 3.8} own={own} still={still} seed={number} />
      <mesh ref={marquee} position={[0, 4.1, -d / 2 - 3.78]}>
        <boxGeometry args={[w * 0.82, 0.3, 0.12]} />
        <meshBasicMaterial color="#ffd35c" transparent toneMapped={false} />
      </mesh>
      {/* Doors that swing open when you go in. */}
      <group position={[0, 0, -d / 2 - 0.08]}>
        {[-1, 1].map((side) => (
          <group key={side} ref={(g) => void (doors.current[side > 0 ? 1 : 0] = g)} position={[side * 3.75, 0, 0]}>
            {/* Hinged at the outer edge, so the leaf swings out into the street. */}
            <mesh position={[-side * 1.65, 1.6, 0]} material={own.door}>
              <boxGeometry args={[3.3, 3.2, 0.12]} />
            </mesh>
            <mesh position={[-side * 1.65, 1.6, -0.08]} material={own.glassDoor}>
              <boxGeometry args={[2.5, 2.3, 0.04]} />
            </mesh>
          </group>
        ))}
      </group>
      {/* The lit foyer seen through the open doorway. */}
      <mesh ref={inside} position={[0, 1.8, -d / 2 + 0.35]} visible={false}>
        <planeGeometry args={[7.4, 3.5]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={0} toneMapped={false} />
      </mesh>
      {/* Today's film on the wall. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2 - 2.6), 3.4, -d / 2 - 0.1]}>
          <planeGeometry args={[2.6, 3.9]} />
          {art ? <meshBasicMaterial key="art" map={art} toneMapped={false} /> : <meshBasicMaterial key="plain" color="#8d63ff" toneMapped={false} />}
        </mesh>
      ))}
      {/* Its name, over the canopy. */}
      <mesh position={[0, 6.6, -d / 2 - 0.9]}>
        <planeGeometry args={[Math.min(w * 0.92, 15), 2.2]} />
        <meshBasicMaterial map={sign} transparent toneMapped={false} />
      </mesh>
      {/* The number from the list, floating where it can be seen down the street. */}
      <sprite position={[0, h + 4.4, -d / 2]} scale={[3.4, 3.4, 1]} renderOrder={8}>
        <spriteMaterial map={badge} toneMapped={false} depthTest={false} transparent />
      </sprite>
      {/* A ring on the pavement when it is chosen, looked at, or right in front of you. */}
      <mesh ref={glow} position={[0, 0.06, -d / 2 - 5]} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[4.4, 5.6, 48]} />
        <meshBasicMaterial color="#ffc83d" transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  )
}

// ------------------------------------------------------------------ Walking

/** Moves the camera: keys, drag to look, and the on-screen pad on a touch screen. */
function Walker({ plan, cityId, still }: { plan: CityPlan; cityId: string; still: boolean }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const at = useRef<Point>(plan.start)
  const look = useRef(0)
  const keys = useRef(new Set<string>())
  const bob = useRef(0)

  // Start on the plaza, or where the visitor is — or back where they were before they went into
  // a cinema, so coming out of one leaves you on its doorstep rather than across town.
  useEffect(() => {
    const spot = walker.get().spot
    const resume = spot && spot.cityId === cityId ? spot : null
    at.current = resume ? [resume.x, resume.z] : ([...plan.start] as Point)
    // The camera faces -z when the angle is 0, so this looks towards the middle of the district.
    look.current = resume ? resume.angle : Math.atan2(plan.start[0], plan.start[1])
    walker.set({ x: at.current[0], z: at.current[1], angle: look.current, spot: null })
  }, [plan, cityId])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'q', 'e'].includes(e.key.toLowerCase())) {
        keys.current.add(e.key.toLowerCase())
        if (e.key.startsWith('Arrow')) e.preventDefault()
      }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase())
    const blur = () => keys.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  // Drag anywhere on the scene to turn.
  useEffect(() => {
    const el = gl.domElement
    let from: { x: number; id: number } | null = null
    const down = (e: PointerEvent) => (from = { x: e.clientX, id: e.pointerId })
    const move = (e: PointerEvent) => {
      if (!from || from.id !== e.pointerId) return
      look.current -= (e.clientX - from.x) * TURN * 1.6
      from.x = e.clientX
    }
    const up = () => (from = null)
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl])

  // Going in: the camera leaves your hands, walks to the doors and through them.
  const trip = useRef<{ id: string; t: number; from: Point; fromAngle: number } | null>(null)
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const going = stage.get().entering
    if (going && (!trip.current || trip.current.id !== going)) {
      trip.current = { id: going, t: 0, from: [...at.current] as Point, fromAngle: look.current }
    } else if (!going && trip.current) {
      trip.current = null
    }
    if (trip.current) {
      const plot = plan.theatres.find((p) => p.id === trip.current!.id)
      if (!plot) return
      const t = (trip.current.t = Math.min(1, trip.current.t + dt / 2.1))
      const ease = t * t * (3 - 2 * t)
      // Out in the street, in front of the doors, then over the threshold.
      const ahead = (by: number): Point => [plot.x - Math.sin(plot.rotY) * (plot.d / 2 + by), plot.z - Math.cos(plot.rotY) * (plot.d / 2 + by)]
      const doorstepAt = ahead(7)
      const through = ahead(-1.5)
      const lead: Point = ease < 0.55
        ? [trip.current.from[0] + (doorstepAt[0] - trip.current.from[0]) * (ease / 0.55), trip.current.from[1] + (doorstepAt[1] - trip.current.from[1]) * (ease / 0.55)]
        : [doorstepAt[0] + (through[0] - doorstepAt[0]) * ((ease - 0.55) / 0.45), doorstepAt[1] + (through[1] - doorstepAt[1]) * ((ease - 0.55) / 0.45)]
      // Turn to face the doors as you approach them.
      const want = plot.rotY + Math.PI
      const turn = trip.current.fromAngle + Math.atan2(Math.sin(want - trip.current.fromAngle), Math.cos(want - trip.current.fromAngle)) * Math.min(1, ease * 1.8)
      camera.position.set(lead[0], EYE + Math.sin(ease * 9) * 0.05, lead[1])
      camera.rotation.set(0, turn, 0, 'YXZ')
      at.current = lead
      look.current = turn
      // Through the doors: the foyer takes over, and the street outside is kept for the way back.
      if (t >= 1) {
        walker.set({ spot: { cityId, x: doorstepAt[0], z: doorstepAt[1], angle: want }, pad: { x: 0, y: 0 }, turn: 0 })
        stage.set({ entering: null, inside: trip.current.id })
      }
      return
    }
    const k = keys.current
    const pad = walker.get().pad
    let ahead = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + pad.y
    let side = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + pad.x
    if (k.has('arrowleft') || k.has('q')) look.current += dt * 1.9
    if (k.has('arrowright') || k.has('e')) look.current -= dt * 1.9
    look.current -= walker.get().turn * dt * 2.2
    ahead = Math.max(-1, Math.min(1, ahead))
    side = Math.max(-1, Math.min(1, side))

    const speed = (k.has('shift') ? RUN : PACE) * dt
    if (ahead || side) {
      const sin = Math.sin(look.current)
      const cos = Math.cos(look.current)
      // Forward is -z when facing 0, as the camera looks down -z.
      const dx = (-sin * ahead + cos * side) * speed
      const dz = (-cos * ahead - sin * side) * speed
      at.current = walk(plan, at.current, dx, dz)
      bob.current += speed
    }
    const [x, z] = at.current
    camera.position.set(x, EYE + (still ? 0 : Math.sin(bob.current * 1.7) * 0.045), z)
    camera.rotation.set(0, look.current, 0, 'YXZ')

    const near = doorstep(plan, x, z)
    if (stage.get().near !== near) stage.set({ near })
    // The minimap only needs to know now and then: a store write every frame would re-render it.
    const w = walker.get()
    if (Math.hypot(w.x - x, w.z - z) > 0.4 || Math.abs(w.angle - look.current) > 0.05) walker.set({ x, z, angle: look.current })
  })
  return null
}

// ------------------------------------------------------------------ The world

export default function TheatreCityWorld({ city, still, desktop }: { city: City; still: boolean; desktop: boolean }) {
  const theatres = useStage((s) => s.theatres)
  const here = useStage((s) => s.here)
  const movie = useStage((s) => s.movie)
  const own = useKit()
  const camera = useThree((s) => s.camera)
  useCleanScene('#cdbdfb')

  const key = theatres.map((t) => t.id).sort().join()
  const plan = useMemo(
    () => planCity(city, theatres, here),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [city.id, key, here],
  )
  // The pages and the minimap read the same plan.
  useEffect(() => {
    walker.set({ plan })
    return () => walker.set({ plan: null })
  }, [plan])
  useEffect(() => () => stage.set({ near: null }), [])

  // A street-level view needs to see much further than the model city did.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const was = { fov: cam.fov, far: cam.far, near: cam.near }
    cam.fov = 68
    cam.near = 0.3
    cam.far = 620
    cam.updateProjectionMatrix()
    return () => {
      Object.assign(cam, was)
      cam.updateProjectionMatrix()
    }
  }, [camera])

  const poster = usePoster(movie?.posterUrl ?? null)

  const byId = useMemo(() => new Map(plan.theatres.map((p) => [p.id, p])), [plan])
  const order = useMemo(() => new Map(theatres.map((t, i) => [t.id, i + 1])), [theatres])

  return (
    <>
      <Sky top="#7d68ff" low="#ffe9d2" glow="#ffd9a8" still={still} />
      <fog attach="fog" args={['#e3d8ff', 90, 430]} />
      <Ground plan={plan} />
      <Blocks plan={plan} id={city.id} own={own} />
      {theatres.map((t) => {
        const plot = byId.get(t.id)
        return plot && <Cinema key={t.id} theatre={t} number={order.get(t.id) ?? 1} plot={plot} own={own} art={poster} still={still} />
      })}
      {/* A marker where the visitor started, so the plaza is easy to find again. */}
      <mesh position={[plan.start[0], 0.08, plan.start[1]]} rotation-x={-Math.PI / 2} material={own.gold}>
        <ringGeometry args={[1.5, 1.9, 32]} />
      </mesh>
      <Walker plan={plan} cityId={city.id} still={still} />
      {desktop && <StreetLamps plan={plan} own={own} />}
      <Ready />
    </>
  )
}

/** Lamp posts down every street, in one draw call. */
function StreetLamps({ plan, own }: { plan: CityPlan; own: Kit }) {
  const posts = useRef<THREE.InstancedMesh>(null)
  const list = useMemo(() => {
    const q = new THREE.Quaternion()
    const out: THREE.Matrix4[] = []
    for (const r of plan.roads) {
      if (!r.main) continue
      for (let v = -SIZE + STREET / 2; v < SIZE; v += STREET) {
        const [x, z] = r.axis === 'h' ? [v, r.at + ROAD_HALF + 1.4] : [r.at + ROAD_HALF + 1.4, v]
        out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 3.1, z), q, new THREE.Vector3(0.22, 6.2, 0.22)))
      }
    }
    return out
  }, [plan])
  useLayoutEffect(() => {
    const m = posts.current
    if (!m) return
    list.forEach((x, i) => m.setMatrixAt(i, x))
    m.instanceMatrix.needsUpdate = true
  }, [list])
  return (
    <instancedMesh key={list.length} ref={posts} args={[undefined, undefined, Math.max(1, list.length)]} material={own.gold} frustumCulled={false}>
      <cylinderGeometry args={[1, 1, 1, 5]} />
    </instancedMesh>
  )
}

/** The film's poster, for the frames outside every cinema. */
function usePoster(url: string | null) {
  const [art, setArt] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!url) {
      setArt(null)
      return
    }
    let mine: THREE.Texture | null = null
    let on = true
    new THREE.TextureLoader().load(url, (t) => {
      if (!on) return t.dispose()
      t.colorSpace = THREE.SRGBColorSpace
      mine = t
      setArt(t)
    })
    return () => {
      on = false
      setArt(null)
      mine?.dispose()
    }
  }, [url])
  return art
}
