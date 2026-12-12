import { Suspense, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import { BigScreen, flat, Floor, makeBeam, Motes, PosterCard, Ready, Sky, StageCamera, useCleanScene, useDragTurn, useOwn, useWide } from './parts'
import { makeSolid } from './solid'
import { acts, stage, useStage } from './stage'

const SIZE: [number, number] = [2.1, 3.15]
/** Posters stand on a curve this far from the middle of the rotunda. */
const REACH = 8.6
const wallAngle = (row: number) => (row / 3) * Math.PI * 2

const SKIES: [string, string, string][] = [
  ['#8d75ff', '#f1ebff', '#ffffff'],
  ['#a06bff', '#ffe9f4', '#ffd9ee'],
  ['#6f7bff', '#e3f0ff', '#cfe4ff'],
]

/** One film in a row. `lead` is the smooth, shared position the whole row turns by. */
function Film({ film, index, row, lead, video, still, onHover }: { film: Movie; index: number; row: number; lead: { current: number }; video: boolean; still: boolean; onHover: (f: Movie | null) => void }) {
  const total = stage.get().rows[row]?.films.length ?? 1
  const offset = () => {
    const raw = index - lead.current
    // Long rows join up at the ends; short ones just stop.
    return total > 4 ? ((((raw + total / 2) % total) + total) % total) - total / 2 : raw
  }
  return (
    <PosterCard
      film={film}
      size={SIZE}
      video={video}
      still={still}
      rank={() => (stage.get().row === row && Math.abs(offset()) < 1.6 ? Math.abs(offset()) : Infinity)}
      onHover={(on) => onHover(on ? film : null)}
      onPick={() => acts.pick(film.id)}
      pose={(t, hover, out) => {
        const o = offset()
        const far = Math.abs(o)
        const front = Math.max(0, 1 - far)
        const leave = stage.get().leaving && front > 0.5 ? 1 : 0
        const angle = Math.sign(o) * (Math.min(far, 1) * 0.36 + Math.max(0, far - 1) * 0.27)
        // Every other poster hangs further back and higher, so the row has depth.
        const back = (index % 2 ? 1.5 : 0) * (1 - front)
        const r = REACH + back - front * 2.1 - hover * (1 - front) * 0.8 - leave * 1.4
        out.x = Math.sin(angle) * r
        out.z = -Math.cos(angle) * r
        out.y = 2.35 + (index % 2 ? 0.75 : 0) * (1 - front) + front * 0.1 + Math.sin(t * 0.8 + index * 1.7) * 0.1
        out.turn = -angle + Math.sin(t * 0.5 + index * 2.3) * 0.07
        out.tilt = Math.sin(t * 0.4 + index) * 0.02
        out.scale = 1 + front * 0.08
        out.fade = THREE.MathUtils.clamp((total > 4 ? Math.min(4.6, total / 2) : 4.6) - far, 0, 1)
        out.glow = front * 0.55
      }}
    />
  )
}

function Wall({ row, video, still, own }: { row: number; video: boolean; still: boolean; own: ReturnType<typeof useKit> }) {
  const films = useStage((s) => s.rows[row]?.films)
  const active = useStage((s) => s.row === row)
  const at = useStage((s) => (s.row === row ? s.filmAt : 0))
  const [hover, setHover] = useState<Movie | null>(null)
  const drag = useDragTurn(190)
  const lead = useRef(at)

  useFrame((_, dt) => {
    const total = films?.length ?? 0
    if (!total || !active) return
    const goal = stage.get().filmAt + drag.current
    let gap = goal - lead.current
    if (total > 4) gap = ((((gap + total / 2) % total) + total) % total) - total / 2
    lead.current += gap * (still ? 1 : Math.min(1, dt * 5))
  })

  const shown = hover ?? films?.[at]
  return (
    <group rotation-y={-wallAngle(row)}>
      {/* Screen and light for this wall */}
      <BigScreen url={shown?.backdropUrl ?? null} size={[30, 12.6]} bend={4} melt={0.045} position={[0, 6.1, -17]} still={still} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 17.2, 0, -14.4]} rotation-y={-s * 0.5}>
          <mesh position-y={6.6} material={own.pillar}>
            <boxGeometry args={[1.1, 13.2, 1.1]} />
          </mesh>
          <mesh position={[0, 6.6, 0.6]} material={own.gold}>
            <boxGeometry args={[0.1, 12.4, 0.06]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 5.6, -REACH + 1.6]} material={own.beam}>
        <cylinderGeometry args={[0.5, 2.3, 11, 40, 1, true]} />
      </mesh>
      <mesh position={[0, 0.03, -REACH + 2]} rotation-x={-Math.PI / 2} material={own.ring}>
        <ringGeometry args={[1.75, 1.83, 64]} />
      </mesh>
      {/* A wall's posters appear together; the other walls load while this one is being looked at. */}
      <Suspense fallback={null}>
        {films?.map((f, i) => (
          <Film key={f.id} film={f} index={i} row={row} lead={lead} video={video} still={still} onHover={setHover} />
        ))}
        {active && films && <Ready />}
      </Suspense>
    </group>
  )
}

const useKit = () =>
  useOwn(() => ({
    pillar: makeSolid('#cdbcff', '#ffffff', { tall: 12 }),
    gold: flat('#ffc83d'),
    ring: flat('#ffc83d'),
    beam: makeBeam('#fff3cf', 0.34),
    halo: flat('#b79dff', 0.5),
  }))

/** Discover films: a rotunda with three great screens, one per section. */
export default function GalleryWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const row = useStage((s) => s.row)
  const rows = useStage((s) => s.rows)
  const own = useKit()
  const wide = useWide()
  const [top, low, glow] = SKIES[row] ?? SKIES[0]
  useCleanScene('#f1ebff')
  const halo = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (halo.current && !still) halo.current.rotation.y += dt * 0.05
  })

  return (
    <>
      <StageCamera
        still={still}
        from={[0, 2.5, 6]}
        speed={2.6}
        shot={() => {
          const a = wallAngle(stage.get().row)
          const sx = Math.sin(a)
          const cz = -Math.cos(a)
          const back = wide ? 3.4 : 6
          return { pos: [-sx * back, 2.9, -cz * back], look: [sx * 8, wide ? 2.75 : 2.5, cz * 8], fov: wide ? 50 : 58, shift: wide ? [0, 0.1] : [0, 0.13] }
        }}
      />
      <Sky top={top} low={low} glow={glow} still={still} />
      <Floor far={low} radius={40} rings still={still} />
      <Motes count={desktop ? 160 : 60} spread={[34, 12, 34]} still={still} />
      <group ref={halo} position-y={14.5}>
        {[7, 10.5, 14].map((r, i) => (
          <mesh key={r} rotation={[Math.PI / 2 + 0.05 * (i - 1), 0.06 * i, 0]} material={i === 1 ? own.gold : own.halo}>
            <torusGeometry args={[r, 0.09, 8, 120]} />
          </mesh>
        ))}
      </group>
      {rows.map((r, i) => (r.films.length ? <Wall key={`${r.id}:${r.films.map((f) => f.id).join()}`} row={i} video={desktop && !still} still={still} own={own} /> : null))}
      {rows.length > 0 && !rows[row]?.films.length && <Ready />}
    </>
  )
}
