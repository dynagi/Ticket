import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { cityLive, useFrame } from '../scene/cityFrame'
import gsap from 'gsap'
import * as THREE from 'three'
import { navigateTo } from '../app/navigator'
import { inSight, isOpen } from '../city/buildings'
import { AERIAL, CITY } from '../city/plan'
import { CATEGORIES, FLAGSHIP, getCategory, shopLocalToWorld, shopPose } from '../data/categories'
import { doorLive } from '../cinema/doorLive'
import { cinemaSound } from '../cinema/lobby/sound'
import { cine } from '../intro/live'
import { auraStore, useAura, walkKeys, type AuraState, type NavCommand } from '../store/useAuraStore'
import { allNodes, doorId, getNode, insideId, navLive, neighbours, shortestPath, START } from './graph'

const EYE = 1.7
const WALK_SPEED = 5.5
const UP = new THREE.Vector3(0, 1, 0)
/** Look slightly down inside a shop, so products on the floor and the back wall are both in view. */
const SHOP_PITCH = -0.14
/** Look up at the cinema's sign from across the street. */
const CINEMA_PITCH = 0.2

/** A point over the city and the camera's offset from it, turned and scaled by the visitor. */
const OVERVIEW = {
  wide: { target: new THREE.Vector3(...AERIAL.wide.target), offset: new THREE.Vector3(...AERIAL.wide.offset) },
  portrait: { target: new THREE.Vector3(...AERIAL.portrait.target), offset: new THREE.Vector3(...AERIAL.portrait.offset) },
}
const FOV = 50
const ZOOM = { min: 0.42, max: 1.3 }
/** However far in you zoom, the view stays above the rooftops. */
const CEILING = 86
/** From the air you land this far from the shop and walk the rest, so the way there is seen. */
const APPROACH = 46
const STROLL = { speed: 5.2, fast: 11, turn: 1.7 }
/** At a shop's door within this distance, in metres. */
const AT_DOOR = 8
const INTRO_POS = new THREE.Vector3(120, 190, 360)
const INTRO_TARGET = new THREE.Vector3(0, 10, -40)

/** Camera yaw that looks along (dx, dz). Yaw 0 looks towards -z (north). */
const yawToward = (dx: number, dz: number) => Math.atan2(-dx, -dz)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const lerpAngle = (a: number, b: number, k: number) => a + wrap(b - a) * k

const set = (p: Partial<AuraState>) => auraStore.set(p)

function lookQuat(from: THREE.Vector3, to: THREE.Vector3) {
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, UP))
}
function yawPitchQuat(yaw: number, pitch: number) {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
}

/**
 * Drives the camera. Two ways of seeing the city:
 *  - overview: an aerial view that drifts gently; drag to turn and tilt it, scroll or pinch to zoom;
 *  - walk: eye height on the streets, drag to look around, walk freely or along the waypoint graph.
 * While the welcome film plays, its director holds the camera instead.
 * Commands arrive through the store (see NavCommand) and play as GSAP tweens.
 */
export default function CameraRig({ reducedMotion }: { reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const phase = useAura((s) => s.phase)
  const command = useAura((s) => s.command)

  const rig = useRef({
    pos: INTRO_POS.clone(),
    quat: lookQuat(INTRO_POS, INTRO_TARGET),
    yaw: 0,
    pitch: 0,
    orbit: 0,
    tilt: 0,
    zoom: 1,
    /** Where the zoom and lens are heading; the real ones ease after them. */
    zoomTo: 1,
    fov: FOV,
    fovTo: FOV,
    speed: 0,
    spin: 0,
    stride: 0,
    drift: 0,
    bob: 0,
    /** 'overview': pose comes from the overview orbit; 'look': from yaw/pitch; 'tween': set by a running tween; 'cine': by the film. */
    control: 'tween' as 'overview' | 'look' | 'tween' | 'cine',
    portrait: false,
  })
  const tween = useRef<gsap.core.Tween | gsap.core.Timeline | null>(null)
  const run = useRef(0)
  const reduced = useRef(reducedMotion)
  reduced.current = reducedMotion

  // ------------------------------------------------------------------ Moves

  const overviewPose = (orbit: number, tilt = 0, zoom = 1) => {
    const o = rig.current.portrait ? OVERVIEW.portrait : OVERVIEW.wide
    const flat = Math.hypot(o.offset.x, o.offset.z)
    const reach = o.offset.length() * zoom
    const rise = THREE.MathUtils.clamp(Math.atan2(o.offset.y, flat) + tilt, 0.3, 1.45)
    const heading = Math.atan2(o.offset.x, o.offset.z) + orbit
    const pos = new THREE.Vector3(Math.sin(heading) * Math.cos(rise), Math.sin(rise), Math.cos(heading) * Math.cos(rise)).multiplyScalar(reach).add(o.target)
    pos.y = Math.max(pos.y, CEILING)
    return { pos, quat: lookQuat(pos, o.target) }
  }

  const kill = () => {
    tween.current?.kill()
    tween.current = null
  }

  /** Straight flight with a height profile: 'late' stays high then drops, 'early' climbs first. */
  const fly = (toPos: THREE.Vector3, toQuat: THREE.Quaternion, duration: number, height: 'late' | 'early' | 'even') =>
    new Promise<void>((resolve) => {
      kill()
      const r = rig.current
      r.control = 'tween'
      const fromPos = r.pos.clone()
      const fromQuat = r.quat.clone()
      if (reduced.current) {
        r.pos.copy(toPos)
        r.quat.copy(toQuat)
        resolve()
        return
      }
      const p = { t: 0 }
      tween.current = gsap.to(p, {
        t: 1,
        duration,
        ease: 'power2.inOut',
        onUpdate: () => {
          const e = p.t
          const h = height === 'late' ? e * e : height === 'early' ? 1 - (1 - e) * (1 - e) : e
          r.pos.set(
            fromPos.x + (toPos.x - fromPos.x) * e,
            fromPos.y + (toPos.y - fromPos.y) * h,
            fromPos.z + (toPos.z - fromPos.z) * e,
          )
          r.quat.slerpQuaternions(fromQuat, toQuat, e)
        },
        onComplete: resolve,
      })
    })

  /** Walk through a list of nodes along a smooth curve, facing the way we walk, then turn to finalYaw. */
  const walk = (
    ids: string[],
    { finalYaw, finalPitch = -0.03, faceTravel = true, to }: { finalYaw?: number; finalPitch?: number; faceTravel?: boolean; to?: { x: number; z: number } | null } = {},
  ) =>
    new Promise<void>((resolve) => {
      kill()
      const r = rig.current
      r.control = 'look'
      const pts = [r.pos.clone()]
      for (const id of ids) {
        const n = getNode(id)
        const v = new THREE.Vector3(n.x, n.y ?? EYE, n.z)
        if (v.distanceTo(pts[pts.length - 1]) > 0.3) pts.push(v)
      }
      if (to) pts.push(new THREE.Vector3(to.x, EYE, to.z))
      const finish = () => {
        r.bob = 0
        if (finalYaw === undefined || reduced.current) {
          if (finalYaw !== undefined) r.yaw = finalYaw
          r.pitch = finalPitch
          resolve()
          return
        }
        tween.current = gsap.to(r, { yaw: r.yaw + wrap(finalYaw - r.yaw), pitch: finalPitch, duration: 0.6, ease: 'sine.inOut', onComplete: resolve })
      }
      if (pts.length < 2) {
        finish()
        return
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5)
      if (reduced.current) {
        r.pos.copy(pts[pts.length - 1])
        const t = curve.getTangentAt(1)
        if (faceTravel) r.yaw = yawToward(t.x, t.z)
        finish()
        return
      }
      const length = curve.getLength()
      // A stroll for short hops; long ways go by at a jog.
      const duration = length < 45 ? Math.max(0.7, length / WALK_SPEED) : 5 + length / 14
      const p = { u: 0 }
      const tmp = new THREE.Vector3()
      tween.current = gsap.to(p, {
        u: 1,
        duration,
        ease: length > 8 ? 'sine.inOut' : 'power1.inOut',
        onUpdate: () => {
          curve.getPointAt(p.u, tmp)
          r.pos.copy(tmp)
          r.bob = Math.sin(p.u * length * 1.8) * (length < 45 ? 0.035 : 0.02)
          const remaining = (1 - p.u) * length
          let want = r.yaw
          if (finalYaw !== undefined && remaining < 2.5) want = finalYaw
          else if (faceTravel) {
            const t = curve.getTangentAt(Math.min(1, p.u + 2.5 / Math.max(length, 2.5)))
            want = yawToward(t.x, t.z)
          }
          r.yaw = lerpAngle(r.yaw, want, 0.09)
          r.pitch += (-0.03 - r.pitch) * 0.05
        },
        onComplete: finish,
      })
    })

  /** Fly down from the air to stand on a node. */
  const descend = (nodeId: string, yaw?: number) => {
    const n = getNode(nodeId)
    const lookYaw = yaw ?? (Math.hypot(n.x, n.z) > 1 ? yawToward(-n.x, -n.z) : 0)
    const pos = new THREE.Vector3(n.x, EYE, n.z)
    return fly(pos, yawPitchQuat(lookYaw, -0.03), 2.8, 'late').then(() => {
      const r = rig.current
      r.yaw = lookYaw
      r.pitch = -0.03
      r.control = 'look'
    })
  }

  /** Where the walker is now, as a graph node: the nearest one with no wall in between. */
  const startNode = () => {
    const { atNode } = auraStore.get()
    const { x, z } = rig.current.pos
    const far = (n: { x: number; z: number }) => Math.hypot(n.x - x, n.z - z)
    if (atNode && far(getNode(atNode)) < 1.5) return atNode
    const near = allNodes().filter((n) => !n.inside).sort((a, b) => far(a) - far(b)).slice(0, 8)
    return (near.find((n) => inSight(x, z, n.x, n.z)) ?? near[0]).id
  }

  /** Path from here to a node; skips the first node if we've already walked past it. */
  const route = (to: string) => {
    const path = shortestPath(startNode(), to)
    const r = rig.current
    if (path.length >= 2) {
      const a = getNode(path[0])
      const b = getNode(path[1])
      if (Math.hypot(b.x - r.pos.x, b.z - r.pos.z) < Math.hypot(b.x - a.x, b.z - a.z)) path.shift()
    }
    return path
  }

  /** Draws the way on the ground and on the maps while it is being walked. */
  const showRoute = (path: string[]) => {
    const { pos } = rig.current
    const pts = path.map((id): [number, number] => [getNode(id).x, getNode(id).z])
    if (auraStore.get().mode === 'walk') pts.unshift([pos.x, pos.z])
    set({ route: pts.length > 1 ? pts : null })
  }

  /** From the air: comes down a little way off, facing along the pavement, and returns the rest of the walk. */
  const landNear = async (to: string) => {
    const path = shortestPath(START, to)
    let left = 0
    let i = path.length - 1
    while (i > 0 && left < APPROACH) {
      const a = getNode(path[i])
      const b = getNode(path[i - 1])
      left += Math.hypot(a.x - b.x, a.z - b.z)
      i--
    }
    const rest = path.slice(i)
    showRoute(rest)
    const a = getNode(rest[0])
    const b = getNode(rest[1] ?? rest[0])
    await descend(rest[0], yawToward(b.x - a.x, b.z - a.z))
    return rest
  }

  const standAtCinema = () => {
    kill()
    // The doors slide shut behind whoever has just come out.
    gsap.killTweensOf(doorLive)
    doorLive.open = reduced.current ? 0 : 1
    doorLive.light = 0
    if (doorLive.open) gsap.to(doorLive, { open: 0, duration: 1.8, delay: 1.4, ease: 'power2.inOut' })
    const r = rig.current
    const n = getNode(doorId('movies'))
    r.pos.set(n.x, EYE, n.z)
    r.yaw = shopPose(getCategory('movies')).rotationY
    r.pitch = CINEMA_PITCH
    r.bob = 0
    r.fov = r.fovTo = FOV
    r.control = 'look'
  }

  const settleOverview = () => {
    const r = rig.current
    r.control = 'overview'
    if (reduced.current) return
    tween.current = gsap.to(r, { drift: 1, duration: 2.5, ease: 'sine.inOut' })
  }

  // ------------------------------------------------------------------ Commands

  const execute = async (cmd: NavCommand | { type: 'intro' }) => {
    const id = ++run.current
    const alive = () => run.current === id
    const r = rig.current
    const state = auraStore.get()
    const inAir = state.mode === 'overview'
    if (cmd.type !== 'turn') r.drift = 0
    r.speed = r.spin = 0
    if (cmd.type !== 'turn' && cmd.type !== 'step') set({ route: null })

    switch (cmd.type) {
      case 'intro': {
        if (state.startAtCinema) {
          standAtCinema()
          set({ phase: 'idle', mode: 'walk', atNode: doorId('movies'), startAtCinema: false })
          return
        }
        r.orbit = r.tilt = 0
        r.zoom = r.zoomTo = 1
        r.fovTo = FOV
        const pose = overviewPose(0)
        await fly(pose.pos, pose.quat, 3.4, 'even')
        if (!alive()) return
        settleOverview()
        set({ phase: 'idle' })
        return
      }
      case 'goto': {
        set({ phase: 'moving', mode: 'walk', selected: null })
        if (inAir) await descend(cmd.node)
        else {
          const path = route(cmd.node)
          showRoute(path)
          await walk(path)
        }
        if (!alive()) return
        set({ phase: 'idle', atNode: cmd.node, route: null })
        return
      }
      case 'walkTo': {
        // Follow the pavements to the nearest waypoint, then step across to the spot itself.
        const near = allNodes().filter((n) => !n.inside).sort((a, b) => Math.hypot(a.x - cmd.x, a.z - cmd.z) - Math.hypot(b.x - cmd.x, b.z - cmd.z))[0]
        if (inAir) {
          set({ phase: 'moving', mode: 'walk', selected: null })
          await descend(near.id)
          if (!alive()) return
          set({ phase: 'idle', atNode: near.id })
          return
        }
        const open = isOpen(cmd.x, cmd.z, 0.8)
        const straight = open && Math.hypot(cmd.x - r.pos.x, cmd.z - r.pos.z) < 28 && inSight(r.pos.x, r.pos.z, cmd.x, cmd.z)
        const path = straight ? [] : route(near.id)
        const spot = open && (straight || inSight(near.x, near.z, cmd.x, cmd.z)) ? { x: cmd.x, z: cmd.z } : null
        set({ phase: 'moving', mode: 'walk', selected: null })
        showRoute(path)
        await walk(path, { to: spot })
        if (!alive()) return
        set({ phase: 'idle', atNode: spot ? null : near.id, route: null })
        return
      }
      case 'enter': {
        const c = getCategory(cmd.id)
        const finalYaw = shopPose(c).rotationY
        const isCinema = c.id === 'movies'
        const to = isCinema ? doorId(c.id) : insideId(c.id)
        set({ phase: 'moving', mode: 'walk' })
        let path: string[]
        if (inAir) {
          // The mode was the overview when this started, so the way begins where we land.
          path = await landNear(to)
          if (!alive()) return
        } else {
          path = route(to)
          showRoute(path)
        }
        await walk(path, { finalYaw, finalPitch: isCinema ? CINEMA_PITCH : SHOP_PITCH })
        if (!alive()) return
        set({ phase: isCinema ? 'idle' : 'focused', atNode: to, route: null })
        return
      }
      case 'enterCinema': {
        const c = getCategory('movies')
        const spot = (y: number, z: number) => new THREE.Vector3(...shopLocalToWorld(c, [0, y, FLAGSHIP.front + z]))
        set({ phase: 'moving', curtainDark: true })
        kill()
        r.control = 'look'
        cinemaSound.doors()
        if (!reduced.current) {
          // Eyes on the doors, lights up, doors open, then in along the passage until the dark of the hall takes over.
          const face = shopPose(c).rotationY
          const start = { pos: r.pos.clone(), yaw: r.yaw, pitch: r.pitch, fov: r.fov }
          const settle = spot(1.95, 8.4)
          const way = new THREE.CatmullRomCurve3([settle, spot(2.0, 3), spot(2.05, -4), spot(2.1, -9.6)])
          const p = { focus: 0, go: 0 }
          const show = () => {
            if (p.go > 0) way.getPointAt(p.go, r.pos)
            else r.pos.lerpVectors(start.pos, settle, p.focus)
            r.yaw = lerpAngle(start.yaw, face, p.focus)
            r.pitch = start.pitch + (0.07 - start.pitch) * p.focus - 0.05 * p.go
            r.fov = r.fovTo = start.fov + (43 - start.fov) * p.focus + 22 * p.go
          }
          doorLive.open = doorLive.light = 0
          const line = gsap.timeline({ onUpdate: show })
          line
            .to(p, { focus: 1, duration: 1.5, ease: 'sine.inOut' }, 0)
            .to(doorLive, { light: 1, duration: 1.5, ease: 'sine.inOut' }, 0.15)
            .to(doorLive, { open: 1, duration: 1.5, ease: 'power2.inOut' }, 1.05)
            .to(p, { go: 1, duration: 2.5, ease: 'power2.in' }, 1.6)
            .call(() => set({ curtain: true }), undefined, 3.55)
          tween.current = line
          // In a hurry? A click or a key plays the rest faster.
          const hurry = () => void line.timeScale(3.2)
          const ready = window.setTimeout(() => {
            window.addEventListener('pointerdown', hurry)
            window.addEventListener('keydown', hurry)
          }, 250)
          await new Promise<void>((resolve) => {
            line.eventCallback('onComplete', resolve)
            // Something else took the camera: nothing more to wait for.
            line.eventCallback('onInterrupt', resolve)
          })
          window.clearTimeout(ready)
          window.removeEventListener('pointerdown', hurry)
          window.removeEventListener('keydown', hurry)
          if (!alive()) {
            doorLive.open = doorLive.light = 0
            return
          }
        }
        set({ curtain: true })
        navigateTo('/cinema')
        return
      }
      case 'atCinemaDoor': {
        standAtCinema()
        set({ phase: 'idle', mode: 'walk', selected: null, atNode: doorId('movies') })
        return
      }
      case 'exit': {
        const { selected, atNode } = state
        if (!selected) return
        if (atNode === insideId(selected)) {
          set({ phase: 'moving' })
          // Step out and face the street.
          await walk([doorId(selected)], { finalYaw: shopPose(getCategory(selected)).rotationY + Math.PI })
          if (!alive()) return
          set({ atNode: doorId(selected) })
        }
        set({ phase: 'idle', selected: null })
        return
      }
      case 'overview': {
        if (inAir && state.phase === 'idle') return
        set({ phase: 'moving', mode: 'overview', selected: null })
        r.orbit = r.tilt = 0
        r.zoom = r.zoomTo = 1
        r.fovTo = FOV
        const pose = overviewPose(0)
        await fly(pose.pos, pose.quat, 2.6, 'early')
        if (!alive()) return
        settleOverview()
        set({ phase: 'idle', atNode: null })
        return
      }
      case 'turn': {
        if (reduced.current) r.yaw += cmd.delta
        else gsap.to(r, { yaw: r.yaw + cmd.delta, duration: 0.4, ease: 'sine.inOut' })
        return
      }
      case 'step': {
        const from = startNode()
        const here = getNode(from)
        const fx = -Math.sin(r.yaw) * cmd.dir
        const fz = -Math.cos(r.yaw) * cmd.dir
        let best: string | null = null
        let bestDot = 0.45
        for (const n of neighbours(from)) {
          if (n.inside) continue
          const dx = n.x - here.x
          const dz = n.z - here.z
          const d = Math.hypot(dx, dz) || 1
          const dot = (dx * fx + dz * fz) / d
          if (dot > bestDot) {
            bestDot = dot
            best = n.id
          }
        }
        if (!best) return
        set({ phase: 'moving' })
        await walk([from, best], { faceTravel: cmd.dir === 1 })
        if (!alive()) return
        set({ phase: 'idle', atNode: best })
        return
      }
    }
  }

  useEffect(() => {
    if (phase !== 'opening') return
    run.current++
    kill()
    const r = rig.current
    r.drift = r.bob = 0
    if (reduced.current) {
      const pose = overviewPose(0)
      r.pos.copy(pose.pos)
      r.quat.copy(pose.quat)
      r.control = 'tween'
    } else r.control = 'cine'
    return () => {
      r.control = 'tween'
      cine.on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === 'opening'])

  useEffect(() => {
    if (phase === 'intro') void execute({ type: 'intro' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === 'intro'])

  const lastSeq = useRef(0)
  useEffect(() => {
    if (!command || command.seq === lastSeq.current) return
    lastSeq.current = command.seq
    void execute(command.cmd)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command])

  useEffect(() => () => kill(), [])

  // ------------------------------------------------------------------ Drag to look / orbit

  useEffect(() => {
    const el = gl.domElement
    el.style.touchAction = 'none'
    const fingers = new Map<number, { x: number; y: number }>()
    const zoomBy = (k: number) => {
      const r = rig.current
      const s = auraStore.get()
      if (s.phase !== 'idle') return
      if (s.mode === 'overview') r.zoomTo = THREE.MathUtils.clamp(r.zoomTo * k, ZOOM.min, ZOOM.max)
      else r.fovTo = THREE.MathUtils.clamp(r.fovTo * k, 24, 58)
    }
    const onDown = (e: PointerEvent) => {
      if (cityLive.paused) return
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
    const onMove = (e: PointerEvent) => {
      const at = fingers.get(e.pointerId)
      if (!at) return
      const dx = e.clientX - at.x
      const dy = e.clientY - at.y
      if (fingers.size === 2) {
        const [other] = [...fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p)
        const before = Math.hypot(at.x - other.x, at.y - other.y)
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
        if (before > 10 && after > 10) zoomBy(before / after)
        at.x = e.clientX
        at.y = e.clientY
        return
      }
      at.x = e.clientX
      at.y = e.clientY
      const r = rig.current
      const s = auraStore.get()
      const k = e.pointerType === 'touch' ? 1.5 : 1
      if (s.mode === 'walk' && s.phase === 'idle') {
        const lens = r.fov / FOV
        r.yaw += dx * 0.0045 * k * lens
        r.pitch = THREE.MathUtils.clamp(r.pitch + dy * 0.0035 * k * lens, -0.7, 1.1)
        el.style.cursor = 'grabbing'
      } else if (s.mode === 'overview' && s.phase === 'idle' && r.control === 'overview') {
        r.orbit -= dx * 0.0035 * k
        r.tilt = THREE.MathUtils.clamp(r.tilt + dy * 0.0022 * k, -0.16, 0.95)
        el.style.cursor = 'grabbing'
      }
    }
    const onUp = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      if (el.style.cursor === 'grabbing') el.style.cursor = ''
    }
    const onWheel = (e: WheelEvent) => {
      if (cityLive.paused) return
      e.preventDefault()
      zoomBy(Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0011))
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [gl])

  // ------------------------------------------------------------------ Walking freely

  /** One step of free walking: slides along walls, and stops at the edge of the city. */
  const stroll = (dt: number) => {
    const r = rig.current
    const ease = 1 - Math.exp(-dt * 9)
    const top = walkKeys.fast ? STROLL.fast : STROLL.speed
    r.speed += (walkKeys.forward * top - r.speed) * ease
    r.spin += (walkKeys.turn * STROLL.turn - r.spin) * ease
    r.yaw += r.spin * dt
    if (Math.abs(r.speed) < 0.05) {
      r.bob *= 1 - ease
      return
    }
    const go = r.speed * dt
    const nx = r.pos.x - Math.sin(r.yaw) * go
    const nz = r.pos.z - Math.cos(r.yaw) * go
    const free = (x: number, z: number) =>
      x > CITY.minX + 2 && x < CITY.maxX - 2 && z > CITY.minZ + 2 && z < CITY.maxZ - 2 && Math.hypot(x, z) > 4.2 && isOpen(x, z, 0.6)
    if (free(nx, nz)) r.pos.set(nx, EYE, nz)
    else if (free(nx, r.pos.z)) r.pos.x = nx
    else if (free(r.pos.x, nz)) r.pos.z = nz
    else r.speed = 0
    r.pos.y = EYE
    r.stride += Math.abs(go)
    r.bob = reduced.current ? 0 : Math.sin(r.stride * 1.8) * 0.03
  }

  const doors = useRef(CATEGORIES.filter((c) => c.id !== 'movies').map((c) => ({ id: c.id, x: getNode(doorId(c.id)).x, z: getNode(doorId(c.id)).z })))
  const nextLook = useRef(0)
  /** A few times a second: which shop's door are we at, and what is this place called? */
  const lookAround = (time: number) => {
    if (time < nextLook.current) return
    nextLook.current = time + 0.2
    const s = auraStore.get()
    const { x, z } = rig.current.pos
    const near = s.mode === 'walk' && s.phase === 'idle' ? (doors.current.find((d) => Math.hypot(d.x - x, d.z - z) < AT_DOOR)?.id ?? null) : null
    const p: Partial<AuraState> = {}
    if (near !== s.nearShop) p.nearShop = near
    if (s.mode === 'walk' && s.phase === 'idle' && Math.abs(rig.current.speed) > 0.1) {
      const node = startNode()
      if (node !== s.atNode) p.atNode = node
    }
    if (Object.keys(p).length) set(p)
  }

  // ------------------------------------------------------------------ Per frame

  const tmp = useRef({ dir: new THREE.Vector3(), look: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ') })
  useFrame(({ clock, pointer, size }, delta) => {
    const r = rig.current
    const t = clock.elapsedTime
    const dt = Math.min(delta, 0.05)
    const s = auraStore.get()
    r.portrait = size.width / size.height < 0.9

    const ease = 1 - Math.exp(-dt * 7)
    r.zoom += (r.zoomTo - r.zoom) * ease
    r.fov += (r.fovTo - r.fov) * ease
    if (r.control === 'look' && s.phase === 'idle' && s.mode === 'walk') stroll(dt)
    lookAround(t)

    let fov = r.fov
    if (r.control === 'cine') {
      fov = cine.fov
      r.fov = fov
      r.pos.set(...cine.pos)
      r.quat.copy(lookQuat(r.pos, tmp.current.look.set(...cine.look)))
    } else if (r.control === 'overview') {
      const pose = overviewPose(r.orbit, r.tilt, r.zoom)
      r.pos.copy(pose.pos)
      r.quat.copy(pose.quat)
    } else if (r.control === 'look') {
      r.quat.setFromEuler(tmp.current.e.set(r.pitch, r.yaw, 0, 'YXZ'))
    }

    const d = reducedMotion ? 0 : r.drift
    camera.position.set(
      r.pos.x + (Math.sin(t * 0.06) * 3 + pointer.x * 1.5) * d,
      r.pos.y + (Math.sin(t * 0.09) * 1 + pointer.y * 0.8) * d + (reducedMotion ? 0 : r.bob),
      r.pos.z + Math.cos(t * 0.05) * 2 * d,
    )
    camera.quaternion.copy(r.quat)
    const lens = camera as THREE.PerspectiveCamera
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov = fov
      lens.updateProjectionMatrix()
    }

    // Share where we are with the minimap, shadows and fog.
    const dir = tmp.current.dir.set(0, 0, -1).applyQuaternion(camera.quaternion)
    navLive.x = camera.position.x
    navLive.z = camera.position.z
    navLive.yaw = Math.atan2(-dir.x, -dir.z)
    navLive.street = camera.position.y < 8
    if (navLive.street || dir.y > -0.05) {
      const flat = Math.hypot(dir.x, dir.z) || 1
      navLive.focusX = camera.position.x + (dir.x / flat) * 14
      navLive.focusZ = camera.position.z + (dir.z / flat) * 14
    } else {
      const k = Math.min(-camera.position.y / dir.y, 200)
      navLive.focusX = camera.position.x + dir.x * k
      navLive.focusZ = camera.position.z + dir.z * k
    }
  })

  return null
}
