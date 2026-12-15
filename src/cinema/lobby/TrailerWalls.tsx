import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { BigScreen, makeText, useOwn } from '../world/parts'
import { gallery, useGallery } from './gallery'
import { HALL, light } from './GrandHall'
import { facing, WALL, wallPlay, ZONES, type Zone, type ZoneId } from './zones'

// The trailer walls along the sides of the hall: four bays between the arches, each with one large
// screen and two smaller ones floating above it, framed in the wall's own colour. Only a few of
// their videos run at once; the rest show their film's wide picture until their turn comes.

/** Each screen's place on its wall, in the wall's own frame: across, up, out; and its size. */
const SLOTS: { x: number; y: number; z: number; w: number; h: number }[] = [
  { x: 0, y: 2.75, z: 0, w: 4.4, h: 2.475 },
  { x: -1.16, y: 5.2, z: 0.3, w: 2.1, h: 1.18 },
  { x: 1.16, y: 5.2, z: 0.3, w: 2.1, h: 1.18 },
]
const MAIN = new THREE.Vector3(0, 4.6, HALL.back + 2)

/** What the walls know about every screen showing now. */
interface Live {
  key: string
  movie: Movie
  zone: ZoneId | 'main'
  at: THREE.Vector3
  hover: number
}
const live = new Map<string, Live>()
const ndc = new THREE.Vector3()

/** Picks which wall videos run: the one pointed at first, then the visited wall, then the main wall, then the nearest in view. */
function usePlayback(tier: DeviceTier) {
  const camera = useThree((s) => s.camera)
  const clock = useRef(0)
  useFrame((_, dt) => {
    clock.current += dt
    if (clock.current < 0.25) return
    clock.current = 0
    const g = gallery.get()
    const most = tier === 'desktop' ? 2 : 1
    const scored: { key: string; score: number }[] = []
    for (const s of live.values()) {
      let score = Infinity
      const video = s.zone === 'main' ? Boolean(g.feature?.screenClip) : Boolean(s.movie.screenClip)
      ndc.copy(s.at).project(camera)
      const seen = ndc.z < 1 && Math.abs(ndc.x) < 1.15 && Math.abs(ndc.y) < 1.2
      if (video && seen && !g.picked && g.phase === 'done') {
        const near = camera.position.distanceTo(s.at)
        if (s.hover > 0.5) score = -1
        else if (g.zone) score = s.zone === g.zone ? 0.1 + near / 100 : s.zone === 'main' ? Infinity : 3 + near / 100
        else score = s.zone === 'main' ? 0.5 : 2 + near / 100
        // The same film never plays in two places at once: in the middle of the hall the main wall
        // and the poster in front come first; at a wall, that wall does, and the main wall rests.
        if (s.zone !== 'main' && s.zone !== g.zone && s.movie.id === g.feature?.id) score = Infinity
        if (!g.zone && s.zone !== 'main' && s.movie.id === g.sel) score = Infinity
        if (!g.zone && s.zone === 'main' && g.feature?.id === g.sel) score = Infinity
      }
      scored.push({ key: s.key, score })
    }
    scored.sort((a, b) => a.score - b.score)
    wallPlay.ranks.clear()
    scored.forEach((s, i) => wallPlay.ranks.set(s.key, i < most && s.score < Infinity ? s.score : Infinity))
  })
}

const label = (text: string, w: number, h: number, size: number) =>
  makeText(w, h, (c, cw, ch) => {
    c.font = `700 ${size}px Sora, system-ui, sans-serif`
    c.fillStyle = '#fff'
    c.fillText(text, cw / 2, ch / 2 + size * 0.04, cw - 40)
  })

/** "Coming soon", and the opening date, on a small tag. */
function soonTag(m: Movie) {
  const day = m.releaseDate ? new Date(m.releaseDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''
  return makeText(512, 96, (c, w, h) => {
    c.fillStyle = 'rgba(127,200,255,0.18)'
    c.strokeStyle = 'rgba(190,230,255,0.9)'
    c.lineWidth = 4
    c.beginPath()
    c.roundRect(6, 6, w - 12, h - 12, (h - 12) / 2)
    c.fill()
    c.stroke()
    c.font = '700 44px Sora, system-ui, sans-serif'
    c.fillStyle = '#fff'
    c.fillText(day ? `Coming soon  ${day}` : 'Coming soon', w / 2, h / 2 + 2, w - 48)
  })
}

const BAR = 0.05

/** One framed screen. Grows a little and brightens when pointed at; a click opens its film. */
function WallScreen({ movie, zone, slot, at, still }: { movie: Movie; zone: Zone; slot: (typeof SLOTS)[number]; at: number; still: boolean }) {
  const key = `${zone.id}:${at}`
  const group = useRef<THREE.Group>(null)
  const state = useMemo(() => ({ hover: 0, over: false }), [])
  const own = useOwn(() => ({
    frame: new THREE.MeshBasicMaterial({ color: zone.frame, toneMapped: false }),
    hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    tag: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
  }))
  const tag = useMemo(() => (zone.id === 'soon' ? soonTag(movie) : null), [zone.id, movie])
  useEffect(() => {
    own.tag.map = tag
    own.tag.needsUpdate = true
    return () => tag?.dispose()
  }, [tag, own])
  const base = useMemo(() => new THREE.Color(zone.frame), [zone.frame])

  useEffect(() => {
    const entry: Live = { key, movie, zone: zone.id, at: new THREE.Vector3(), hover: 0 }
    live.set(key, entry)
    return () => {
      live.delete(key)
      wallPlay.ranks.delete(key)
    }
  }, [key, movie, zone.id])

  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g) return
    state.hover += ((state.over ? 1 : 0) - state.hover) * Math.min(1, dt * 7)
    const s = 1 + state.hover * 0.07
    g.scale.setScalar(s)
    g.position.y = slot.y + (still ? 0 : Math.sin(clock.elapsedTime * 0.5 + at * 2 + zone.z) * (at ? 0.05 : 0.02))
    const e = live.get(key)
    if (e) {
      g.getWorldPosition(e.at)
      e.hover = state.hover
    }
    const pulse = zone.id === 'action' && !still ? 0.85 + 0.25 * Math.max(0, Math.sin(clock.elapsedTime * 2.2 + at)) ** 4 : 1
    own.frame.color.copy(base).multiplyScalar(zone.glow * pulse * (0.75 + state.hover * 0.9) * light.uLamp.value)
  })

  const point = (e: ThreeEvent<PointerEvent>, on: boolean) => {
    if (on) e.stopPropagation()
    if (on && (gallery.get().phase !== 'done' || gallery.get().picked)) return
    state.over = on
    document.body.style.cursor = on ? 'pointer' : ''
    if (on) gallery.set({ wall: movie, over: null })
  }
  const { w, h } = slot
  return (
    <group ref={group} position={[slot.x, slot.y, slot.z]}>
      <BigScreen
        url={movie.backdropUrl || null}
        size={[w, h]}
        bend={w > 3 ? 0.18 : 0.08}
        melt={0.004}
        clip={movie.screenClip ?? null}
        rank={() => wallPlay.ranks.get(key) ?? Infinity}
        dim={() => {
          const g = gallery.get()
          return light.uLamp.value * (0.72 + state.hover * 0.45) * (g.picked ? 0.35 : 1) * (g.zone && g.zone !== zone.id ? 0.7 : 1)
        }}
        order={-4}
        still={still}
      />
      {/* The frame. */}
      {[
        [0, h / 2 + BAR, w + BAR * 4, BAR],
        [0, -h / 2 - BAR, w + BAR * 4, BAR],
        [-w / 2 - BAR, 0, BAR, h + BAR * 2],
        [w / 2 + BAR, 0, BAR, h + BAR * 2],
      ].map(([x, y, bw, bh], i) => (
        <mesh key={i} position={[x, y, i > 1 ? (w > 3 ? 0.18 : 0.08) : 0.06]} material={own.frame}>
          <boxGeometry args={[bw, bh, BAR]} />
        </mesh>
      ))}
      {tag && (
        <mesh position={[0, -h / 2 - 0.32, 0.1]} material={own.tag}>
          <planeGeometry args={[w > 3 ? 2.2 : 1.6, w > 3 ? 0.41 : 0.3]} />
        </mesh>
      )}
      <mesh
        position-z={0.2}
        material={own.hit}
        onPointerOver={(e) => point(e, true)}
        onPointerOut={(e) => point(e, false)}
        onClick={(e) => {
          if (e.delta > 6 || gallery.get().phase !== 'done') return
          e.stopPropagation()
          document.body.style.cursor = ''
          gallery.acts.openWall(movie)
        }}
      >
        <planeGeometry args={[w, h]} />
      </mesh>
    </group>
  )
}

/** One bay of screens with its name above. Clicking the name walks over to it. */
function Wall({ zone, films, few, still }: { zone: Zone; films: Movie[]; few: boolean; still: boolean }) {
  const n = facing(zone)
  const own = useOwn(() => ({
    name: label(zone.label, 1024, 160, 92),
    sign: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
  }))
  useEffect(() => {
    own.sign.map = own.name
    own.sign.needsUpdate = true
  }, [own])
  const hot = useRef(false)
  const visiting = useGallery((s) => s.zone === zone.id)
  useFrame(() => {
    const k = (hot.current || visiting ? 1.5 : 0.95) * light.uLamp.value
    own.sign.color.set(zone.frame).multiplyScalar(k)
  })
  const shown = films.slice(0, few ? 1 : SLOTS.length)
  return (
    <group position={[zone.side * WALL.x, 0, zone.z]} rotation-y={n.angle}>
      {shown.map((m, i) => (
        <WallScreen key={m.id} movie={m} zone={zone} slot={SLOTS[i]} at={i} still={still} />
      ))}
      <mesh
        position={[0, shown.length > 1 ? 6.35 : 4.55, 0.35]}
        material={own.sign}
        onPointerOver={(e) => {
          e.stopPropagation()
          hot.current = true
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          hot.current = false
          document.body.style.cursor = ''
        }}
        onClick={(e) => {
          if (e.delta > 6 || gallery.get().phase !== 'done') return
          e.stopPropagation()
          gallery.acts.visit(zone.id)
        }}
      >
        <planeGeometry args={[3.9, 0.61]} />
      </mesh>
    </group>
  )
}

/** The main wall's film can be opened by clicking the big screen. Its picture is drawn by the hall itself. */
function MainWall() {
  const feature = useGallery((s) => s.feature)
  const own = useOwn(() => ({ hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }) }))
  useEffect(() => {
    if (!feature) return
    live.set('main', { key: 'main', movie: feature, zone: 'main', at: MAIN.clone(), hover: 0 })
    return () => {
      live.delete('main')
      wallPlay.ranks.delete('main')
    }
  }, [feature])
  if (!feature) return null
  return (
    <mesh
      position={[0, MAIN.y, MAIN.z + 1.7]}
      material={own.hit}
      onPointerOver={(e) => {
        if (gallery.get().phase !== 'done') return
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
        const m = live.get('main')
        if (m) m.hover = 1
        gallery.set({ wall: feature, over: null })
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
        const m = live.get('main')
        if (m) m.hover = 0
      }}
      onClick={(e) => {
        if (e.delta > 6 || gallery.get().phase !== 'done') return
        e.stopPropagation()
        gallery.acts.openWall(feature)
      }}
    >
      <planeGeometry args={[14, 6.8]} />
    </mesh>
  )
}

/** All the trailer walls. */
export default function TrailerWalls({ tier, still }: { tier: DeviceTier; still: boolean }) {
  const screens = useGallery((s) => s.screens)
  usePlayback(tier)
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  return (
    <>
      <MainWall />
      {ZONES.map((z) => (screens[z.id].length ? <Wall key={z.id} zone={z} films={screens[z.id]} few={tier === 'mobile'} still={still} /> : null))}
    </>
  )
}
