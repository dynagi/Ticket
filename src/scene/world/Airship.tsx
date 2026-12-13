import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { cine } from '../../intro/live'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { block, join, painted } from '../paint'
import { canvasTexture } from '../signage'
import { useDisposeOnUnmount } from '../utils'

/** Where it goes: a slow ring round the middle of the city, above the towers. */
const airshipAt = (time: number): [number, number, number, number] => {
  const a = time * 0.018 + 2.2
  return [Math.sin(a) * 118, 104 + Math.sin(time * 0.21) * 2, Math.cos(a) * 96 - 20, a]
}
const PANELS = 14

/** The AURA airship, with a screen down each side. */
export default function Airship({ reducedMotion }: { reducedMotion: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const own = useMemo(() => {
    const profile: [number, number][] = [[0, -15], [0.9, -14.6], [2.2, -12.6], [3.5, -9], [4.3, -4.5], [4.6, 0], [4.45, 4.5], [3.8, 8.6], [2.7, 11.8], [1.4, 13.7], [0, 14.4]]
    const hull = new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(26), PANELS * 2).rotateX(Math.PI / 2).toNonIndexed()
    const body = painted(hull, '#f2f5fa')
    // Saffron nose and tail.
    const p = body.attributes.position
    const c = body.attributes.color
    const tone = new THREE.Color()
    for (let i = 0; i < p.count; i += 3) {
      const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
      tone.set(z > 11.4 || z < -11.2 ? '#f2a22c' : '#f2f5fa')
      for (let k = 0; k < 3; k++) tone.toArray(c.array, (i + k) * 3)
    }
    const fin = () => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-13.6, 1), new THREE.Vector2(-8, 3), new THREE.Vector2(-10.6, 7), new THREE.Vector2(-14.4, 7)]), { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }).translate(0, 0, -0.15).rotateY(-Math.PI / 2)
    const picture = canvasTexture(1024, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0)
      g.addColorStop(0, '#12205a')
      g.addColorStop(0.5, '#5a2fb0')
      g.addColorStop(1, '#0f6f78')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#fff'
      ctx.font = '800 138px Sora, system-ui, sans-serif'
      ctx.fillText('AURA', w / 2, 100)
      ctx.fillStyle = '#ffc869'
      ctx.font = '600 46px Sora, system-ui, sans-serif'
      ctx.fillText('One City. Endless Experiences.', w / 2, 204)
    })
    // Two curved screens that follow the hull.
    const side = (s: number) => {
      const g = new THREE.CylinderGeometry(4.72, 4.72, 12.4, 10, 1, true, (s > 0 ? Math.PI / 2 : -Math.PI / 2) - 0.42, 0.84)
      const at = g.attributes.position
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 - (s * at.getY(i)) / 12.4, 0.5 - Math.atan2(at.getZ(i), Math.abs(at.getX(i))) / 0.84)
      return g.rotateX(Math.PI / 2)
    }
    return {
      body: join([
        body,
        ...[0, 1, 2, 3].map((k) => painted(fin().rotateZ(Math.PI / 4 + (k * Math.PI) / 2), k % 2 ? '#25b5a5' : '#f2a22c')),
        block([1.9, 1.5, 5.6], [0, -5.2, 1.4], '#e3e8ef'),
        block([1.96, 0.6, 4.8], [0, -5, 1.5], '#1a2533'),
        ...[1, -1].flatMap((s) => [
          painted(new THREE.CylinderGeometry(0.42, 0.34, 1.6, 12).rotateX(Math.PI / 2).translate(s * 2.1, -5, -0.6), '#39414d'),
          block([1.2, 0.12, 0.4], [s * 1.4, -5, -0.6], '#39414d'),
        ]),
      ]),
      left: side(-1),
      right: side(1),
      picture,
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }),
      screen: new THREE.MeshBasicMaterial({ map: picture }),
    }
  }, [])
  useDisposeOnUnmount(own)
  useFrame(({ clock }) => {
    // In the film it crosses in front of the camera; otherwise it keeps to its ring.
    const [x, y, z, a] = cine.on ? [74 - cine.time * 7, 106, 118, Math.PI] : airshipAt(reducedMotion ? 0 : clock.elapsedTime)
    if (!ref.current) return
    ref.current.position.set(x, y, z)
    ref.current.rotation.y = a + Math.PI / 2
    own.screen.color.setScalar(0.9 + dayLive.glow * 0.45)
  })
  return (
    <group ref={ref} scale={1.5}>
      <mesh geometry={own.body} material={own.paint} raycast={() => undefined} />
      <mesh geometry={own.left} material={own.screen} raycast={() => undefined} />
      <mesh geometry={own.right} material={own.screen} raycast={() => undefined} />
    </group>
  )
}
