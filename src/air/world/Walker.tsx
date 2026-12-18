// Walking the concourse, seen over the traveller's shoulder. The keyboard, the thumb pad and the
// drag of a finger all move the same person; finishing a counter hands the walk over to the
// terminal, which carries you to the next.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { air } from '../store'
import type { Step } from '../journey'
import { deskNear, obstacles, routeTo, standAt, deskFor, walk } from './terminal'
import { BOOM, chaseShot } from './chase'
import type { AirMats } from './mats'
import { Traveller, type TravellerHandle } from './traveller'
import { fitFov } from './lens'

const PACE = 4.4
const RUN = 8.2

export default function Walker({ still, mats }: { still: boolean; mats: AirMats }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const here = useRef({ x: air.get().x, z: air.get().z })
  const look = useRef(air.get().angle)
  const keys = useRef(new Set<string>())
  const bob = useRef(0)
  const stride = useRef(0)
  const boxes = useRef(obstacles())
  const figure = useRef<TravellerHandle>(null)
  const shoulder = useRef(BOOM.back)
  const eye = useMemo(() => new THREE.Vector3(), [])
  const aim = useMemo(() => new THREE.Vector3(), [])
  const guided = useRef<{ points: { x: number; z: number }[]; legs: number[]; total: number; gone: number; to: Step } | null>(null)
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

  // Dragging anywhere on the picture swings the camera round the traveller.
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
    const state = air.get()
    let moving = 0

    // A counter has asked for the visitor: lay a route and start walking it.
    if (state.walkingTo && guided.current?.to !== state.walkingTo) {
      const points = routeTo(here.current.x, here.current.z, state.walkingTo)
      if (points.length > 1) {
        const legList = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z))
        guided.current = { points, legs: legList, total: legList.reduce((n, l) => n + l, 0), gone: 0, to: state.walkingTo }
        // With reduced motion the walk is skipped: you are simply there.
        if (still) guided.current.gone = guided.current.total
      } else {
        air.set({ walkingTo: null, step: state.walkingTo })
      }
    }

    if (guided.current) {
      const g = guided.current
      g.gone = Math.min(g.total, g.gone + dt * 9)
      let want = g.gone
      let i = 0
      while (i < g.legs.length - 1 && want > g.legs[i]) { want -= g.legs[i]; i++ }
      const k = g.legs[i] ? Math.min(1, want / g.legs[i]) : 1
      const a = g.points[i]
      const b = g.points[i + 1]
      here.current = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
      // Face the way you are walking, then turn to the desk as you arrive.
      const desk = deskFor(g.to)
      const facing = g.gone > g.total - 2.5 && desk ? standAt(desk).angle : Math.atan2(b.x - a.x, b.z - a.z)
      const turn = ((facing - look.current + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
      look.current += turn * Math.min(1, dt * 5)
      moving = g.gone < g.total ? 1 : 0
      if (g.gone >= g.total) {
        air.set({ walkingTo: null, step: g.to })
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
        const dx = (Math.sin(look.current) * ahead + Math.sin(look.current + Math.PI / 2) * side) * speed
        const dz = (Math.cos(look.current) * ahead + Math.cos(look.current + Math.PI / 2) * side) * speed
        here.current = walk(here.current.x, here.current.z, dx, dz, boxes.current)
        moving = k.has('shift') ? 1.45 : 1
      }
    }

    // The traveller stands where the walk has got to, facing the way they are going.
    stride.current += dt * moving * 7.2
    bob.current += dt * moving * 9
    const body = figure.current?.group
    if (body) {
      body.position.set(here.current.x, Math.abs(Math.sin(bob.current)) * 0.03, here.current.z)
      body.rotation.y = look.current
      // Pressed into a corner the camera ends up inside the traveller: hide them rather than show
      // the inside of a head.
      body.visible = shoulder.current > 1.6
    }
    figure.current?.stride(stride.current, moving)

    // The camera rides behind them, pulling in close rather than through a wall or a counter.
    const shot = chaseShot(here.current.x, here.current.z, look.current, boxes.current)
    shoulder.current = shot.reach
    eye.set(...shot.pos)
    // Eased, so the view settles behind a turn instead of snapping round with it. Worked out from
    // the real time since the last frame rather than a clamped step, so a slow machine's camera
    // still keeps up with the traveller instead of trailing further behind every frame.
    camera.position.lerp(eye, still ? 1 : 1 - Math.exp(-7 * raw))
    aim.set(...shot.aim)
    camera.lookAt(aim)
    if (camera instanceof THREE.PerspectiveCamera) {
      const lens = fitFov(58, camera.aspect)
      if (Math.abs(camera.fov - lens) > 0.01) {
        camera.fov = lens
        camera.updateProjectionMatrix()
      }
    }

    // The store only hears about the walk a few times a second: it is for the map and the prompt,
    // not for the picture.
    told.current += dt
    if (told.current > 0.12) {
      told.current = 0
      const at = deskNear(here.current.x, here.current.z)
      const s = air.get()
      if (s.at !== at || Math.hypot(s.x - here.current.x, s.z - here.current.z) > 0.3) {
        air.set({ x: here.current.x, z: here.current.z, angle: look.current, at })
      }
    }
  })

  // The traveller you are following, drawn by the shared figure.
  return <Traveller ref={figure} mats={mats} />
}

/** Send the visitor to a counter, walking. */
export const walkTo = (step: Step) => air.set({ walkingTo: step })
