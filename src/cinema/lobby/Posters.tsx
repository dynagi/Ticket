import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { makeText, PosterCard, useOwn, type Pose } from '../world/parts'
import { acts } from '../world/stage'
import { light } from './GrandHall'
import { hall, useHall, type Look } from './hall'

const SIZE: [number, number] = [2.4, 3.6]
/** Where the poster in front hangs. */
export const FRONT = { x: 0, y: 2.3, z: -5.1 }

// ------------------------------------------------------------------ Where posters belong

/** Stations to the right of the front poster, one for each step away from it: x, y, z, turn, roll. The left side mirrors them. */
const STATIONS: Record<Look, [number, number, number, number, number][]> = {
  // A wide arc round the visitor.
  featured: [[0, FRONT.y, FRONT.z, 0, 0], [3.6, 2.75, -6.2, -0.4, 0], [7, 2.3, -8, -0.66, 0.03], [5.6, 6.1, -15, -0.3, -0.03]],
  // A staircase climbing away to one side.
  trending: [[0, FRONT.y, FRONT.z, 0, 0], [3.5, 2.2, -6, -0.35, -0.06], [6.7, 3.4, -8.2, -0.55, 0.06], [5.8, 5.2, -12.5, -0.35, -0.06], [8.6, 5.6, -15, -0.5, 0.05], [1.5, 4.6, -24, -0.1, 0]],
  // Two rows on an invisible curved wall.
  now: [[0, FRONT.y, FRONT.z, 0, 0], [3.5, 2.2, -6.2, -0.36, 0], [5.9, 5.2, -12, -0.36, 0], [7, 2.2, -8.2, -0.62, 0], [8.4, 5.3, -13.4, -0.6, 0], [9.6, 2.6, -16, -0.7, 0]],
  // A long spiral out into the dark.
  soon: [[0, FRONT.y, FRONT.z, 0, 0], [3.6, 2.1, -6.6, -0.45, 0.05], [7, 3.4, -10, -0.66, -0.08], [5.4, 6.2, -15, -0.35, 0.08], [2.6, 4.7, -19, -0.1, -0.05], [0.4, 4.4, -24, 0, 0]],
}

const mix = THREE.MathUtils.lerp
function station(look: Look, o: number, narrow: boolean, out: Pose) {
  const list = STATIONS[look]
  const far = Math.min(Math.abs(o), list.length - 1)
  const i = Math.min(Math.floor(far), list.length - 2)
  const k = far - i
  const [a, b] = [list[i], list[i + 1]]
  // Below zero offset is the left side; crossing the middle is smooth because the middle is at x = 0.
  const s = o < 0 ? -1 : 1
  out.x = s * mix(a[0], b[0], k) * (narrow ? 0.72 : 1)
  out.y = mix(a[1], b[1], k)
  out.z = mix(a[2], b[2], k)
  out.turn = s * mix(a[3], b[3], k)
  out.roll = s * mix(a[4], b[4], k)
  // The staircase goes up on one side and down on the other.
  if (look === 'trending') out.y = Math.max(1.95, out.y + o * 0.22 * Math.min(1, far))
}

// ------------------------------------------------------------------ How they come and go

type Edge = 'left' | 'right' | 'below' | 'above' | 'deep' | 'behind'
const EDGES: Edge[] = ['left', 'right', 'below', 'above', 'deep', 'behind']
/** A point out of sight in that direction, and a point the path bends towards on the way. */
function wayIn(edge: Edge, r: () => number): { start: THREE.Vector3; bend: THREE.Vector3; turn: number; roll: number } {
  const x = (r() - 0.5) * 7
  const v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c)
  if (edge === 'left') return { start: v(-12, 1.5 + r() * 4, -4 - r() * 3), bend: v(-5, 5.5, -3), turn: 1.5, roll: 0.5 }
  if (edge === 'right') return { start: v(12, 1.5 + r() * 4, -4 - r() * 3), bend: v(5, 0.9 + r() * 4, -2.5), turn: -1.5, roll: -0.5 }
  if (edge === 'below') return { start: v(x, -4.2, -6 - r() * 2), bend: v(x * 1.2, 4.6, -5), turn: (r() - 0.5) * 1.6, roll: 0.25 }
  if (edge === 'above') return { start: v(x, 13, -7 - r() * 3), bend: v(x * 1.4, 5, -3.5), turn: (r() - 0.5) * 2, roll: -0.4 }
  if (edge === 'deep') return { start: v(x * 0.5, 4, -40), bend: v(x * 1.6, 7, -16), turn: 2.4, roll: 0.2 }
  return { start: v(x * 0.35 + 1.4, 5.4, 5.5), bend: v(x * 0.5, 4.6, -1.6), turn: 0.3, roll: 0.6 }
}

/** A seeded dice roll for each poster, so no two move alike. */
function dice(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

/** What every poster in the hall needs to know about the others, worked out once a frame. */
const shared = { lead: 0, crowd: 0, picked: 0, pointer: new THREE.Vector2(), moved: 0 }

// ------------------------------------------------------------------ The words on a poster

/** Title and a line about the film, over the foot of the poster while it is pointed at. */
function Words({ movie }: { movie: Movie }) {
  const { mat } = useOwn(() => ({ mat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false }) }))
  const map = useMemo(
    () =>
      makeText(960, 600, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h)
        g.addColorStop(0, 'rgba(10,6,30,0)')
        g.addColorStop(0.42, 'rgba(10,6,30,0.86)')
        g.addColorStop(1, 'rgba(10,6,30,0.97)')
        c.fillStyle = g
        c.beginPath()
        c.roundRect(0, 0, w, h, [0, 0, 34, 34])
        c.fill()
        c.textAlign = 'left'
        const lines = (text: string, font: string, most: number) => {
          c.font = font
          const out: string[] = []
          let line = ''
          for (const word of text.split(/\s+/)) {
            if (line && c.measureText(`${line} ${word}`).width > w - 96) {
              out.push(line)
              line = word
              if (out.length === most) break
            } else line = line ? `${line} ${word}` : word
          }
          if (out.length < most && line) out.push(line)
          else if (out.length === most) out[most - 1] = `${out[most - 1].replace(/[\s,.;:]+$/, '')}…`
          return out
        }
        const title = lines(movie.title, '800 62px Sora, system-ui, sans-serif', 2)
        const about = lines(movie.summary || movie.tagline, '500 34px Inter, system-ui, sans-serif', 3)
        let y = h - 30 - about.length * 44 - 64 - title.length * 68
        c.fillStyle = '#fff'
        c.font = '800 62px Sora, system-ui, sans-serif'
        for (const t of title) c.fillText(t, 48, (y += 68) - 34)
        c.fillStyle = '#ffc83d'
        c.font = '600 34px Sora, system-ui, sans-serif'
        c.fillText([movie.votes ? `${movie.rating.toFixed(1)}/10` : '', ...movie.genres.slice(0, 2)].filter(Boolean).join('   '), 48, (y += 64) - 34, w - 96)
        c.fillStyle = '#ddd6ff'
        c.font = '500 34px Inter, system-ui, sans-serif'
        for (const t of about) c.fillText(t, 48, (y += 44) - 20)
      }),
    [movie],
  )
  useEffect(() => {
    mat.map = map
    mat.needsUpdate = true
    return () => map.dispose()
  }, [map, mat])
  useFrame((_, dt) => void (mat.opacity = Math.min(1, mat.opacity + dt * 5)))
  const tall = (SIZE[0] * 600) / 960
  return (
    <mesh position={[0, -SIZE[1] / 2 + tall / 2, 0.015]} material={mat} renderOrder={2} raycast={() => undefined}>
      <planeGeometry args={[SIZE[0], tall]} />
    </mesh>
  )
}

// ------------------------------------------------------------------ One poster

interface Trip {
  /** 0 out of sight, 1 at its station. */
  u: number
  start: THREE.Vector3
  bend: THREE.Vector3
  turn: number
  roll: number
}

function Floater({ movie, index, total, look, leaving, tours, touch, video, still }: {
  movie: Movie
  index: number
  total: number
  look: Look
  leaving: boolean
  /** Lets the hall send this poster out by one edge and back in by another. */
  tours: Map<string, () => void>
  touch: boolean
  video: boolean
  still: boolean
}) {
  const [hot, setHot] = useState(false)
  const camera = useThree((s) => s.camera)
  const narrow = useThree((s) => s.size.width < s.size.height)
  const seed = useMemo(() => {
    const r = dice(`${movie.id}${look}`)
    return { r, a: r() * 6.28, b: r() * 6.28, c: r() * 6.28, pa: 0.35 + r() * 0.35, pb: 0.28 + r() * 0.3, pc: 0.16 + r() * 0.16, reach: 0.7 + r() * 0.7 }
  }, [movie.id, look])
  const trip = useRef<Trip | null>(null)
  trip.current ??= { u: still ? 1 : 0, ...wayIn(EDGES[index % EDGES.length], seed.r) }
  const own = useMemo(() => ({ at: new THREE.Vector3(), seen: new THREE.Vector3(), push: new THREE.Vector2(), near: 0, picked: 0, dim: 0, t: 0 }), [])

  const offset = () => {
    const raw = index - shared.lead
    // Long rows join up at the ends; short ones just stop.
    const half = total / 2 - 0.5
    return total > 4 ? ((((raw + half) % total) + total) % total) - half : raw
  }

  useEffect(() => {
    const t = trip.current!
    if (still) {
      t.u = leaving ? 0 : 1
      return
    }
    gsap.killTweensOf(t)
    if (leaving) {
      // Everyone leaves by a different way, the far ones first.
      Object.assign(t, wayIn(EDGES[(index + 3) % EDGES.length], seed.r))
      gsap.to(t, { u: 0, duration: 0.75 + seed.r() * 0.35, delay: seed.r() * 0.15, ease: 'power2.in' })
    } else {
      gsap.to(t, { u: 1, duration: 1.7 + seed.r() * 0.9, delay: 0.1 + index * 0.17, ease: ['power3.out', 'expo.out', 'back.out(1.1)', 'power2.out'][index % 4] })
    }
    return () => void gsap.killTweensOf(t)
  }, [leaving, still, index, seed])

  useEffect(() => {
    if (still || leaving) return
    tours.set(movie.id, () => {
      const t = trip.current!
      // Only those off to the sides, and nobody the visitor is looking at.
      if (t.u < 1 || Math.abs(offset()) < 0.9 || hall.get().over === movie.id) return
      const pick = () => EDGES[Math.floor(seed.r() * EDGES.length)]
      Object.assign(t, wayIn(pick(), seed.r))
      gsap
        .timeline()
        .to(t, { u: 0, duration: 1.5, ease: 'power2.in' })
        .call(() => void Object.assign(t, wayIn(pick(), seed.r)))
        .to(t, { u: 1, duration: 2.3, ease: 'power3.out' }, '+=0.2')
    })
    return () => void tours.delete(movie.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tours, movie.id, still, leaving, seed])

  return (
    <PosterCard
      film={movie}
      size={SIZE}
      video={video}
      still={still}
      rank={() => (leaving || trip.current!.u < 0.6 || Math.abs(offset()) > 1.6 ? Infinity : Math.abs(offset()))}
      onHover={(on) => {
        if (leaving) return
        setHot(on)
        if (on) hall.set({ over: movie.id })
        else if (hall.get().over === movie.id) hall.set({ over: null })
      }}
      onPick={() => {
        if (leaving || hall.get().picked) return
        // A finger has no hover: the first tap brings the poster forward, the next one goes in.
        if (touch && Math.abs(offset()) > 0.5) hall.set({ at: index, over: null })
        else acts.pick(movie.id)
      }}
      pose={(t, hover, out) => {
        const dt = THREE.MathUtils.clamp(t - own.t, 0, 0.05)
        own.t = t
        const o = offset()
        const far = Math.abs(o)
        const front = Math.max(0, 1 - far)
        const free = 1 - 0.78 * front
        station(look, o, narrow, out)

        // A slow life of its own: each axis at its own pace, so the path never repeats.
        out.x += (Math.sin(t * seed.pa + seed.a) * 0.3 + Math.sin(t * seed.pc * 1.7 + seed.b) * 0.16) * free
        out.y += (Math.sin(t * seed.pb * 1.6 + seed.b) * 0.2 + Math.sin(t * seed.pa * 0.7 + seed.c) * 0.14) * (0.35 + 0.65 * free)
        out.z += Math.sin(t * seed.pc + seed.c) * seed.reach * 1.25 * free
        out.turn += Math.sin(t * seed.pb + seed.a) * 0.15 * (0.4 + 0.6 * free)
        out.tilt = Math.sin(t * seed.pa * 0.9 + seed.b) * 0.055 * free
        out.roll = (out.roll ?? 0) + Math.sin(t * seed.pc * 1.3 + seed.a) * 0.06 * free

        // The pointer: the whole company shifts with depth, and those near it stir and come closer.
        const p = shared.pointer
        const deep = (-out.z - 4) * 0.045
        out.x -= p.x * deep * shared.moved
        out.y -= p.y * deep * 0.5 * shared.moved
        const dx = own.seen.x - p.x
        const dy = own.seen.y - p.y
        const near = Math.exp(-(dx * dx * 5 + dy * dy * 4)) * shared.moved * (1 - hover)
        own.near += (near - own.near) * Math.min(1, dt * 6)
        out.x += Math.sign(dx || 1) * own.near * 0.22
        out.z += own.near * 0.55
        out.turn -= dx * own.near * 0.5

        // Pointed at: forward and lit. Everyone else makes room.
        const others = shared.crowd * (1 - hover)
        out.z += hover * 1.15 - others * 0.9
        out.x *= 1 - hover * 0.06
        out.turn *= 1 - hover * 0.8
        out.roll *= 1 - hover
        out.scale = 1 + front * 0.04 + hover * 0.09
        own.dim += ((1 - others * 0.5) * (0.72 + 0.28 * Math.max(front, hover)) - own.dim) * (still ? 1 : Math.min(1, dt * 9))
        out.bright = own.dim * light.uLamp.value
        out.glow = front * 0.5
        out.fade = total > 4 ? THREE.MathUtils.clamp(Math.min(total / 2 + 0.5 - o, o + total / 2 - 0.5) * 3 - 0.5, 0, 1) : 1

        // On the way in or out: along a curve from beyond the edge.
        const j = trip.current!
        if (j.u < 1) {
          const u = j.u
          const a = (1 - u) ** 2
          const b = 2 * u * (1 - u)
          const c = u * u
          out.x = j.start.x * a + j.bend.x * b + out.x * c
          out.y = j.start.y * a + j.bend.y * b + out.y * c
          out.z = j.start.z * a + j.bend.z * b + out.z * c
          out.turn += j.turn * (1 - u)
          out.roll += j.roll * (1 - u)
          out.fade *= Math.min(1, u * 7)
        }

        // Chosen: it flies to the visitor while the others fall back into the dark.
        const chosen = hall.get().picked
        if (chosen === movie.id) {
          own.picked = Math.min(1, own.picked + dt * 1.5)
          const k = THREE.MathUtils.smootherstep(own.picked, 0, 1)
          camera.getWorldDirection(own.at).multiplyScalar(4).add(camera.position)
          out.x = mix(out.x, own.at.x, k)
          out.y = mix(out.y, own.at.y, k)
          out.z = mix(out.z, own.at.z, k)
          out.turn = mix(out.turn, camera.rotation.y, k)
          out.roll *= 1 - k
          out.bright = 1
        } else {
          own.picked = 0
          if (shared.picked > 0) {
            out.z -= shared.picked * 9
            out.fade *= 1 - shared.picked
          }
        }
        own.seen.set(out.x, out.y, out.z).project(camera)
      }}
    >
      {hot && !leaving && <Words movie={movie} />}
    </PosterCard>
  )
}

// ------------------------------------------------------------------ The company

interface Act {
  n: number
  key: string
  look: Look
  films: Movie[]
  leaving: boolean
}

/** All the posters. When the section changes, one company leaves as the next comes in. */
export default function Posters({ tier, still }: { tier: DeviceTier; still: boolean }) {
  const key = useHall((s) => (s.open ? s.key : ''))
  const [playing, setPlaying] = useState<Act[]>([])
  const count = useRef(0)
  const tours = useMemo(() => new Map<string, () => void>(), [])

  useEffect(() => {
    if (!key) {
      // Nothing to show: whoever is here leaves.
      setPlaying((list) => (list.length ? list.map((a) => ({ ...a, leaving: true })) : list))
      return
    }
    const { look, films, at } = hall.get()
    const n = ++count.current
    shared.lead = at
    setPlaying((list) => [...list.map((a) => ({ ...a, leaving: true })), { n, key, look, films, leaving: false }])
    const t = window.setTimeout(() => setPlaying((list) => list.filter((a) => a.n >= n)), still ? 0 : 1300)
    return () => window.clearTimeout(t)
  }, [key, still])

  // Every few seconds one poster goes for a flight: out by one edge, back by another.
  useEffect(() => {
    if (still) return
    const t = window.setInterval(() => {
      const all = [...tours.values()]
      if (all.length > 3 && !hall.get().picked && !document.hidden) all[Math.floor(Math.random() * all.length)]()
    }, 4200)
    return () => window.clearInterval(t)
  }, [tours, still])

  useFrame(({ pointer }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = hall.get()
    const total = s.films.length
    if (total) {
      let gap = s.at - shared.lead
      if (total > 4) gap = ((((gap + total / 2) % total) + total) % total) - total / 2
      shared.lead += gap * (still ? 1 : 1 - Math.exp(-dt * 4.2))
    }
    const k = 1 - Math.exp(-dt * 6)
    shared.crowd += ((s.over ? 1 : 0) - shared.crowd) * k
    shared.picked += ((s.picked ? 1 : 0) - shared.picked) * (1 - Math.exp(-dt * 3.5))
    if (pointer.x || pointer.y) shared.moved += ((still || tier !== 'desktop' ? 0 : 1) - shared.moved) * k
    shared.pointer.lerp(pointer, 1 - Math.exp(-dt * 5))
  }, -5)

  return (
    <>
      {playing.map((a) =>
        a.films.map((m, i) => (
          // Each waits for its own picture, so one slow poster doesn't hold up the rest.
          <Suspense key={`${a.n}:${m.id}`} fallback={null}>
            <Floater movie={m} index={i} total={a.films.length} look={a.look} leaving={a.leaving} tours={tours} touch={tier !== 'desktop'} video={!still} still={still} />
          </Suspense>
        )),
      )}
    </>
  )
}
