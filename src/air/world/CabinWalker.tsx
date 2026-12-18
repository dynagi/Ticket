// Walking the aisle of your own aircraft. The same controls as the concourse, in a much tighter
// space: the aisle, the two galleys, and whatever seat you happen to be standing beside.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { air, takeSeat, useAir } from '../store'
import type { CabinPlan } from '../data/cabin'
import { aislesOf, cabinChase, cabinDoor, seatBeside, walkCabin } from './cabinWalk'
import type { AirMats } from './mats'
import { Traveller, type TravellerHandle } from './traveller'
import { fitFov } from './lens'

const PACE = 1.9

export default function CabinWalker({ plan, mats, still }: { plan: CabinPlan; mats: AirMats; still: boolean }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const walking = useAir((s) => s.cabinView === 'walk')
  const aisles = useMemo(() => aislesOf(plan), [plan])
  const door = useMemo(() => cabinDoor(plan), [plan])
  const here = useRef({ x: door.x, z: door.z })
  const look = useRef(door.angle)
  const keys = useRef(new Set<string>())
  const stride = useRef(0)
  const bob = useRef(0)
  const figure = useRef<TravellerHandle>(null)
  const eye = useMemo(() => new THREE.Vector3(), [])
  const aim = useMemo(() => new THREE.Vector3(), [])
  const told = useRef(0)

  // Each time you step aboard, you start at the forward door again.
  useEffect(() => {
    if (!walking) return
    here.current = { x: door.x, z: door.z }
    look.current = door.angle
  }, [walking, door])

  useEffect(() => {
    if (!walking) return
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'q', 'e'].includes(k)) {
        keys.current.add(k)
        if (e.key.startsWith('Arrow')) e.preventDefault()
      }
      // Sitting down in the seat you are standing beside.
      if (k === ' ' || k === 'enter') {
        const seat = seatBeside(plan, here.current.x, here.current.z)
        if (seat) takeSeat(seat.id, seat.rupees, seat.klass)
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
      keys.current.clear()
    }
  }, [walking, plan])

  // Dragging turns you, as in the terminal.
  useEffect(() => {
    if (!walking) return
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
  }, [walking, gl])

  useFrame((_, raw) => {
    if (!walking) return
    const dt = Math.min(raw, 0.05)
    const state = air.get()
    const k = keys.current
    const pad = state.pad
    const ahead = Math.max(-1, Math.min(1, (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + pad.y))
    const side = Math.max(-1, Math.min(1, (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + pad.x))
    const spin = (k.has('arrowleft') || k.has('q') ? 1 : 0) - (k.has('arrowright') || k.has('e') ? 1 : 0) + state.turn
    look.current += spin * dt * 1.7
    let moving = 0
    if (ahead || side) {
      const speed = PACE * dt
      const dx = (Math.sin(look.current) * ahead + Math.sin(look.current + Math.PI / 2) * side) * speed
      const dz = (Math.cos(look.current) * ahead + Math.cos(look.current + Math.PI / 2) * side) * speed
      here.current = walkCabin(plan, here.current.x, here.current.z, dx, dz, aisles)
      moving = 1
    }
    stride.current += dt * moving * 6.4
    bob.current += dt * moving * 8

    const body = figure.current?.group
    if (body) {
      body.position.set(here.current.x, Math.abs(Math.sin(bob.current)) * 0.025, here.current.z)
      body.rotation.y = look.current
    }
    figure.current?.stride(stride.current, moving)

    const shot = cabinChase(plan, here.current.x, here.current.z, look.current)
    eye.set(...shot.pos)
    camera.position.lerp(eye, still ? 1 : 1 - Math.exp(-8 * raw))
    aim.set(...shot.aim)
    camera.lookAt(aim)
    if (camera instanceof THREE.PerspectiveCamera) {
      const lens = fitFov(64, camera.aspect)
      if (Math.abs(camera.fov - lens) > 0.01) {
        camera.fov = lens
        camera.updateProjectionMatrix()
      }
    }

    // The panel hears which seat you are beside, a few times a second.
    told.current += dt
    if (told.current > 0.15) {
      told.current = 0
      const seat = seatBeside(plan, here.current.x, here.current.z)
      const now = air.get()
      if (now.beside !== (seat?.id ?? null)) air.set({ beside: seat?.id ?? null, over: seat?.id ?? null })
    }
  })

  if (!walking) return null
  return <Traveller ref={figure} mats={mats} bag={false} />
}
