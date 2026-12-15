// Walking the concourse. The keyboard, the thumb pad and the drag of a finger all move the same
// person; finishing a counter hands the walk over to the terminal, which carries you to the next.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { air } from '../store'
import type { Step } from '../journey'
import { deskNear, obstacles, routeTo, standAt, deskFor, walk } from './terminal'

/** Eye height, in metres. */
const EYES = 1.68
const PACE = 4.4
const RUN = 8.2

export default function Walker({ still }: { still: boolean }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const here = useRef({ x: air.get().x, z: air.get().z })
  const look = useRef(air.get().angle)
  const keys = useRef(new Set<string>())
  const bob = useRef(0)
  const boxes = useRef(obstacles())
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

  // Dragging anywhere on the picture turns you, so a touchscreen can look around.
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

    // A counter has asked for the visitor: lay a route and start walking it.
    if (state.walkingTo && guided.current?.to !== state.walkingTo) {
      const points = routeTo(here.current.x, here.current.z, state.walkingTo)
      if (points.length > 1) {
        const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z))
        guided.current = { points, legs, total: legs.reduce((n, l) => n + l, 0), gone: 0, to: state.walkingTo }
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
      const facing = g.gone > g.total - 2.5 && desk ? standAt(desk).angle : Math.atan2(b.x - a.x, b.z - a.z) + Math.PI
      let turn = ((facing - look.current + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
      look.current += turn * Math.min(1, dt * 5)
      bob.current += dt * 9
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
        bob.current += dt * (k.has('shift') ? 13 : 9)
      }
    }

    camera.position.set(here.current.x, EYES + Math.sin(bob.current) * 0.035, here.current.z)
    camera.quaternion.setFromEuler(new THREE.Euler(0, look.current, 0, 'YXZ'))
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 62) {
      camera.fov = 62
      camera.updateProjectionMatrix()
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

  return null
}

/** Send the visitor to a counter, walking. */
export const walkTo = (step: Step) => air.set({ walkingTo: step })
