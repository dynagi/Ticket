import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { seeded } from '../../data/cinema/random'
import type { City, Theatre } from '../../data/cinema/types'
import { flat, makeText, Motes, Ready, Sky, StageCamera, useCleanScene, useOwn, useWide } from './parts'
import { makeSolid } from './solid'
import { stage, useStage } from './stage'
import TheatreModel, { useTheatreKit } from './TheatreModel'

/** Radius of the model city, and how far from its middle theatres may stand. */
const PLATE = 20
const REACH = 13.5
const RINGS = [6.4, 13]
const AVENUES = [0.35, 1.4, 2.45]

/** Real positions squeezed onto the plate, then nudged apart so no two buildings touch. */
function layOut(city: City, theatres: Theatre[], here: { lat: number; lng: number } | null) {
  const shrink = Math.cos((city.lat * Math.PI) / 180)
  const flatten = (p: { lat: number; lng: number }): [number, number] => [(p.lng - city.lng) * shrink, city.lat - p.lat]
  const raw = theatres.map(flatten)
  const you = here ? flatten(here) : ([0, 0] as [number, number])
  const far = Math.max(0.03, ...[...raw, you].map(([x, z]) => Math.hypot(x, z)))
  const spots = raw.map(([x, z]): [number, number] => [(x / far) * REACH, (z / far) * REACH])
  const me: [number, number] = [(you[0] / far) * REACH, (you[1] / far) * REACH]
  for (let round = 0; round < 40; round++)
    for (let i = 0; i < spots.length; i++)
      for (const other of [...spots.slice(0, i), ...spots.slice(i + 1), me]) {
        const dx = spots[i][0] - other[0]
        const dz = spots[i][1] - other[1]
        const gap = Math.hypot(dx, dz) || 0.01
        const need = other === me ? 3.4 : 5
        if (gap < need) {
          spots[i][0] += (dx / gap) * (need - gap) * 0.5
          spots[i][1] += (dz / gap) * (need - gap) * 0.5
        }
      }
  return { spots, me }
}

const riverAt = (x: number, bend: number) => bend + Math.sin(x * 0.2 + bend) * 2.4

function Ground({ bend, own }: { bend: number; own: ReturnType<typeof useKit> }) {
  const map = useMemo(
    () =>
      makeText(1024, 1024, (c, w) => {
        const k = w / (PLATE * 2)
        const at = (v: number) => (v + PLATE) * k
        c.fillStyle = '#e9e1ff'
        c.fillRect(0, 0, w, w)
        c.lineCap = 'round'
        c.strokeStyle = '#b9d4ff'
        c.lineWidth = 2.3 * k
        c.beginPath()
        for (let x = -PLATE; x <= PLATE; x += 0.5) c.lineTo(at(x), at(riverAt(x, bend)))
        c.stroke()
        const road = (width: number, colour: string) => {
          c.strokeStyle = colour
          c.lineWidth = width * k
          for (const r of RINGS) {
            c.beginPath()
            c.arc(w / 2, w / 2, r * k, 0, 7)
            c.stroke()
          }
          for (const a of AVENUES) {
            c.beginPath()
            c.moveTo(at(Math.cos(a) * PLATE), at(Math.sin(a) * PLATE))
            c.lineTo(at(-Math.cos(a) * PLATE), at(-Math.sin(a) * PLATE))
            c.stroke()
          }
        }
        road(1.15, '#cdbdfb')
        road(0.95, '#ffffff')
        c.setLineDash([0.5 * k, 0.5 * k])
        road(0.05, '#a78bff')
        c.setLineDash([])
      }),
    [bend],
  )
  useEffect(() => () => map.dispose(), [map])
  return (
    <>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[PLATE, 96]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
      <mesh position-y={-0.62} material={own.rim}>
        <cylinderGeometry args={[PLATE + 0.1, PLATE - 1.2, 1.2, 96, 1, true]} />
      </mesh>
      <mesh position-y={-0.02} rotation-x={Math.PI / 2} material={own.gold}>
        <torusGeometry args={[PLATE + 0.08, 0.07, 8, 128]} />
      </mesh>
    </>
  )
}

/** Ordinary houses, towers and trees that fill the streets between the theatres. */
function Blocks({ id, clear, bend, own, dense }: { id: string; clear: [number, number][]; bend: number; own: ReturnType<typeof useKit>; dense: boolean }) {
  const houses = useRef<THREE.InstancedMesh>(null)
  const trees = useRef<THREE.InstancedMesh>(null)
  const [boxes, crowns] = useMemo(() => {
    const rand = seeded(`blocks:${id}`)
    const b: THREE.Matrix4[] = []
    const t: THREE.Matrix4[] = []
    const q = new THREE.Quaternion()
    const step = dense ? 1.35 : 1.8
    for (let x = -PLATE; x <= PLATE; x += step)
      for (let z = -PLATE; z <= PLATE; z += step) {
        const px = x + (rand() - 0.5) * 0.4
        const pz = z + (rand() - 0.5) * 0.4
        const r = Math.hypot(px, pz)
        const w = 0.62 + rand() * 0.4
        if (r > PLATE - 0.9 || RINGS.some((R) => Math.abs(r - R) < 1.05)) continue
        if (AVENUES.some((a) => Math.abs(px * Math.sin(a) - pz * Math.cos(a)) < 1)) continue
        if (clear.some(([cx, cz]) => Math.hypot(px - cx, pz - cz) < 2.75)) continue
        const bank = Math.abs(pz - riverAt(px, bend))
        if (bank < 1.5) continue
        if (rand() < (bank < 3 ? 0.75 : 0.28)) {
          const s = 0.22 + rand() * 0.2
          t.push(new THREE.Matrix4().compose(new THREE.Vector3(px, s * 1.3, pz), q, new THREE.Vector3(s, s * 1.4, s)))
        } else {
          // Taller towards the middle, like a real city centre, but never hiding a theatre.
          const h = 0.35 + rand() * 0.7 + (rand() > 0.82 ? 1.1 * (1 - r / PLATE) + 0.3 : 0)
          b.push(new THREE.Matrix4().compose(new THREE.Vector3(px, h / 2, pz), q, new THREE.Vector3(w, h, 0.62 + rand() * 0.4)))
        }
      }
    return [b, t]
  }, [id, clear, bend, dense])
  useLayoutEffect(() => {
    for (const [ref, list] of [[houses, boxes], [trees, crowns]] as const) {
      const m = ref.current
      if (!m) continue
      list.forEach((x, i) => m.setMatrixAt(i, x))
      m.instanceMatrix.needsUpdate = true
    }
  }, [boxes, crowns])
  return (
    <>
      <instancedMesh key={`h${boxes.length}`} ref={houses} args={[undefined, undefined, boxes.length]} material={own.house} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
      <instancedMesh key={`t${crowns.length}`} ref={trees} args={[undefined, undefined, crowns.length]} material={own.tree} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
      </instancedMesh>
    </>
  )
}

/** Little lights that keep the ring roads busy. */
function Traffic({ count, still }: { count: number; still: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const cars = useMemo(() => Array.from({ length: count }, (_, i) => ({ ring: RINGS[i % 2], a: Math.random() * 7, v: (0.5 + Math.random() * 0.5) * (i % 4 < 2 ? 1 : -1) })), [count])
  const tmp = useMemo(() => new THREE.Object3D(), [])
  useLayoutEffect(() => {
    const colours = ['#ffc83d', '#6c3bff', '#151a3d'].map((c) => new THREE.Color(c))
    cars.forEach((_, i) => mesh.current?.setColorAt(i, colours[i % 3]))
  }, [cars])
  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    cars.forEach((c, i) => {
      if (!still) c.a += (c.v * Math.min(dt, 0.05)) / c.ring
      const r = c.ring + Math.sign(c.v) * 0.24
      tmp.position.set(Math.cos(c.a) * r, 0.1, Math.sin(c.a) * r)
      tmp.rotation.y = -c.a
      tmp.scale.set(0.16, 0.14, 0.34)
      tmp.updateMatrix()
      m.setMatrixAt(i, tmp.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  )
}

function You({ at, located, own, still }: { at: [number, number]; located: boolean; own: ReturnType<typeof useKit>; still: boolean }) {
  const cone = useRef<THREE.Mesh>(null)
  const map = useMemo(
    () =>
      makeText(512, 110, (c) => {
        c.fillStyle = '#ffc83d'
        c.beginPath()
        c.roundRect(40, 8, 432, 94, 47)
        c.fill()
        c.fillStyle = '#151a3d'
        c.font = '800 46px Sora, system-ui, sans-serif'
        c.fillText(located ? 'You are here' : 'City centre', 256, 58)
      }),
    [located],
  )
  useEffect(() => () => map.dispose(), [map])
  useFrame(({ clock }) => {
    if (!cone.current || still) return
    cone.current.position.y = 1 + Math.sin(clock.elapsedTime * 2.4) * 0.14
    cone.current.rotation.y = clock.elapsedTime
  })
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position-y={0.03} rotation-x={-Math.PI / 2} material={own.gold}>
        <ringGeometry args={[0.7, 0.86, 40]} />
      </mesh>
      <mesh ref={cone} position-y={1} rotation-x={Math.PI} material={own.gold}>
        <coneGeometry args={[0.36, 0.95, 5]} />
      </mesh>
      <sprite position-y={2.3} scale={[2.6, 0.56, 1]} renderOrder={7}>
        <spriteMaterial map={map} toneMapped={false} depthTest={false} transparent />
      </sprite>
    </group>
  )
}

const useKit = () =>
  useOwn(() => ({
    rim: makeSolid('#6c3bff', '#b9a2ff', { tall: 0.2 }),
    gold: flat('#ffc83d'),
    house: makeSolid('#c3b1ff', '#f8f5ff', { tall: 1.7, windows: 0.3 }),
    tree: makeSolid('#7ed0a5', '#c4f0d8', { tall: 0.8 }),
  }))

/** Choose a theatre: a model of the city with a building for every theatre. */
export default function TheatreWorld({ city, still, desktop }: { city: City; still: boolean; desktop: boolean }) {
  const theatres = useStage((s) => s.theatres)
  const here = useStage((s) => s.here)
  const movie = useStage((s) => s.movie)
  const picked = useStage((s) => s.theatre)
  const own = useKit()
  const kit = useTheatreKit()
  const wide = useWide()
  const gl = useThree((s) => s.gl)
  const plate = useRef<THREE.Group>(null)
  const spin = useRef({ goal: 0, now: 0 })
  useCleanScene('#e6ddff')

  // The list is re-sorted as filters change, but buildings must not move: lay out by id.
  const key = theatres.map((t) => t.id).sort().join()
  const { spots, me, byId } = useMemo(() => {
    const fixed = [...theatres].sort((a, b) => a.id.localeCompare(b.id))
    const l = layOut(city, fixed, here)
    return { ...l, byId: new Map(fixed.map((t, i) => [t.id, l.spots[i]])) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, key, here])
  const clear = useMemo(() => [...spots, me], [spots, me])
  const bend = useMemo(() => seeded(`river:${city.id}`)() * 8 - 4, [city.id])

  const [art, setArt] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!movie) return
    let mine: THREE.Texture | null = null
    let on = true
    new THREE.TextureLoader().load(movie.posterUrl, (t) => {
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
  }, [movie])

  // Drag sideways to walk round the model.
  useEffect(() => {
    const el = gl.domElement
    let from: number | null = null
    const down = (e: PointerEvent) => (from = e.clientX)
    const move = (e: PointerEvent) => {
      if (from === null) return
      spin.current.goal += (e.clientX - from) * 0.005
      from = e.clientX
    }
    const up = () => (from = null)
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [gl])
  useEffect(() => {
    // Turn the chosen building to the front.
    const p = picked ? byId.get(picked) : null
    if (!p) return
    const s = spin.current
    const want = -(Math.PI / 2 - Math.atan2(p[1], p[0]))
    s.goal = s.now + Math.atan2(Math.sin(want - s.now), Math.cos(want - s.now))
  }, [picked, byId])
  useFrame((_, dt) => {
    const s = spin.current
    s.now += (s.goal - s.now) * (still ? 1 : Math.min(1, dt * 3))
    if (plate.current) plate.current.rotation.y = s.now
    // Fronts keep facing the viewer whichever way the city is turned.
    plate.current?.traverse((o) => {
      if (o.userData.face) o.rotation.y = -s.now
    })
  })

  return (
    <>
      <StageCamera
        still={still}
        from={[0, 14, 14]}
        speed={2.1}
        shot={() => {
          const shift: [number, number] = wide ? [-0.15, 0.02] : [0, 0.24]
          const p = stage.get().theatre ? byId.get(stage.get().theatre!) : null
          if (!p) return { pos: [0, wide ? 21 : 27, wide ? 24 : 31], look: [0, 0, 0.5], fov: 45, shift }
          const r = Math.hypot(...p)
          return { pos: wide ? [2.6, 6.2, r + 11.5] : [2.6, 8, r + 16], look: [0, wide ? 2.1 : 2.8, r], fov: wide ? 42 : 52, shift }
        }}
      />
      <Sky top="#7d68ff" low="#efe6ff" glow="#ffe9c9" still={still} />
      <Motes count={desktop ? 110 : 40} spread={[44, 14, 40]} still={still} size={1.5} />
      <group ref={plate}>
        <Ground bend={bend} own={own} />
        <Blocks id={city.id} clear={clear} bend={bend} own={own} dense={desktop} />
        <Traffic count={desktop ? 44 : 20} still={still} />
        <group>
          <You at={me} located={Boolean(here)} own={own} still={still} />
        </group>
        {theatres.map((t, i) => {
          const at = byId.get(t.id)
          return (
            at && (
              <group key={t.id} position={[at[0], 0, at[1]]} userData={{ face: true }}>
                <TheatreModel theatre={t} number={i + 1} at={[0, 0]} own={kit} art={art} still={still} />
              </group>
            )
          )
        })}
      </group>
      <Ready />
    </>
  )
}
