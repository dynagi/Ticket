import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { cityLive, useFrame } from '../scene/cityFrame'
import gsap from 'gsap'
import * as THREE from 'three'
import { navigateTo } from '../app/navigator'
import { FLAGSHIP, getCategory, shopLocalToWorld, shopPose, streetFrame } from '../data/categories'
import { auraStore, useAura, type AuraState, type NavCommand } from '../store/useAuraStore'
import { doorId, getNode, insideId, nearestNode, navLive, neighbours, shortestPath } from './graph'

const EYE = 1.7
const WALK_SPEED = 5.5
const UP = new THREE.Vector3(0, 1, 0)
/** Look slightly down inside a shop, so products on the floor and the back wall are both in view. */
const SHOP_PITCH = -0.14
/** Look up at the cinema's sign from across the street. */
const CINEMA_PITCH = 0.25

/** Aerial overview: a point over the city and the camera's offset from it (rotated by the user's orbit). Aimed high enough to show the skyline. */
const OVERVIEW = {
  wide: { target: new THREE.Vector3(-30, 20, -18), offset: new THREE.Vector3(40, 50, 126) },
  portrait: { target: new THREE.Vector3(0, 4, -4), offset: new THREE.Vector3(0, 125, 172) },
}
const INTRO_POS = new THREE.Vector3(110, 140, 260)
const INTRO_TARGET = new THREE.Vector3(0, 20, -40)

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
 * Drives the camera. Two ways of seeing the bazaar:
 *  - overview: an aerial view that drifts gently and can be dragged round 360°;
 *  - walk: eye height on the streets, drag to look around, and walk along the waypoint graph.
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
    drift: 0,
    bob: 0,
    /** 'overview': pose comes from the overview orbit; 'look': from yaw/pitch; 'tween': set by a running tween. */
    control: 'tween' as 'overview' | 'look' | 'tween',
    portrait: false,
  })
  const tween = useRef<gsap.core.Tween | gsap.core.Timeline | null>(null)
  const run = useRef(0)
  const reduced = useRef(reducedMotion)
  reduced.current = reducedMotion

  // ------------------------------------------------------------------ Moves

  const overviewPose = (orbit: number) => {
    const o = rig.current.portrait ? OVERVIEW.portrait : OVERVIEW.wide
    const pos = o.offset.clone().applyAxisAngle(UP, orbit).add(o.target)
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
    { finalYaw, finalPitch = -0.03, faceTravel = true }: { finalYaw?: number; finalPitch?: number; faceTravel?: boolean } = {},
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
      const duration = THREE.MathUtils.clamp(length / WALK_SPEED, 0.7, 18)
      const p = { u: 0 }
      const tmp = new THREE.Vector3()
      tween.current = gsap.to(p, {
        u: 1,
        duration,
        ease: length > 8 ? 'sine.inOut' : 'power1.inOut',
        onUpdate: () => {
          curve.getPointAt(p.u, tmp)
          r.pos.copy(tmp)
          r.bob = Math.sin(p.u * length * 1.8) * 0.035
          const remaining = (1 - p.u) * length
          let want = r.yaw
          if (finalYaw !== undefined && remaining < 2.5) want = finalYaw
          else if (faceTravel) {
            const t = curve.getTangentAt(Math.min(1, p.u + 0.03))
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

  /** Where the walker is now, as a graph node. */
  const startNode = () => {
    const { atNode } = auraStore.get()
    const r = rig.current
    if (atNode) {
      const n = getNode(atNode)
      if (Math.hypot(n.x - r.pos.x, n.z - r.pos.z) < 1.5) return atNode
    }
    return nearestNode(r.pos.x, r.pos.z).id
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

  const standAtCinema = () => {
    kill()
    const r = rig.current
    const n = getNode(doorId('movies'))
    r.pos.set(n.x, EYE, n.z)
    r.yaw = shopPose(getCategory('movies')).rotationY
    r.pitch = CINEMA_PITCH
    r.bob = 0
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

    switch (cmd.type) {
      case 'intro': {
        if (state.startAtCinema) {
          standAtCinema()
          set({ phase: 'idle', mode: 'walk', atNode: doorId('movies'), startAtCinema: false })
          return
        }
        const pose = overviewPose(0)
        await fly(pose.pos, pose.quat, 3.8, 'even')
        if (!alive()) return
        settleOverview()
        set({ phase: 'idle' })
        return
      }
      case 'goto': {
        set({ phase: 'moving', mode: 'walk', selected: null })
        if (inAir) await descend(cmd.node)
        else await walk(route(cmd.node))
        if (!alive()) return
        set({ phase: 'idle', atNode: cmd.node })
        return
      }
      case 'enter': {
        const c = getCategory(cmd.id)
        const finalYaw = shopPose(c).rotationY
        set({ phase: 'moving', mode: 'walk' })
        if (c.id === 'movies') {
          if (inAir) await descend(doorId(c.id), finalYaw)
          if (!alive()) return
          await walk(inAir ? [doorId(c.id)] : route(doorId(c.id)), { finalYaw, finalPitch: CINEMA_PITCH })
          if (!alive()) return
          set({ phase: 'idle', atNode: doorId(c.id) })
          return
        }
        if (inAir) {
          await descend(doorId(c.id), finalYaw)
          if (!alive()) return
          await walk([insideId(c.id)], { finalYaw, finalPitch: SHOP_PITCH })
        } else {
          await walk(route(insideId(c.id)), { finalYaw, finalPitch: SHOP_PITCH })
        }
        if (!alive()) return
        set({ phase: 'focused', atNode: insideId(c.id) })
        return
      }
      case 'enterCinema': {
        const c = getCategory('movies')
        set({ phase: 'moving' })
        kill()
        r.control = 'look'
        if (!reduced.current) {
          const inFront = new THREE.Vector3(...shopLocalToWorld(c, [0, 2.1, FLAGSHIP.front + 2.4]))
          const through = new THREE.Vector3(...shopLocalToWorld(c, [0, 2.2, FLAGSHIP.front + 0.3]))
          const curve = new THREE.CatmullRomCurve3([r.pos.clone(), inFront, through])
          const { yaw, pitch } = r
          const p = { u: 0 }
          await new Promise<void>((resolve) => {
            tween.current = gsap.to(p, {
              u: 1,
              duration: 1.9,
              ease: 'power2.in',
              onUpdate: () => {
                curve.getPointAt(p.u, r.pos)
                const k = Math.min(1, p.u * 2.5)
                r.yaw = lerpAngle(yaw, shopPose(c).rotationY, k)
                r.pitch = pitch + (0.04 - pitch) * k
                if (p.u > 0.6 && !auraStore.get().curtain) set({ curtain: true })
              },
              onComplete: resolve,
            })
          })
          if (!alive()) return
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
          // Step out and face down the street, back towards the chowk.
          const { dir } = streetFrame(getCategory(selected).street)
          await walk([doorId(selected)], { finalYaw: yawToward(-dir[0], -dir[1]) })
          if (!alive()) return
          set({ atNode: doorId(selected) })
        }
        set({ phase: 'idle', selected: null })
        return
      }
      case 'overview': {
        if (inAir && state.phase === 'idle') return
        set({ phase: 'moving', mode: 'overview', selected: null })
        r.orbit = 0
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
    let down = false
    let lx = 0
    let ly = 0
    const onDown = (e: PointerEvent) => {
      if (cityLive.paused) return
      down = true
      lx = e.clientX
      ly = e.clientY
    }
    const onMove = (e: PointerEvent) => {
      if (!down) return
      const dx = e.clientX - lx
      const dy = e.clientY - ly
      lx = e.clientX
      ly = e.clientY
      const r = rig.current
      const s = auraStore.get()
      const k = e.pointerType === 'touch' ? 1.5 : 1
      if (s.mode === 'walk' && s.phase === 'idle') {
        r.yaw += dx * 0.0045 * k
        r.pitch = THREE.MathUtils.clamp(r.pitch + dy * 0.0035 * k, -0.7, 0.55)
        el.style.cursor = 'grabbing'
      } else if (s.mode === 'overview' && s.phase === 'idle' && r.control === 'overview') {
        r.orbit -= dx * 0.0035 * k
        el.style.cursor = 'grabbing'
      }
    }
    const onUp = () => {
      down = false
      if (el.style.cursor === 'grabbing') el.style.cursor = ''
    }
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [gl])

  // ------------------------------------------------------------------ Per frame

  const tmp = useRef({ dir: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ') })
  useFrame(({ clock, pointer, size }) => {
    const r = rig.current
    const t = clock.elapsedTime
    r.portrait = size.width / size.height < 0.9

    if (r.control === 'overview') {
      const pose = overviewPose(r.orbit)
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
