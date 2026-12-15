import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { runClips } from '../clips'
import { Motes, Ready, useCleanScene } from '../world/parts'
import { acts, stage } from '../world/stage'
import GrandHall from './GrandHall'
import { gallery, useGallery } from './gallery'
import { mainView, viewOf, ZONES } from './zones'
import { hall, useHall } from './hall'
import Launch from './Launch'
import TrailerWalls from './TrailerWalls'
import Posters from './Posters'

const EYE = 1.9
/** Where the visitor stands, and how far they can wander. */
const HOME = 2.1
const ROOM = { x: 4.5, zMin: -3, zMax: 8 }

/** Look by dragging, walk with W A S D, turn the posters with the wheel or a flick. Glides in from the doorway on the first visit. */
function LobbyCamera({ reducedMotion, tier }: { reducedMotion: boolean; tier: DeviceTier }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const rig = useRef({ x: 0, y: 0, z: HOME, yaw: 0, pitch: 0.06, vx: 0, vz: 0, wide: 0, free: false, push: 0, picked: 0, px: 0, py: 0 })
  const idle = useRef(0)
  const keys = useRef(new Set<string>())
  const tall = size.width < size.height

  useLayoutEffect(() => {
    const before = { fov: camera.fov, near: camera.near, far: camera.far }
    camera.near = 0.1
    camera.far = 90
    return () => {
      Object.assign(camera, before)
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
    }
  }, [camera])

  useEffect(() => {
    const r = rig.current
    if (hall.introDone || reducedMotion) {
      r.free = true
      return
    }
    // In from the dark: eyes on the vault first, then down to the hall.
    const tween = gsap
      .timeline({ onComplete: () => void (r.free = true) })
      .fromTo(r, { z: 14.5, y: 1.1 }, { z: HOME, y: 0, duration: 4.4, ease: 'power2.inOut' }, 0)
      .fromTo(r, { pitch: 0.4 }, { pitch: 0.06, duration: 3.6, ease: 'sine.inOut' }, 0.7)
      .fromTo(r, { wide: 16 }, { wide: 0, duration: 4.2, ease: 'sine.inOut' }, 0)
    return () => {
      tween.kill()
    }
  }, [reducedMotion])

  // Visiting a trailer wall: walk over and face it; back to the middle of the hall after.
  const zone = useGallery((s) => s.zone)
  const away = useRef(false)
  useEffect(() => {
    const r = rig.current
    const found = ZONES.find((z) => z.id === zone)
    const wall = Boolean(zone)
    if (!wall && !away.current) return
    const goal = found ? viewOf(found, tall) : zone === 'main' ? mainView(tall) : { x: 0, z: HOME, y: 0, yaw: 0, pitch: 0.06 }
    away.current = wall
    r.free = false
    r.vx = r.vz = 0
    idle.current = 0
    // Turn the shorter way round.
    const yaw = r.yaw + Math.atan2(Math.sin(goal.yaw - r.yaw), Math.cos(goal.yaw - r.yaw))
    const to = { x: goal.x, z: goal.z, y: wall ? goal.y - EYE : 0, yaw, pitch: goal.pitch }
    if (reducedMotion) {
      Object.assign(r, to)
      r.free = !wall
      return
    }
    const tween = gsap.to(r, { ...to, duration: 1.7, ease: 'power2.inOut', onComplete: () => void (r.free = !wall) })
    return () => void tween.kill()
  }, [zone, tall, reducedMotion])

  useEffect(() => {
    const el = gl.domElement
    el.style.touchAction = 'none'
    let held: { x: number; y: number; x0: number; at: number } | null = null
    let turned = 0
    const down = (e: PointerEvent) => {
      held = { x: e.clientX, y: e.clientY, x0: e.clientX, at: e.timeStamp }
      idle.current = 0
    }
    const move = (e: PointerEvent) => {
      if (!held) return
      const k = e.pointerType === 'touch' ? 0.8 : 1
      const r = rig.current
      r.yaw += (e.clientX - held.x) * 0.0035 * k
      r.pitch = THREE.MathUtils.clamp(r.pitch + (e.clientY - held.y) * 0.0028 * k, -0.5, 0.9)
      held.x = e.clientX
      held.y = e.clientY
      idle.current = 0
    }
    const up = (e: PointerEvent) => {
      if (!held) return
      const by = held.x0 - e.clientX
      // A quick flick turns the posters instead of the head.
      if (e.pointerType === 'touch' && e.timeStamp - held.at < 420 && Math.abs(by) > 44) {
        gsap.to(rig.current, { yaw: 0, duration: 0.5 })
        acts.turn(Math.sign(by))
      }
      held = null
    }
    const wheel = (e: WheelEvent) => {
      const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      if (Math.abs(by) < 8 || e.timeStamp - turned < 800 || e.ctrlKey) return
      turned = e.timeStamp
      acts.turn(Math.sign(by))
    }
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (e.type === 'keyup') return void keys.current.delete(key)
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      if ((e.target as HTMLElement).closest?.('input, select, textarea')) return
      if (['w', 'a', 's', 'd'].includes(key)) {
        keys.current.add(key)
        idle.current = 0
        e.preventDefault()
      }
    }
    const clear = () => keys.current.clear()
    el.addEventListener('pointerdown', down)
    el.addEventListener('wheel', wheel, { passive: true })
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', clear)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('wheel', wheel)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', clear)
      document.body.style.cursor = ''
    }
  }, [gl])

  useFrame(({ clock, pointer }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const r = rig.current
    const k = keys.current
    if (r.free) {
      const ahead = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0)
      const right = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0)
      const sin = Math.sin(r.yaw)
      const cos = Math.cos(r.yaw)
      const ease = Math.min(1, dt * 8)
      r.vx += ((-sin * ahead + cos * right) * 3.2 - r.vx) * ease
      r.vz += ((-cos * ahead - sin * right) * 3.2 - r.vz) * ease
      r.x = THREE.MathUtils.clamp(r.x + r.vx * dt, -ROOM.x, ROOM.x)
      r.z = THREE.MathUtils.clamp(r.z + r.vz * dt, ROOM.zMin, ROOM.zMax)
    }
    const t = reducedMotion ? 0 : clock.elapsedTime
    const { picked, over } = hall.get()
    // Left alone for a while, the camera eases back to its place and sways there.
    if (r.free && !reducedMotion && !over && !document.querySelector('dialog[open]')) {
      idle.current += dt
      const calm = THREE.MathUtils.smoothstep(idle.current, 6, 10)
      if (calm > 0) {
        const phase = (idle.current - 6) * 0.17
        r.z += (HOME + 0.8 * (1 - Math.cos(phase)) - r.z) * dt * 0.5 * calm
        r.x += (Math.sin(phase * 1.3) * 1.5 - r.x) * dt * 0.5 * calm
        r.yaw += (Math.sin(phase * 1.3) * 0.16 - r.yaw) * dt * 0.5 * calm
        r.pitch += (0.06 + Math.sin(phase * 0.9) * 0.035 - r.pitch) * dt * 0.5 * calm
      }
    }
    // Leaving without a film: hurry down the hall. With one, the poster comes to you instead.
    r.push += ((stage.get().leaving && !picked && !reducedMotion ? 1 : 0) - r.push) * Math.min(1, dt * 3)
    r.picked += ((picked && !reducedMotion ? 1 : 0) - r.picked) * Math.min(1, dt * 2.6)
    const lean = reducedMotion || tier !== 'desktop' ? 0 : 1
    r.px += (pointer.x * lean - r.px) * Math.min(1, dt * 3)
    r.py += (pointer.y * lean - r.py) * Math.min(1, dt * 3)
    camera.position.set(r.x * (1 - r.push) + r.px * 0.4, EYE + r.y + r.py * 0.18 + Math.sin(t * 0.8) * 0.025 + r.push * 0.6, r.z - r.push * 8 - r.picked * 0.8)
    camera.rotation.set(r.pitch + r.py * 0.03 + Math.sin(t * 0.35) * 0.006, r.yaw - r.px * 0.06 + Math.sin(t * 0.27) * 0.01, -r.px * 0.008, 'YXZ')
    // Upright screens need a wider lens to see the posters at the sides.
    camera.fov = (tall ? 70 : 56) + r.wide + r.push * 14 - r.picked * 9
    // The picture sits a little high, leaving room for the panel below.
    const down = (tall ? 0.09 : 0.05) * (1 - r.picked)
    camera.setViewOffset(size.width, size.height, 0, size.height * down, size.width, size.height)
    // Over the gallery the walls play too, a few at a time.
    runClips(clock.elapsedTime, gallery.get().on ? (tier === 'desktop' ? 3 : tier === 'tablet' ? 2 : 1) : 1)
  }, -10)
  return null
}

/** The cinema's lobby: a glass-vaulted hall where the films' posters fly. */
export default function LobbyWorld({ tier, reducedMotion }: { tier: DeviceTier; reducedMotion: boolean }) {
  const any = useHall((s) => s.films.length > 0)
  const showing = useGallery((s) => s.on)
  useCleanScene('#0b0520')
  const desktop = tier === 'desktop'
  return (
    <>
      <LobbyCamera reducedMotion={reducedMotion} tier={tier} />
      <GrandHall still={reducedMotion} desktop={desktop} />
      <Motes count={desktop ? 190 : 60} spread={[20, 9, 34]} color="#ffe9b8" size={0.8} still={reducedMotion} />
      <Posters still={reducedMotion} />
      {showing && <Launch still={reducedMotion} tier={tier} />}
      {showing && <TrailerWalls still={reducedMotion} tier={tier} />}
      {any && <Ready />}
    </>
  )
}
