import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { seeded } from '../../data/cinema/random'
import type { CitySummary, Landmark } from '../../data/cinema/types'
import { SHAPES, WINDOWS } from '../landmarks'
import { flat, Floor, makeBeam, makeText, Motes, Ready, Sky, StageCamera, useCleanScene, useDragTurn, useOwn, useWide } from './parts'
import { makeSolid } from './solid'
import { acts, stage, useStage } from './stage'

const RING = 9.2
/** Landmark drawings are 120 units wide. */
const SCALE = 3.9 / 120

/** Each city has its own evening: overhead colour, horizon colour and the light in between. */
const SKIES: Record<string, [string, string, string]> = {
  mumbai: ['#8f7bff', '#ffe3d1', '#ffd3b8'],
  delhi: ['#9a86ff', '#ffeecf', '#ffe1a8'],
  bengaluru: ['#8a8bff', '#e0f5e8', '#c9f0d8'],
  hyderabad: ['#8c6bff', '#fde0ef', '#f9c9e4'],
  chennai: ['#7f86ff', '#d9f1ff', '#bfe6ff'],
  kolkata: ['#927dff', '#fff0c4', '#ffe39b'],
  pune: ['#8b7bff', '#e9e0ff', '#dccfff'],
  ahmedabad: ['#9c82ff', '#ffe6da', '#ffd2bd'],
  jaipur: ['#a07bff', '#ffd9e0', '#ffc2cf'],
  kochi: ['#7d90ff', '#d5f6f0', '#b6efe4'],
}
const PLAIN: [string, string, string] = ['#8b7bff', '#eee7ff', '#ffffff']

const loader = new SVGLoader()
function extrude(path: string, depth: number) {
  const data = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${path}" fill-rule="evenodd"/></svg>`)
  const shapes = data.paths.flatMap((p) => p.toShapes())
  const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelSize: 0.7, bevelThickness: 1.2, bevelSegments: 2, curveSegments: 10 })
  // The drawings have y pointing down and the ground at y = 80.
  g.translate(-60, -80, -depth / 2)
  return g
}

/** The city's landmark as a solid model, with a lower, lighter copy of its windows set into the front. */
function Monument({ kind, material, inner }: { kind: Landmark; material: THREE.Material; inner: THREE.Material }) {
  const [body, windows] = useMemo(() => [extrude(SHAPES[kind], kind === 'bridge' || kind === 'nets' ? 10 : 20), WINDOWS[kind] ? extrude(WINDOWS[kind], 21.5) : null], [kind])
  useEffect(
    () => () => {
      body.dispose()
      windows?.dispose()
    },
    [body, windows],
  )
  return (
    <group scale={[SCALE, -SCALE, SCALE]}>
      <mesh geometry={body} material={material} />
      {windows && <mesh geometry={windows} material={inner} />}
    </group>
  )
}

function Island({ city, index, total, own }: { city: CitySummary; index: number; total: number; own: ReturnType<typeof useKit> }) {
  const group = useRef<THREE.Group>(null)
  const towers = useRef<THREE.InstancedMesh>(null)
  const lift = useRef(0)
  const over = useRef(false)
  const angle = (index / total) * Math.PI * 2
  const label = useMemo(
    () =>
      makeText(512, 128, (c) => {
        c.fillStyle = '#ffffff'
        c.beginPath()
        c.roundRect(6, 6, 500, 116, 58)
        c.fill()
        c.fillStyle = '#151a3d'
        c.font = '800 62px Sora, system-ui, sans-serif'
        c.fillText(city.name, 256, 68, 440)
      }),
    [city.name],
  )
  useEffect(() => () => label.dispose(), [label])

  const matrices = useMemo(() => {
    const rand = seeded(`island:${city.id}`)
    return Array.from({ length: 22 }, (_, i) => {
      const a = Math.PI * (1.02 + (i / 21) * 0.96)
      const r = 1.55 + rand() * 0.75
      const h = 0.5 + rand() * rand() * 2.6
      const w = 0.26 + rand() * 0.26
      return new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r * 0.75 - 0.35), new THREE.Quaternion(), new THREE.Vector3(w, h, w))
    })
  }, [city.id])
  useLayoutEffect(() => {
    const m = towers.current
    if (!m) return
    matrices.forEach((x, i) => m.setMatrixAt(i, x))
    m.instanceMatrix.needsUpdate = true
  }, [matrices])

  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g) return
    const { cityAt, cities } = stage.get()
    const front = cities[cityAt]?.id === city.id
    lift.current += ((front ? 1 : over.current ? 0.55 : 0) - lift.current) * Math.min(1, dt * 5)
    const l = lift.current
    g.position.y = 0.35 + l * 0.35 + (own.still ? 0 : Math.sin(clock.elapsedTime * 0.8 + index * 1.9) * 0.07)
    g.scale.setScalar(0.82 + l * 0.36)
  })

  return (
    <group rotation-y={angle}>
      <group
        ref={group}
        position={[0, 0, RING]}
        onPointerOver={(e) => {
          e.stopPropagation()
          over.current = true
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          over.current = false
          document.body.style.cursor = ''
        }}
        onClick={(e) => {
          if (e.delta > 6) return
          e.stopPropagation()
          acts.pick(city.id)
        }}
      >
        <mesh position-y={-0.16} material={own.plate}>
          <cylinderGeometry args={[2.5, 2.2, 0.32, 48]} />
        </mesh>
        <mesh position-y={0.01} rotation-x={Math.PI / 2} material={own.gold}>
          <torusGeometry args={[2.44, 0.035, 8, 72]} />
        </mesh>
        <group position={[0, 0, 0.55]}>
          <Monument kind={city.landmark} material={own.stone} inner={own.pale} />
        </group>
        <instancedMesh ref={towers} args={[undefined, undefined, matrices.length]} material={own.tower} frustumCulled={false}>
          <boxGeometry />
        </instancedMesh>
        <sprite position={[0, -0.5, 2.6]} scale={[2.2, 0.55, 1]}>
          <spriteMaterial map={label} transparent toneMapped={false} />
        </sprite>
        {/* Shadow under the floating plate */}
        <mesh position-y={-0.95} rotation-x={-Math.PI / 2} material={own.shade} renderOrder={-3}>
          <circleGeometry args={[2.6, 32]} />
        </mesh>
      </group>
    </group>
  )
}

function useKit(still: boolean) {
  const own = useOwn(() => ({
    plate: makeSolid('#cdbcff', '#ffffff', { tall: 0.9 }),
    stone: makeSolid('#4b22d6', '#8d63ff', { tall: 3.4 }),
    pale: makeSolid('#ffc83d', '#ffe08a', { tall: 3 }),
    tower: makeSolid('#c7b6ff', '#f5f1ff', { tall: 3, windows: 0.4 }),
    gold: flat('#ffc83d'),
    shade: flat('#4b22d6', 0.12),
    beam: makeBeam('#ffffff', 0.5),
    holo: flat('#a98bff', 0.2),
  }))
  return { ...own, still }
}

/** The globe of light in the middle of the ring. */
function Heart({ own }: { own: ReturnType<typeof useKit> }) {
  const a = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (a.current && !own.still) a.current.rotation.y += dt * 0.25
  })
  const wire = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7c52ff', wireframe: true, transparent: true, opacity: 0.35, toneMapped: false }), [])
  useEffect(() => () => wire.dispose(), [wire])
  return (
    <group position={[0, 2.7, 0]} scale={0.86}>
      <group ref={a}>
        <mesh material={wire}>
          <icosahedronGeometry args={[2.5, 3]} />
        </mesh>
        {[0.3, -0.5, 1.2].map((t, i) => (
          <mesh key={t} rotation={[Math.PI / 2 + t, t * 2, 0]} material={i === 1 ? own.gold : own.holo}>
            <torusGeometry args={[3 + i * 0.35, 0.03, 6, 90]} />
          </mesh>
        ))}
      </group>
      <mesh position-y={-1.2} material={own.beam}>
        <cylinderGeometry args={[2.6, 0.9, 4.6, 40, 1, true]} />
      </mesh>
    </group>
  )
}

/** Choose a city: floating islands, each with its landmark, turning around a globe of light. */
export default function CityWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const all = useStage((s) => s.cities)
  const at = useStage((s) => s.cityAt)
  const leaving = useStage((s) => s.leaving)
  const own = useKit(still)
  const ring = useRef<THREE.Group>(null)
  const turn = useRef<number | null>(null)
  const drag = useDragTurn(170)
  const wide = useWide()
  const city = all[at]
  const [top, low, glow] = SKIES[city?.id ?? ''] ?? PLAIN
  useCleanScene('#eee7ff')

  useFrame((_, dt) => {
    const g = ring.current
    if (!g || !all.length) return
    const goal = -((stage.get().cityAt + drag.current) / all.length) * Math.PI * 2
    if (turn.current === null) turn.current = goal
    // The short way round.
    const gap = Math.atan2(Math.sin(goal - turn.current), Math.cos(goal - turn.current))
    turn.current += gap * (still ? 1 : Math.min(1, dt * 4.5))
    g.rotation.y = turn.current
  })

  return (
    <>
      <StageCamera
        still={still}
        from={[0, 7, 12]}
        speed={leaving ? 4 : 2.2}
        shot={() =>
          stage.get().leaving
            ? { pos: [0, 2.4, 15.2], look: [0, 1.8, 9], fov: 44 }
            : wide
              ? { pos: [0, 4.2, 20.5], look: [0, 1.5, 4], fov: 42, shift: [0, 0.04] }
              : { pos: [0, 4.8, 25], look: [0, 1.4, 4], fov: 52, shift: [0, 0.07] }
        }
      />
      <Sky top={top} low={low} glow={glow} still={still} />
      <Floor far={low} near="#ece4ff" rings still={still} />
      <Motes count={desktop ? 150 : 60} spread={[34, 11, 30]} color="#ffffff" size={1.3} still={still} />
      <Heart own={own} />
      <group ref={ring}>
        {all.map((c, i) => (
          <Island key={c.id} city={c} index={i} total={all.length} own={own} />
        ))}
      </group>
      {all.length > 0 && <Ready />}
    </>
  )
}
