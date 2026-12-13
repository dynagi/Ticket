import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { gsap } from 'gsap'
import * as THREE from 'three'
import { restClips } from '../clips'
import Curtains, { type Show } from './Curtains'
import { BigScreen, flat, Floor, makeBeam, Motes, PosterCard, Ready, Sky, StageCamera, useCleanScene, useOwn, useWide } from './parts'
import { makeSolid } from './solid'
import { acts, useStage } from './stage'

interface Premiere extends Show {
  /** 0 up above the stage, 1 standing on its disk. */
  poster: number
  /** Spotlights, 0 to 1. */
  lamp: number
  /** 1 while a trailer plays on the big screen: poster aside, camera up close. */
  watch: number
}

/** Mounted once the film's pictures are in: a spot finds the curtain, it parts, and the poster swings down into the light. */
function Opening({ show, still }: { show: Premiere; still: boolean }) {
  const leaving = useStage((s) => s.leaving)
  const ready = useStage((s) => s.ready)
  useEffect(() => {
    if (!ready) return
    if (still) return void Object.assign(show, { open: 1, poster: 1, lamp: 1, spot: 0 })
    const t = gsap.timeline()
    if (leaving) t.to(show, { open: 0, duration: 0.8, ease: 'power2.inOut' }).to(show, { lamp: 0, duration: 0.5 }, 0)
    else
      t.to(show, { spot: 1, duration: 0.25 })
        .to(show, { open: 1, duration: 1.7, ease: 'power2.inOut' }, 0.35)
        .to(show, { spot: 0, duration: 0.6 }, 0.6)
        .to(show, { lamp: 1, duration: 0.9 }, 0.9)
        .to(show, { poster: 1, duration: 1.5, ease: 'back.out(1.15)' }, 0.75)
    return () => void t.kill()
  }, [show, still, leaving, ready])
  return null
}

/** Makes room for a trailer, and comes back afterwards. */
function Watching({ show, still }: { show: Premiere; still: boolean }) {
  const watching = useStage((s) => s.watching)
  useEffect(() => {
    const t = gsap.to(show, { watch: watching ? 1 : 0, duration: still ? 0 : 1.2, ease: 'power2.inOut' })
    return () => void t.kill()
  }, [show, still, watching])
  return null
}

/** How far the page has been scrolled over the stage, 0 to 1. */
const scrolled = () => Math.min(1, window.scrollY / window.innerHeight)

/** A premiere on the Raj Mahal's own stage: velvet curtains, the film's artwork on the screen, its poster in the spotlights. */
export default function SpotlightWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const movie = useStage((s) => s.movie)
  const covered = useStage((s) => s.covered)
  useEffect(() => void (covered && restClips()), [covered])
  const wide = useWide()
  const rings = useRef<THREE.Group>(null)
  const stand = useRef<THREE.Group>(null)
  const down = useRef(0)
  const show = useMemo<Premiere>(() => ({ open: 0, spot: 0, poster: 0, lamp: 0, watch: 0 }), [])
  const x = wide ? 3.5 : 0
  const own = useOwn(() => ({
    disk: makeSolid('#1d0d55', '#5a35c9', { tall: 0.5 }),
    gold: flat('#ffc83d'),
    purple: flat('#9d78ff', 0.6),
    beam: makeBeam('#ffe9b0', 0),
    beam2: makeBeam('#b79bff', 0),
  }))
  useCleanScene('#0d0628')
  useFrame(({ clock }, dt) => {
    down.current += ((still ? 0 : scrolled()) - down.current) * Math.min(1, dt * 8)
    own.beam.uniforms.uPower.value = show.lamp * 0.42
    own.beam2.uniforms.uPower.value = show.lamp * 0.5
    if (stand.current) stand.current.position.x = x + show.watch * 8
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
        from={[0, 0.4, 2.5]}
        push={0.12}
        touch="pan-y"
        shot={() => {
          const s = down.current
          const w = show.watch
          if (w > 0) return { pos: [0, 2.7 + w * 2.9, (wide ? 12.6 : 14.4) - w * 3.4], look: [0, 2.75 + w * 3.2, -9 * w], fov: wide ? 42 : 50, shift: [0, wide ? 0 : 0.2 * (1 - w)] }
          return wide ? { pos: [0, 2.7 + s * 1.2, 12.6 - s * 2.4], look: [0, 2.75 - s * 0.6, 0], fov: 42 } : { pos: [0, 2.7, 14.4], look: [0, 2.7, 0], fov: 50, shift: [0, 0.2] }
        }}
      />
      <Sky top="#080318" low="#2a1468" glow="#6c3bff" still={still} />
      <Floor far="#170a42" near="#2b1670" line="#9d78ff" radius={36} rings still={still} />
      <Motes count={desktop ? 130 : 50} spread={[24, 9, 18]} color="#ffe2a0" still={still} />
      <BigScreen
        url={movie?.backdropUrl ?? null}
        size={[27, 13]}
        bend={2.5}
        melt={0.07}
        position={[0, 6.6, -9]}
        reflect={0.22}
        clip={desktop ? movie?.screenClip : null}
        plays={() => show.open > 0.6 && show.watch < 0.1 && down.current < 0.9}
        dim={() => 1 - show.watch * 0.75}
        still={still}
      />
      <Curtains show={show} posterUrl={movie?.posterUrl} z={3.6} still={still} />

      <group ref={stand} position={[x, 0, 0]}>
        <mesh position-y={0.11} material={own.disk}>
          <cylinderGeometry args={[2.1, 2.4, 0.22, 64]} />
        </mesh>
        <mesh position-y={0.23} rotation-x={Math.PI / 2} material={own.gold}>
          <torusGeometry args={[2.06, 0.03, 8, 90]} />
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
            // One moving picture is enough: while the film plays on the big screen, its poster stays a poster.
            video={desktop && !still && !movie.screenClip}
            still={still}
            rank={() => (show.poster > 0.95 && show.watch < 0.1 && down.current < 0.7 ? 0 : Infinity)}
            onPick={movie.trailers.length ? () => acts.pick(movie.id) : undefined}
            pose={(t, hover, out) => {
              const up = 1 - show.poster
              const s = down.current
              out.x = x + s * 1.2 + show.watch * 8
              out.y = 2.95 + up * 7 + Math.sin(t * 0.8) * 0.08
              out.z = 0.3 + hover * 0.3
              out.turn = (wide ? -0.24 : 0) + Math.sin(t * 0.45) * 0.1 - up * Math.PI * 2 - s * 0.7
              out.roll = up * 0.25
              out.glow = 0.35
              out.bright = 0.55 + show.lamp * 0.45
            }}
          />
          <Ready />
          <Opening show={show} still={still} />
          <Watching show={show} still={still} />
        </Suspense>
      )}
    </>
  )
}
