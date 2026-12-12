import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '../scene/cityFrame'
import { canvasTexture } from '../scene/signage'
import { mat4, useDisposeOnUnmount } from '../scene/utils'
import { Instances } from '../scene/world/Instances'
import { useAura } from '../store/useAuraStore'
import { holdNight } from '../store/useDayNight'
import { FILM_LENGTH, HALL_AT, INTRO_VIDEO, shotAt } from './film'
import { cine } from './live'

const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Runs the welcome film: moves the camera through its shots, lights the indoor ones, and keeps the city at night. */
export default function IntroDirector({ reducedMotion }: { reducedMotion: boolean }) {
  const playing = useAura((s) => s.phase === 'opening')
  const hall = useRef<THREE.Group>(null)

  useEffect(() => {
    if (!playing) return
    holdNight(true)
    // With less motion there is only the closing card, over a still view of the city.
    cine.time = reducedMotion || INTRO_VIDEO ? FILM_LENGTH : 0
    cine.on = true
    return () => {
      cine.on = false
      cine.hall = false
      cine.lamp = 0
      holdNight(false)
    }
  }, [playing, reducedMotion])

  // Before the camera rig reads it.
  useFrame((_, dt) => {
    if (hall.current) hall.current.visible = playing && cine.hall
    if (!playing || reducedMotion) return
    cine.time += Math.min(dt, 0.1)
    const { shot, k, index } = shotAt(cine.time)
    const e = index === 0 ? smooth(k) : mix(k, smooth(k), 0.55)
    for (let i = 0; i < 3; i++) {
      cine.pos[i] = mix(shot.from[i], shot.to[i], e)
      cine.look[i] = mix(shot.look[0][i], shot.look[1][i], e)
    }
    cine.fov = shot.fov ? mix(shot.fov[0], shot.fov[1], e) : 50
    cine.hall = Boolean(shot.hall)
    if (cine.time > FILM_LENGTH) {
      // Waiting for the visitor: keep circling slowly.
      const [x, , z] = shot.to
      const a = Math.atan2(x, z) + (cine.time - FILM_LENGTH) * 0.035
      const r = Math.hypot(x, z)
      cine.pos[0] = Math.sin(a) * r
      cine.pos[2] = Math.cos(a) * r
      cine.pos[1] = shot.to[1] + Math.min(52, (cine.time - FILM_LENGTH) * 3)
    }
    cine.lamp = shot.lamp ?? 0
    if (shot.hall) cine.lampAt = [HALL_AT[0], HALL_AT[1] + 7.5, HALL_AT[2] - 5]
    else cine.lampAt = [cine.pos[0], cine.pos[1] + 1.2, cine.pos[2]]
  }, -400)

  return (
    <group ref={hall} position={HALL_AT} visible={false}>
      <CinemaHall />
    </group>
  )
}

/** A small auditorium built only for the film: curved rows facing a glowing picture. */
function CinemaHall() {
  const own = useMemo(() => {
    const picture = canvasTexture(1024, 436, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#1b0a57')
      g.addColorStop(0.55, '#b8358f')
      g.addColorStop(1, '#ffb35c')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#ffe9b0'
      ctx.beginPath()
      ctx.arc(w * 0.5, h * 0.62, 86, 0, Math.PI * 2)
      ctx.fill()
      // A palace and its lake.
      ctx.fillStyle = '#2a0d45'
      ctx.fillRect(w * 0.28, h * 0.62, w * 0.44, h * 0.16)
      for (const [x, r] of [[0.5, 46], [0.38, 26], [0.62, 26], [0.3, 18], [0.7, 18]]) {
        ctx.beginPath()
        ctx.ellipse(w * x, h * 0.63, r, r * 1.35, 0, Math.PI, 0)
        ctx.fill()
        ctx.fillRect(w * x - 2, h * 0.63 - r * 1.7, 4, r)
      }
      ctx.fillStyle = 'rgba(42,13,69,0.75)'
      ctx.fillRect(0, h * 0.78, w, h * 0.22)
      ctx.fillStyle = 'rgba(255,210,150,0.5)'
      for (let k = 0; k < 14; k++) ctx.fillRect(w * 0.4 + ((k * 53) % 200), h * 0.8 + k * 5, 60 - k * 2, 2)
    })
    const seat = new THREE.BoxGeometry(0.62, 0.72, 0.2).translate(0, 0.78, 0.22)
    return {
      picture,
      screen: new THREE.MeshBasicMaterial({ map: picture, color: new THREE.Color(1.5, 1.5, 1.5) }),
      screenGeo: new THREE.CylinderGeometry(26, 26, 6.8, 40, 1, true, Math.PI - 0.31, 0.62).scale(-1, 1, 1).translate(0, 0, 26),
      seat,
      base: new THREE.BoxGeometry(0.66, 0.24, 0.66).translate(0, 0.42, -0.06),
      cloth: new THREE.MeshStandardMaterial({ color: '#a82c50', roughness: 0.8, emissive: '#5c1030', emissiveIntensity: 0.35 }),
      step: new THREE.MeshStandardMaterial({ color: '#3a2450', roughness: 0.95, emissive: '#24103c', emissiveIntensity: 0.35 }),
      box: new THREE.BoxGeometry(1, 1, 1),
      led: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.5) }),
    }
  }, [])
  useDisposeOnUnmount(own)
  const data = useMemo(() => {
    const seats: THREE.Matrix4[] = []
    const steps: THREE.Matrix4[] = []
    const strips: THREE.Matrix4[] = []
    for (let r = 0; r < 11; r++) {
      const z = -5 + r * 1.75
      const y = r * 0.42
      steps.push(mat4([0, y / 2 - 0.2, z + 0.4], 0, [26, y + 0.4, 1.75]))
      for (const s of [-1, 1]) strips.push(mat4([s * 1.05, y + 0.03, z - 0.44], 0, [0.9, 0.05, 0.05]))
      for (let k = -15; k <= 15; k++) {
        if (Math.abs(k) < 2) continue
        const x = k * 0.78
        // Rows curve gently round the screen.
        seats.push(mat4([x, y, z - x * x * 0.012], -x * 0.02))
      }
    }
    return { seats, steps, strips }
  }, [])
  return (
    <>
      <mesh geometry={own.screenGeo} material={own.screen} position={[0, 5, -16]} />
      <Instances geometry={own.seat} material={own.cloth} matrices={data.seats} shadows={false} />
      <Instances geometry={own.base} material={own.cloth} matrices={data.seats} shadows={false} />
      <Instances geometry={own.box} material={own.step} matrices={data.steps} shadows={false} />
      <Instances geometry={own.box} material={own.led} matrices={data.strips} shadows={false} />
      <mesh position={[0, -0.3, -8]} scale={[34, 0.1, 30]} geometry={own.box} material={own.step} />
      <mesh position={[0, 11, 2]} scale={[34, 0.2, 46]} geometry={own.box} material={own.step} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 13.5, 5, 2]} scale={[0.4, 12, 46]} geometry={own.box} material={own.step} />
          {[-10, -4, 2, 8].map((z) => (
            <mesh key={z} position={[s * 13.2, 5.6, z]} scale={[0.1, 4.6, 0.12]} geometry={own.box} material={own.led} />
          ))}
        </group>
      ))}
      <mesh position={[0, 5, -16.6]} scale={[34, 14, 0.3]} geometry={own.box} material={own.step} />
    </>
  )
}
