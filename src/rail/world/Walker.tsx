// Walking the station, seen over the traveller's shoulder — the same figure and the same controls
// as the airport. W A S D or the arrows walk, Q and E or a drag turn, Shift runs. Finishing a step
// hands the walk to the station, which carries you to the next place; the platforms are long, so
// the guided walk speeds up to cover a long one in a few seconds.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { AirMats } from '../../air/world/mats'
import { Traveller, type TravellerHandle } from '../../air/world/traveller'
import { fitFov } from '../../air/world/lens'
import type { Step } from '../journey'
import { rail } from '../store'
import { AT_PLACE, chaseShot, CLOSE, WIDE, type Boom } from './kit'
import { obstacles, placeNear, routeLength, routeTo, spotFor, walk } from './station'

const PACE = 4.4
const RUN = 9.5
/** No guided walk takes much longer than this, however far the coach is. */
const LONGEST = 6

export default function Walker({ still, mats }: { still: boolean; mats: AirMats }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const here = useRef({ x: rail.get().x, z: rail.get().z })
  const look = useRef(rail.get().angle)
  const keys = useRef(new Set<string>())
  const stride = useRef(0)
  const bob = useRef(0)
  const boxes = useRef(obstacles())
  const figure = useRef<TravellerHandle>(null)
  const shoulder = useRef(CLOSE.back)
  const boom = useRef<Boom>({ ...(rail.get().step === 'forecourt' ? WIDE : CLOSE) })
  const eye = useMemo(() => new THREE.Vector3(), [])
  const aim = useMemo(() => new THREE.Vector3(), [])
  const aimed = useRef(new THREE.Vector3())
  const first = useRef(true)
  const guided = useRef<{ points: { x: number; z: number }[]; legs: number[]; total: number; gone: number; speed: number; to: Step } | null>(null)
  const told = useRef(0)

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
    const down = (e: PointerEvent) => void (from = { x: e.clientX, id: e.pointerId })
    const move = (e: PointerEvent) => {
      if (!from || from.id !== e.pointerId) return
      look.current -= (e.clientX - from.x) * 0.005
      from.x = e.clientX
    }
    const up = () => void (from = null)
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
    const state = rail.get()
    let moving = 0

    if (state.walkingTo && guided.current?.to !== state.walkingTo) {
      const points = routeTo(here.current, state.walkingTo, state)
      if (points.length > 1) {
        const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z))
        const total = routeLength(points)
        guided.current = { points, legs, total, gone: still ? total : 0, speed: Math.max(9, total / LONGEST), to: state.walkingTo }
      } else {
        rail.set({ walkingTo: null, step: state.walkingTo })
      }
    }

    if (guided.current) {
      const g = guided.current
      g.gone = Math.min(g.total, g.gone + dt * g.speed)
      let want = g.gone
      let i = 0
      while (i < g.legs.length - 1 && want > g.legs[i]) { want -= g.legs[i]; i++ }
      const k = g.legs[i] ? Math.min(1, want / g.legs[i]) : 1
      const a = g.points[i]
      const b = g.points[i + 1]
      here.current = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
      const spot = spotFor(g.to, state)
      const facing = g.gone > g.total - 2.5 && spot ? spot.angle : Math.atan2(b.x - a.x, b.z - a.z)
      const turn = ((((facing - look.current + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
      look.current += turn * Math.min(1, dt * 6)
      moving = g.gone < g.total ? Math.min(1.6, g.speed / 9) : 0
      if (g.gone >= g.total) {
        rail.set({ walkingTo: null, step: g.to })
        guided.current = null
      }
    } else {
      const k = keys.current
      const pad = state.pad
      const ahead = Math.max(-1, Math.min(1, (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + pad.y))
      const side = Math.max(-1, Math.min(1, (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + pad.x))
      const spin = (k.has('arrowleft') || k.has('q') ? 1 : 0) - (k.has('arrowright') || k.has('e') ? 1 : 0) + state.turn
      look.current += spin * dt * 1.7
      const speed = (k.has('shift') ? RUN : PACE) * dt
      if (ahead || side) {
        const dx = (Math.sin(look.current) * ahead + Math.sin(look.current - Math.PI / 2) * side) * speed
        const dz = (Math.cos(look.current) * ahead + Math.cos(look.current - Math.PI / 2) * side) * speed
        here.current = walk(here.current.x, here.current.z, dx, dz, boxes.current)
        moving = k.has('shift') ? 1.45 : 1
      }
    }

    stride.current += dt * moving * 7.2
    bob.current += dt * moving * 9
    const body = figure.current?.group
    if (body) {
      body.position.set(here.current.x, Math.abs(Math.sin(bob.current)) * 0.03, here.current.z)
      body.rotation.y = look.current
      body.visible = shoulder.current > 1.6
    }
    figure.current?.stride(stride.current, moving)

    // Out in the forecourt the camera stands well back to take in the façade; once through the
    // door it closes in over the shoulder. The boom eases between the two.
    const framed = !state.walkingTo && !moving && state.at === state.step ? AT_PLACE[state.step] : undefined
    const want = state.step === 'forecourt' && !state.walkingTo && here.current.z > 24 ? WIDE : framed ?? CLOSE
    const ease = still ? 1 : 1 - Math.exp(-2.2 * raw)
    const b = boom.current
    b.back += (want.back - b.back) * ease
    b.up += (want.up - b.up) * ease
    b.aim += (want.aim - b.aim) * ease
    b.ahead += (want.ahead - b.ahead) * ease
    b.side = (b.side ?? 0) + ((want.side ?? 0) - (b.side ?? 0)) * ease
    const shot = chaseShot(here.current.x, here.current.z, look.current, b, boxes.current)
    shoulder.current = shot.reach
    eye.set(...shot.pos)
    aim.set(...shot.aim)
    if (first.current) {
      camera.position.copy(eye)
      aimed.current.copy(aim)
      first.current = false
    }
    const follow = still ? 1 : 1 - Math.exp(-7 * raw)
    camera.position.lerp(eye, follow)
    aimed.current.lerp(aim, follow)
    camera.lookAt(aimed.current)
    if (camera instanceof THREE.PerspectiveCamera) {
      const lens = fitFov(58, camera.aspect)
      if (Math.abs(camera.fov - lens) > 0.01) {
        camera.fov = lens
        camera.updateProjectionMatrix()
      }
    }

    told.current += dt
    if (told.current > 0.12) {
      told.current = 0
      const at = placeNear(here.current.x, here.current.z, state)
      const s = rail.get()
      if (s.at !== at || Math.hypot(s.x - here.current.x, s.z - here.current.z) > 0.3) {
        rail.set({ x: here.current.x, z: here.current.z, angle: look.current, at })
      }
    }
  })

  return <Traveller ref={figure} mats={mats} />
}

/** Send the visitor somewhere in the station, walking. */
export const walkTo = (step: Step) => rail.set({ walkingTo: step })
