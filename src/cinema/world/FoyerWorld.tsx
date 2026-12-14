// The entrance hall you step into when a cinema's doors open: a carpeted foyer with the box
// office on one side, the snack counter on the other, posters down the walls, and the film's
// trailer playing over the doors to the auditorium at the far end.
// You walk on in here, the same as in the street outside.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { seeded } from '../../data/cinema/random'
import type { Movie, Theatre } from '../../data/cinema/types'
import { BigScreen, flat, makeText, Ready, useCleanScene, useOwn } from './parts'
import { makeSolid } from './solid'
import { stage, useStage } from './stage'
import { walker } from './walker'

/** The room, in metres: you come in at +z and the auditorium doors are at -z. */
const ROOM = { halfWidth: 11, front: 13, back: -17, height: 7.2 }
const EYE = 1.68
const PACE = 6.2

const useKit = () =>
  useOwn(() => ({
    wall: makeSolid('#2a1552', '#5a2f8f', { tall: 8 }),
    carpet: flat('#3c0f2e'),
    gold: flat('#ffc83d'),
    counter: makeSolid('#43114d', '#9a3f7a', { tall: 3 }),
    glassDoor: flat('#9fd4ff', 0.45),
    dark: flat('#140a2e'),
    lamp: flat('#ffe3a8'),
    rope: flat('#c4a24a'),
  }))
type Kit = ReturnType<typeof useKit>

/** Walls, carpet, ceiling and the lights in it. */
function Shell({ own }: { own: Kit }) {
  const { halfWidth, front, back, height } = ROOM
  const depth = front - back
  const mid = (front + back) / 2
  const pattern = useMemo(
    () =>
      makeText(512, 512, (c, w) => {
        c.fillStyle = '#3c0f2e'
        c.fillRect(0, 0, w, w)
        // A worn hotel-carpet pattern, so the floor is not a flat colour.
        c.strokeStyle = '#5c1a44'
        c.lineWidth = 7
        for (let i = 0; i < 6; i++) {
          c.beginPath()
          c.arc((i % 3) * 170 + 85, Math.floor(i / 3) * 256 + 128, 70, 0, 7)
          c.stroke()
        }
        c.fillStyle = '#731f52'
        for (let i = 0; i < 40; i++) c.fillRect(Math.random() * w, Math.random() * w, 5, 5)
      }),
    [],
  )
  useEffect(() => {
    pattern.wrapS = pattern.wrapT = THREE.RepeatWrapping
    pattern.repeat.set(6, 8)
    return () => pattern.dispose()
  }, [pattern])

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, mid]}>
        <planeGeometry args={[halfWidth * 2, depth]} />
        <meshBasicMaterial map={pattern} toneMapped={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * halfWidth, height / 2, mid]} material={own.wall}>
          <boxGeometry args={[0.4, height, depth]} />
        </mesh>
      ))}
      {/* The street doors behind you, and the auditorium wall ahead. */}
      <mesh position={[0, height / 2, front]} material={own.wall}>
        <boxGeometry args={[halfWidth * 2, height, 0.4]} />
      </mesh>
      <mesh position={[0, height / 2, back]} material={own.wall}>
        <boxGeometry args={[halfWidth * 2, height, 0.4]} />
      </mesh>
      <mesh position={[0, height, mid]} rotation-x={Math.PI / 2} material={own.dark}>
        <planeGeometry args={[halfWidth * 2, depth]} />
      </mesh>
      {/* Lights down the ceiling. */}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[0, height - 0.12, back + 2 + i * (depth / 7)]} rotation-x={Math.PI / 2} material={own.lamp}>
          <planeGeometry args={[halfWidth * 1.3, 0.5]} />
        </mesh>
      ))}
      {/* Glass doors back out to the street. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 2.1, 1.7, front - 0.25]} material={own.glassDoor}>
          <boxGeometry args={[3.4, 3.2, 0.1]} />
        </mesh>
      ))}
    </>
  )
}

/** The box office and the snack counter, either side of the way in. */
function Counters({ own }: { own: Kit }) {
  const signs = useMemo(
    () =>
      ['TICKETS', 'SNACKS'].map((text) =>
        makeText(512, 128, (c) => {
          c.fillStyle = '#ffc83d'
          c.font = '800 72px Sora, system-ui, sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(text, 256, 70)
        }),
      ),
    [],
  )
  useEffect(() => () => signs.forEach((s) => s.dispose()), [signs])
  return (
    <>
      {[-1, 1].map((side, i) => (
        <group key={side} position={[side * (ROOM.halfWidth - 3.4), 0, 2]}>
          <mesh position={[0, 0.6, 0]} material={own.counter}>
            <boxGeometry args={[5.4, 1.2, 7]} />
          </mesh>
          <mesh position={[0, 1.24, 0]} material={own.gold}>
            <boxGeometry args={[5.5, 0.1, 7.1]} />
          </mesh>
          <sprite position={[-side * 2.9, 3.4, 0]} scale={[3.4, 0.85, 1]}>
            <spriteMaterial map={signs[i]} toneMapped={false} transparent depthWrite={false} />
          </sprite>
        </group>
      ))}
      {/* A queue rope by the tickets. */}
      {Array.from({ length: 4 }, (_, i) => (
        <mesh key={i} position={[-ROOM.halfWidth + 5.6, 0.5, 6.4 - i * 1.8]} material={own.rope}>
          <cylinderGeometry args={[0.06, 0.06, 1, 6]} />
        </mesh>
      ))}
    </>
  )
}

/** Poster cases down both walls, lit from inside. */
function Posters({ art, own }: { art: THREE.Texture | null; own: Kit }) {
  const spots = useMemo(() => {
    const rand = seeded('foyer-posters')
    const out: { x: number; z: number; rotY: number; tilt: number }[] = []
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) out.push({ x: side * (ROOM.halfWidth - 0.45), z: -2 - i * 4.2 - rand(), rotY: side > 0 ? -Math.PI / 2 : Math.PI / 2, tilt: 0 })
    return out
  }, [])
  return (
    <>
      {spots.map((p, i) => (
        <group key={i} position={[p.x, 2.5, p.z]} rotation-y={p.rotY}>
          <mesh material={own.gold}>
            <boxGeometry args={[2.5, 3.6, 0.12]} />
          </mesh>
          <mesh position={[0, 0, 0.09]}>
            <planeGeometry args={[2.1, 3.15]} />
            {art ? <meshBasicMaterial key="art" map={art} toneMapped={false} /> : <meshBasicMaterial key="plain" color="#8d63ff" toneMapped={false} />}
          </mesh>
        </group>
      ))}
    </>
  )
}

/** Walking the foyer, the same keys and drag as the street. */
function Walk({ onLeave }: { onLeave: () => void }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const at = useRef<[number, number]>([0, ROOM.front - 3])
  const look = useRef(Math.PI)
  const keys = useRef(new Set<string>())
  const bob = useRef(0)

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'q', 'e'].includes(k)) {
        keys.current.add(k)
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

  useEffect(() => {
    const el = gl.domElement
    let from: { x: number; id: number } | null = null
    const down = (e: PointerEvent) => (from = { x: e.clientX, id: e.pointerId })
    const move = (e: PointerEvent) => {
      if (!from || from.id !== e.pointerId) return
      look.current -= (e.clientX - from.x) * 0.005
      from.x = e.clientX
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

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const k = keys.current
    const pad = walker.get().pad
    const ahead = Math.max(-1, Math.min(1, (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + pad.y))
    const side = Math.max(-1, Math.min(1, (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0)))
    if (k.has('arrowleft') || k.has('q')) look.current += dt * 1.9
    if (k.has('arrowright') || k.has('e')) look.current -= dt * 1.9
    look.current -= walker.get().turn * dt * 2.2

    if (ahead || side) {
      const speed = PACE * dt
      const sin = Math.sin(look.current)
      const cos = Math.cos(look.current)
      const nx = at.current[0] + (-sin * ahead + cos * side) * speed
      const nz = at.current[1] + (-cos * ahead - sin * side) * speed
      // The walls, the counters and the way out.
      const room = 0.9
      at.current = [
        Math.max(-ROOM.halfWidth + room, Math.min(ROOM.halfWidth - room, nx)),
        Math.max(ROOM.back + room, Math.min(ROOM.front + 2.5, nz)),
      ]
      bob.current += speed
      // Back out through the street doors.
      if (at.current[1] > ROOM.front + 1.6) onLeave()
    }
    camera.position.set(at.current[0], EYE + Math.sin(bob.current * 1.7) * 0.045, at.current[1])
    camera.rotation.set(0, look.current, 0, 'YXZ')
  })
  return null
}

export default function FoyerWorld({ theatre, movie, still, desktop }: { theatre: Theatre | null; movie: Movie | null; still: boolean; desktop: boolean }) {
  const own = useKit()
  const camera = useThree((s) => s.camera)
  const watching = useStage((s) => s.watching)
  useCleanScene('#1a0c33')

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const was = { fov: cam.fov, near: cam.near, far: cam.far }
    cam.fov = 68
    cam.near = 0.25
    cam.far = 140
    cam.updateProjectionMatrix()
    return () => {
      Object.assign(cam, was)
      cam.updateProjectionMatrix()
    }
  }, [camera])

  const art = useArt(movie?.posterUrl ?? null)

  const name = useMemo(
    () =>
      theatre
        ? makeText(1024, 160, (c) => {
            c.fillStyle = '#ffc83d'
            c.font = '800 76px Sora, system-ui, sans-serif'
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillText(theatre.name.length > 24 ? `${theatre.name.slice(0, 23)}…` : theatre.name, 512, 84, 960)
          })
        : null,
    [theatre],
  )
  useEffect(() => () => name?.dispose(), [name])

  return (
    <>
      <Shell own={own} />
      <Counters own={own} />
      <Posters art={art} own={own} />
      {/* The trailer, over the doors into the auditorium. */}
      <BigScreen
        url={movie?.backdropUrl ?? null}
        size={[13, 6]}
        bend={0.6}
        melt={0.04}
        position={[0, 4.1, ROOM.back + 0.35]}
        clip={desktop ? movie?.screenClip : null}
        plays={() => !watching}
        still={still}
      />
      {/* The doors into the hall itself, under the screen. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 2.4, 1.6, ROOM.back + 0.3]} material={own.dark}>
          <boxGeometry args={[3.6, 3.2, 0.14]} />
        </mesh>
      ))}
      {name && (
        <sprite position={[0, 5.9, ROOM.front - 0.4]} scale={[8, 1.25, 1]}>
          <spriteMaterial map={name} toneMapped={false} transparent depthWrite={false} />
        </sprite>
      )}
      <Walk onLeave={() => stage.set({ inside: null, theatre: null })} />
      <Ready />
    </>
  )
}

/** The film's poster, for the cases on the walls. */
function useArt(url: string | null) {
  const [art, setArt] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!url) {
      setArt(null)
      return
    }
    let on = true
    let mine: THREE.Texture | null = null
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
