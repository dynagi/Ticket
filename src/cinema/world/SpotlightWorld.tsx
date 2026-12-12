import { Suspense, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BigScreen, flat, Floor, makeBeam, Motes, PosterCard, Ready, Sky, StageCamera, useCleanScene, useOwn, useWide } from './parts'
import { makeSolid } from './solid'
import { useStage } from './stage'

/** One film on its own stage: the poster stands in the spotlights before a screen filled with its artwork. */
export default function SpotlightWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const movie = useStage((s) => s.movie)
  const wide = useWide()
  const rings = useRef<THREE.Group>(null)
  const x = wide ? -4.3 : 0
  const own = useOwn(() => ({
    disk: makeSolid('#6c3bff', '#f6f2ff', { tall: 0.5 }),
    gold: flat('#ffc83d'),
    purple: flat('#8d63ff', 0.5),
    beam: makeBeam('#fff1c9', 0.5),
    beam2: makeBeam('#d9c9ff', 0.6),
    frame: makeSolid('#4b22d6', '#8d63ff', { tall: 12 }),
  }))
  useCleanScene('#eee7ff')
  useFrame(({ clock }) => {
    if (rings.current && !still)
      rings.current.children.forEach((r, i) => {
        r.rotation.y = clock.elapsedTime * (0.25 + i * 0.12)
        r.position.y = [0.55, 5.5, 5.05][i] + Math.sin(clock.elapsedTime * 0.7 + i * 2) * 0.12
      })
  })

  return (
    <>
      <StageCamera
        still={still}
        from={[-2, 1.5, 8]}
        touch="pan-y"
        shot={() => (wide ? { pos: [0, 2.7, 12.6], look: [0, 2.75, 0], fov: 42 } : { pos: [0, 2.7, 14.4], look: [0, 2.7, 0], fov: 50, shift: [0, 0.2] })}
      />
      <Sky top="#8a72ff" low="#efe8ff" still={still} />
      <Floor far="#efe8ff" near="#dccfff" radius={36} rings still={still} />
      <Motes count={desktop ? 130 : 50} spread={[24, 9, 18]} color="#fff3cf" still={still} />
      <BigScreen url={movie?.backdropUrl ?? null} size={[25, 11.4]} bend={2.5} melt={0.09} position={[wide ? 2.6 : 0, 5.2, -9]} rotation={[0, wide ? -0.1 : 0, 0]} still={still} />

      <group position={[x, 0, 0]}>
        <mesh position-y={0.11} material={own.disk}>
          <cylinderGeometry args={[2.5, 2.8, 0.22, 64]} />
        </mesh>
        <mesh position-y={0.23} rotation-x={Math.PI / 2} material={own.gold}>
          <torusGeometry args={[2.46, 0.035, 8, 90]} />
        </mesh>
        <group ref={rings}>
          {[2.35, 2.7, 2.5].map((r, i) => (
            <mesh key={r} position-y={[0.55, 5.5, 5.05][i]} rotation-x={Math.PI / 2 + 0.05 * (i - 1)} material={i === 1 ? own.gold : own.purple}>
              <torusGeometry args={[r, 0.018, 6, 90, Math.PI * 1.5]} />
            </mesh>
          ))}
        </group>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 1.7, 5.3, 0.2]} rotation-z={s * -0.3} material={s < 0 ? own.beam : own.beam2}>
            <cylinderGeometry args={[0.2, 1.9, 10.8, 36, 1, true]} />
          </mesh>
        ))}
      </group>
      {movie && (
        <Suspense fallback={null}>
          <PosterCard
            key={movie.id}
            film={movie}
            size={[3.1, 4.65]}
            video={desktop && !still}
            still={still}
            rank={() => 0}
            pose={(t, hover, out) => {
              out.x = x
              out.y = 2.95 + Math.sin(t * 0.8) * 0.08
              out.z = 0.3 + hover * 0.3
              out.turn = (wide ? 0.26 : 0) + Math.sin(t * 0.45) * 0.1
              out.glow = 0.35
            }}
          />
          <Ready />
        </Suspense>
      )}
    </>
  )
}
