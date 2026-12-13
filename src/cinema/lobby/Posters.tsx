import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useLoader, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import { PosterCard } from '../world/parts'
import { acts } from '../world/stage'
import { light, mood } from './GrandHall'
import { hall, useHall } from './hall'

// One film at a time. The poster in the hall leaves, the lights dip, and the next one makes its
// entrance, never the same way twice in a row.

const SIZE: [number, number] = [2.4, 3.6]
/** Where the poster hangs, and how large. */
const PLACE = { x: 0, y: 2.42, z: -5.1, scale: 1.16 }
const mix = THREE.MathUtils.lerp

/** How far a poster is from its place: metres, turns, and size compared with its full size. */
interface Away {
  x: number
  y: number
  z: number
  turn: number
  tilt: number
  roll: number
  size: number
  seen: number
}
/** Whether the preview may play: not during an entrance, nor on the way out, when the poster shows itself. */
interface Play {
  on: boolean
}
const HOME: Away = { x: 0, y: 0, z: 0, turn: 0, tilt: 0, roll: 0, size: 1, seen: 1 }

interface Entrance {
  from: Away
  /** Seconds, and how the sideways, upward and turning moves ease. Different eases bend the path. */
  time: number
  side: string
  rise: string
  spin: string
  /** Where the poster before it goes, so that one seems to make way for the other. */
  before: Partial<Away>
}
const ENTRANCES: Entrance[] = [
  // Sweeps in from the right, banking like a kite.
  { from: { x: 11, y: 0.9, z: -2.5, turn: -1.25, tilt: 0, roll: -0.3, size: 0.62, seen: 0 }, time: 2.3, side: 'power3.out', rise: 'sine.inOut', spin: 'power2.out', before: { x: -10, y: 0.6, z: -2, turn: 1.1, roll: 0.2 } },
  // Comes forward out of the far end of the hall.
  { from: { x: 0.6, y: 2.4, z: -31, turn: 0.35, tilt: 0.12, roll: 0, size: 0.75, seen: 0 }, time: 2.7, side: 'power2.out', rise: 'power1.inOut', spin: 'sine.out', before: { y: 1.2, z: 5.5, tilt: -0.15, size: 1.1 } },
  // Rises through the floor, leaning back, then straightens.
  { from: { x: 1.2, y: -5.2, z: 0.6, turn: 0.3, tilt: -0.75, roll: 0.1, size: 0.72, seen: 1 }, time: 2.5, side: 'sine.out', rise: 'power3.out', spin: 'back.out(1.15)', before: { y: 7.5, z: -2, tilt: 0.5 } },
  // From the left, low and close, swinging round to face you.
  { from: { x: -10.5, y: -0.6, z: 1.2, turn: 1.4, tilt: 0, roll: 0.18, size: 0.66, seen: 0 }, time: 2.4, side: 'power3.out', rise: 'back.out(1.6)', spin: 'power3.out', before: { x: 10, y: 0.8, z: -3, turn: -1.1, roll: -0.2 } },
  // Edge-on at first, turning open like a door in the middle of the hall.
  { from: { x: -2.6, y: 0.7, z: -12, turn: -1.56, tilt: 0.2, roll: -0.42, size: 0.7, seen: 0 }, time: 2.8, side: 'power2.inOut', rise: 'sine.inOut', spin: 'power2.inOut', before: { x: 0.8, y: 0.5, z: -20, turn: 1.3, roll: 0.25 } },
  // Lowered from the vault, settling with a little give.
  { from: { x: -1.4, y: 8.6, z: -3, turn: -0.5, tilt: 0.55, roll: 0.16, size: 0.7, seen: 0 }, time: 2.5, side: 'sine.out', rise: 'back.out(0.9)', spin: 'power2.out', before: { x: 1, y: -5.4, z: 0.5, tilt: -0.5 } },
]
let turnOf = 0

/** Draws one poster: its place, plus however far it still is from there, plus a slow life of its own. */
function Solo({ movie, entrance, away, play, video, still }: { movie: Movie; entrance: Entrance; away: Away; play: Play; video: boolean; still: boolean }) {
  const camera = useThree((s) => s.camera)
  const tall = useThree((s) => s.size.width < s.size.height)
  const own = useMemo(() => ({ at: new THREE.Vector3(), picked: 0, t: 0 }), [])

  // Mounted only once its picture is loaded, so the entrance never starts with nothing to see.
  useEffect(() => {
    gsap.killTweensOf(away)
    if (still) {
      Object.assign(away, HOME)
      return
    }
    const { from, time, side, rise, spin } = entrance
    Object.assign(away, from)
    const tl = gsap
      .timeline()
      .to(away, { seen: 1, duration: 0.5, ease: 'none' }, 0)
      .to(away, { x: 0, z: 0, duration: time, ease: side }, 0)
      .to(away, { y: 0, duration: time, ease: rise }, 0)
      .to(away, { turn: 0, tilt: 0, roll: 0, duration: time * 1.08, ease: spin }, 0)
      .to(away, { size: 1, duration: time * 1.05, ease: 'power2.out' }, 0)
      .to(mood, { dim: 0, duration: 1.6, ease: 'sine.inOut' }, 0.5)
      // The poster has a moment to itself before its preview begins.
      .call(() => void (play.on = true), [], time + 0.7)
    return () => void tl.kill()
  }, [away, entrance, play, still])

  return (
    <PosterCard
      film={movie}
      size={SIZE}
      video={video}
      still={still}
      rank={() => (play.on ? 0 : Infinity)}
      onHover={(on) => hall.set({ over: on ? movie.id : null })}
      onPick={() => {
        if (!hall.get().picked && away.seen > 0.5) acts.pick(movie.id)
      }}
      pose={(t, hover, out) => {
        const dt = THREE.MathUtils.clamp(t - own.t, 0, 0.05)
        own.t = t
        const full = PLACE.scale * (tall ? 1.1 : 1)
        out.x = PLACE.x + away.x + Math.sin(t * 0.37) * 0.07
        out.y = PLACE.y + away.y + Math.sin(t * 0.62) * 0.07
        out.z = PLACE.z + away.z + Math.sin(t * 0.29 + 1) * 0.16 + hover * 0.45
        out.turn = away.turn + Math.sin(t * 0.41) * 0.055 * (1 - hover)
        out.tilt = away.tilt + Math.sin(t * 0.53 + 2) * 0.018
        out.roll = away.roll + Math.sin(t * 0.33 + 4) * 0.008
        out.scale = full * away.size * (1 + hover * 0.03)
        out.fade = away.seen
        out.glow = 0.5
        out.bright = light.uLamp.value * (0.86 + 0.14 * away.seen)

        // Chosen: it flies to the visitor, straight into the film's own page.
        if (hall.get().picked === movie.id) {
          own.picked = Math.min(1, own.picked + dt * 1.3)
          const k = THREE.MathUtils.smootherstep(own.picked, 0, 1)
          camera.getWorldDirection(own.at).multiplyScalar(3.6).add(camera.position)
          out.x = mix(out.x, own.at.x, k)
          out.y = mix(out.y, own.at.y, k)
          out.z = mix(out.z, own.at.z, k)
          out.turn = mix(out.turn, camera.rotation.y, k)
          out.roll *= 1 - k
          out.bright = 1
        } else own.picked = 0
      }}
    />
  )
}

/** A film's own colour, from its poster: the average of its livelier pixels, at full strength. */
function colourOf(url: string, done: (c: THREE.Vector3 | null) => void) {
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas')
    c.width = 12
    c.height = 18
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) return done(null)
    g.drawImage(img, 0, 0, 12, 18)
    const px = g.getImageData(0, 0, 12, 18).data
    const sum = new THREE.Vector3()
    for (let i = 0; i < px.length; i += 4) {
      const spread = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2])
      sum.add(new THREE.Vector3(px[i], px[i + 1], px[i + 2]).multiplyScalar(spread))
    }
    const most = Math.max(sum.x, sum.y, sum.z)
    done(most > 0 ? sum.divideScalar(most) : null)
  }
  img.onerror = () => done(null)
  img.src = url
}

/** The film on show. When another is wanted, this one makes way first, so two are never seen together. */
export default function Posters({ still }: { still: boolean }) {
  const wanted = useHall((s) => (s.open && s.key ? s.films[s.at] : undefined))
  const [on, setOn] = useState<{ movie: Movie; entrance: Entrance; n: number } | null>(null)
  const away = useMemo<Away>(() => ({ ...HOME, seen: 0 }), [])
  const play = useMemo<Play>(() => ({ on: false }), [])
  const latest = useRef(wanted)
  latest.current = wanted
  const going = useRef(false)
  const onNow = useRef(on)
  onNow.current = on

  useEffect(() => {
    const bring = () => {
      play.on = false
      going.current = false
      const movie = latest.current
      setOn((was) => (movie ? { movie, entrance: ENTRANCES[turnOf++ % ENTRANCES.length], n: (was?.n ?? 0) + 1 } : null))
    }
    // On its way out already; whatever is wanted by the end comes next.
    if (going.current || wanted?.id === onNow.current?.movie.id) return
    if (!onNow.current || still) return bring()
    going.current = true
    play.on = false
    gsap.killTweensOf(away)
    gsap.killTweensOf(mood)
    gsap.to(mood, { dim: 1, duration: 0.8, ease: 'sine.inOut' })
    gsap
      .timeline({ onComplete: bring })
      .to(away, { ...ENTRANCES[turnOf % ENTRANCES.length].before, duration: 1.05, ease: 'power2.in' }, 0)
      .to(away, { seen: 0, duration: 0.35, ease: 'sine.in' }, 0.72)
  }, [wanted, away, play, still])
  useEffect(
    () => () => {
      gsap.killTweensOf([away, mood])
      going.current = false
      Object.assign(mood, { dim: 0, tint: null })
    },
    [away],
  )

  // The hall takes a hint of the film's colour, and the films on either side are fetched ahead.
  useEffect(() => {
    if (!wanted) return
    let live = true
    colourOf(wanted.posterUrl, (c) => void (live && (mood.tint = c)))
    const { films, at } = hall.get()
    for (const by of [1, -1]) {
      const next = films[(at + by + films.length) % films.length]
      if (!next || next === wanted) continue
      useLoader.preload(THREE.TextureLoader, next.posterUrl, (l) => void l.setCrossOrigin('anonymous'))
      new Image().src = next.backdropUrl
    }
    return () => {
      live = false
    }
  }, [wanted])

  // Cleared here too: a poster that leaves from under the pointer never hears it go.
  useEffect(() => () => hall.set({ over: null }), [on?.n])
  return (
    <Suspense fallback={null}>{on && <Solo key={on.n} movie={on.movie} entrance={on.entrance} away={away} play={play} video={!still} still={still} />}</Suspense>
  )
}
