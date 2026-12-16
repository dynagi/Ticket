// The 4DX room, driven by the trailer's clock while you are seated: the motion bases heave,
// roll and pitch; wall fans blow wind through the room; rain falls from the ceiling bars; fog
// rolls across the front; strobes flash for lightning; bubbles drift from the front corners;
// water and air jets fire from the seat in front. Everything follows the film's own clock: a
// real video's time, or the drawn trailer's. Cues and scenes come from the effects track (the
// film's own, or the reference's by default). With reduced motion everything is gentler
// and there are no flashes; flashes can also be turned off on their own.
//
// Nothing here sets React state per frame: positions go straight into buffers, and the HUD's
// lights are toggled in the DOM every few frames.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { canvasTexture, disposeTree } from '../lib/textures'
import { useTheatreStore } from '../store/theatreStore'
import { crossed, NO_EFFECTS, trackLevels, trackOf, type FourDXLevels, type FourDXProgramme } from './fourdxTimeline'

/** Rain streaks and bubbles, in high and low quality. */
const RAIN = { high: 900, low: 400 }
const WIND = 500
const BUBBLES = { high: 160, low: 90 }

interface Bubble {
  x: number
  y: number
  z: number
  r: number
  vx: number
  vy: number
  vz: number
  ph: number
}

export default function FourDX({ programme }: { programme?: FourDXProgramme }) {
  const track = useMemo(() => trackOf(programme), [programme])
  const { director, quality } = useRuntime()
  const store = useTheatreStore()
  const { cfg } = director
  const { roomX: X, roomHeight: RH, backZ: ZB, screen: SCR } = cfg

  const built = useMemo(() => {
    const group = new THREE.Group()
    const steel = new THREE.MeshStandardMaterial({ color: '#8a8f99', roughness: 0.35, metalness: 0.8 })
    const black = new THREE.MeshStandardMaterial({ color: '#0b0b0e', roughness: 0.8 })
    const dark = new THREE.MeshStandardMaterial({ color: '#1a1722', roughness: 0.5, metalness: 0.15 })
    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
      m.position.set(x, y, z)
      parent.add(m)
      return m
    }
    const dot = canvasTexture(32, 32, (g) => {
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16)
      gr.addColorStop(0, 'rgba(255,255,255,1)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, 32, 32)
    })
    const smoke = canvasTexture(128, 128, (g) => {
      for (let i = 0; i < 9; i++) {
        const x = 30 + Math.random() * 68
        const y = 40 + Math.random() * 48
        const gr = g.createRadialGradient(x, y, 0, x, y, 40)
        gr.addColorStop(0, 'rgba(255,255,255,.35)')
        gr.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = gr
        g.fillRect(0, 0, 128, 128)
      }
    })

    // Rain: short falling streaks between the ceiling bars and the floor.
    const rainCount = RAIN[quality]
    const bubbleCount = BUBBLES[quality]
    const rainPos = new Float32Array(rainCount * 6)
    const rainGeo = new THREE.BufferGeometry()
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#cfe3ff', transparent: true, opacity: 0, depthWrite: false }))
    rain.frustumCulled = false
    rain.visible = false
    group.add(rain)
    const drops = Array.from({ length: rainCount }, () => [(Math.random() * 2 - 1) * (X - 1), Math.random() * RH, SCR.z + 2 + Math.random() * (ZB - SCR.z - 3), 7 + Math.random() * 4])

    // Wind: motes blown from the screen end towards the back.
    const windPos = new Float32Array(WIND * 3)
    const windGeo = new THREE.BufferGeometry()
    windGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3))
    const wind = new THREE.Points(windGeo, new THREE.PointsMaterial({ color: '#e8f0ff', map: dot, size: 0.03, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
    wind.frustumCulled = false
    wind.visible = false
    group.add(wind)
    const motes = Array.from({ length: WIND }, () => [(Math.random() * 2 - 1) * (X - 1), Math.random() * (RH - 1), SCR.z + Math.random() * (ZB - SCR.z)])

    const bubbleGeo = new THREE.SphereGeometry(1, 16, 12)
    const bubbles = new THREE.InstancedMesh(bubbleGeo, new THREE.MeshStandardMaterial({ color: '#dfe6ff', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.35, depthWrite: false }), bubbleCount)
    bubbles.frustumCulled = false
    bubbles.visible = false
    group.add(bubbles)
    const bubs: Bubble[] = Array.from({ length: bubbleCount }, () => ({ x: 0, y: -10, z: 0, r: 0.04 + Math.random() * 0.08, vx: 0, vy: 0, vz: 0, ph: Math.random() * 6 }))

    // Fog: soft sprites drifting along the front of the room. None on weaker devices.
    const fogs: THREE.Sprite[] = []
    const fogCount = quality === 'low' ? 0 : 14
    for (let i = 0; i < fogCount; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, transparent: true, opacity: 0, depthWrite: false, color: '#8e8ea4' }))
      sp.position.set((Math.random() * 2 - 1) * (X - 2), 0.5 + Math.random() * 1.2, SCR.z + 1.4 + Math.random() * (cfg.frontRowZ - SCR.z - 1.6))
      sp.scale.set(5, 2.6, 1)
      sp.userData.v = (Math.random() - 0.5) * 0.3
      group.add(sp)
      fogs.push(sp)
    }

    // Strobes on the side walls, and one light that jumps about the room with each flash.
    const strobes: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = []
    for (const x of [-X + 1, X - 1])
      for (const z of [SCR.z + 2, (SCR.z + ZB) / 2, ZB - 2]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: '#555560' }))
        m.position.set(x, RH - 0.4, z)
        group.add(m)
        strobes.push(m)
      }
    const strobeLight = new THREE.PointLight('#eef3ff', 0, 40, 1.2)
    group.add(strobeLight)

    // Wall fans.
    const fans: THREE.Group[] = []
    for (const sx of [-1, 1])
      // In 4DX Screen the walls by the screen are screens, so the fans go to the back.
      for (const z of cfg.screenx ? [ZB - 1.6, ZB - 4] : [SCR.z + 3, (SCR.z + ZB) / 2 + 1]) {
        const g = new THREE.Group()
        g.position.set(sx * (X - 0.25), RH - 2.2, z)
        g.rotation.y = (-sx * Math.PI) / 2
        g.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 24), steel))
        const blades = new THREE.Group()
        for (let k = 0; k < 4; k++) {
          const h = new THREE.Group()
          box(0.08, 0.36, 0.02, dark, 0, 0.18, 0, h)
          h.rotation.z = (k * Math.PI) / 2
          blades.add(h)
        }
        g.add(blades)
        const grill = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: '#222228', wireframe: true }))
        grill.position.z = 0.05
        g.add(grill)
        group.add(g)
        fans.push(blades)
      }
    // Bubble and fog machines high on the front walls, jets along the screen's edge, rain bars.
    for (const sx of [-1, 1]) {
      box(0.4, 0.35, 0.6, steel, sx * (X - 0.3), RH - 1.4, SCR.z + 2.4)
      box(0.02, 0.08, 0.45, black, sx * (X - 0.51), RH - 1.4, SCR.z + 2.4)
    }
    for (let x = -SCR.width / 2; x < SCR.width / 2; x += 0.5) box(0.3, 0.05, 0.3, black, x + 0.25, 0.25, SCR.z + 1.25)
    for (let z = SCR.z + 3; z < ZB - 1; z += 3) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2 * X - 1, 8), steel)
      p.rotation.z = Math.PI / 2
      p.position.set(0, RH - 0.35, z)
      group.add(p)
    }
    return { group, rain, rainPos, drops, wind, windPos, motes, bubbles, bubs, fogs, strobes, strobeLight, fans }
  }, [X, RH, ZB, SCR, cfg.frontRowZ, cfg.screenx, quality])

  useEffect(
    () => () => {
      disposeTree(built.group)
      built.bubbles.dispose()
      director.motion.heave = director.motion.roll = director.motion.pitch = 0
      director.fogExtra = 0
    },
    [built, director],
  )

  const fx = useRef({ level: { ...NO_EFFECTS } as FourDXLevels, pulse: { water: 0, strobe: 0, scent: 0, air: 0 }, kick: 0, last: 0, frame: 0 })
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const now = state.clock.elapsedTime
    const f = fx.current
    const st = store.get()
    const seated = st.mode === 'seated'
    const tt = director.trailerTime
    const reduced = director.reduced
    const flashes = st.flashesOn && !reduced
    f.frame++

    // A jump back (the video looped, or was seeked) only resets the clock; no cues fire.
    const jumped = tt < f.last && f.last - tt < 5
    if (seated && !jumped)
      for (const ev of track.events)
        if (crossed(ev.at, f.last, tt)) {
          if (ev.type === 'water' && st.waterOn) {
            director.onSpray?.()
            f.pulse.water = 2.5
            director.audio.sfx('air')
          } else if (ev.type === 'strobe') {
            f.pulse.strobe = 0.6
            if (flashes) for (const m of built.strobes) m.material.color.setScalar(3)
          } else if (ev.type === 'scent') {
            f.pulse.scent = 3.5
            store.toast(`${ev.label ?? 'Scent'} (a scent effect you would smell in the real theatre)`)
          } else if (ev.type === 'air') {
            f.kick = reduced ? 0.3 : 1
            f.pulse.air = 0.4
            director.audio.sfx('air')
            try {
              navigator.vibrate?.(60)
            } catch {
              // Some browsers refuse vibration without a recent tap; the effect is optional.
            }
          }
        }
    f.last = tt

    const target = seated ? trackLevels(track, tt) : NO_EFFECTS
    const L = f.level
    for (const k of Object.keys(L) as (keyof FourDXLevels)[]) L[k] += (target[k] - L[k]) * Math.min(1, dt * 2)
    for (const k of Object.keys(f.pulse) as (keyof typeof f.pulse)[]) f.pulse[k] = Math.max(0, f.pulse[k] - dt)
    f.kick = Math.max(0, f.kick - dt * 3)

    // Seat motion; a third as strong, with no shaking, for reduced motion.
    const gentle = reduced ? 0.35 : 1
    const m = L.motion * gentle
    const mo = director.motion
    mo.heave = Math.sin(now * 2.3) * 0.05 * m + f.kick * 0.07 + (reduced ? 0 : (Math.random() - 0.5) * 0.012 * L.vib)
    mo.roll = Math.sin(now * 1.7) * 0.045 * m
    mo.pitch = Math.sin(now * 1.1) * 0.035 * m - f.kick * 0.05

    // Lightning: the strobe light follows the screen's flashes.
    // The drawn trailer flashes its own lightning; with a video the strobe cues are the lightning.
    const fl = flashes ? (director.videoPlaying ? f.pulse.strobe / 0.6 : director.flash) : 0
    const sl = built.strobeLight
    if (fl > 0.3) {
      sl.intensity = fl * 14
      sl.position.set((Math.random() - 0.5) * 2 * X, RH - 1, SCR.z + 3 + Math.random() * (ZB - SCR.z - 4))
    } else sl.intensity = Math.max(0, sl.intensity - dt * 40)
    for (const s of built.strobes) {
      const c = s.material.color
      if (c.r > 0.12) c.multiplyScalar(Math.max(0.1, 1 - dt * 5))
    }
    for (const b of built.fans) b.rotation.z += dt * (2 + L.wind * (reduced ? 12 : 40))

    const rain = built.rain
    rain.visible = L.rain > 0.01
    rain.material.opacity = L.rain * 0.55
    if (rain.visible) {
      const a = built.rainPos
      built.drops.forEach((d, i) => {
        d[1] -= d[3] * dt
        if (d[1] < 0) d[1] = RH - 0.4
        a[i * 6] = d[0]
        a[i * 6 + 1] = d[1]
        a[i * 6 + 2] = d[2]
        a[i * 6 + 3] = d[0] - 0.02 * L.wind
        a[i * 6 + 4] = d[1] - 0.28
        a[i * 6 + 5] = d[2] + 0.04 * L.wind
      })
      rain.geometry.attributes.position.needsUpdate = true
    }

    const wind = built.wind
    wind.visible = L.wind > 0.01
    wind.material.opacity = L.wind * 0.7
    if (wind.visible) {
      const a = built.windPos
      built.motes.forEach((d, i) => {
        d[2] += dt * (3 + 10 * L.wind)
        d[0] += Math.sin(now + i) * dt * 0.6
        if (d[2] > ZB) d[2] = SCR.z
        a[i * 3] = d[0]
        a[i * 3 + 1] = d[1]
        a[i * 3 + 2] = d[2]
      })
      wind.geometry.attributes.position.needsUpdate = true
    }

    for (const s of built.fogs) {
      s.material.opacity = L.fog * 0.32
      s.position.x += (s.userData.v as number) * dt
      if (Math.abs(s.position.x) > X - 2) s.userData.v = -(s.userData.v as number)
    }
    director.fogExtra = L.fog * 0.02

    const bubbles = built.bubbles
    bubbles.visible = L.bub > 0.02
    if (bubbles.visible) {
      built.bubs.forEach((b, i) => {
        if (b.y < -5 || b.y > RH) {
          const sx = Math.random() < 0.5 ? -1 : 1
          b.x = sx * (X - 0.6)
          b.y = RH - 1.4
          b.z = SCR.z + 2.4 + (Math.random() - 0.5) * 0.4
          b.vx = -sx * (0.6 + Math.random() * 1.4)
          b.vy = -0.15 - Math.random() * 0.2
          b.vz = Math.random() * 1.8
        }
        b.x += b.vx * dt
        b.y += b.vy * dt + Math.sin(now * 2 + b.ph) * 0.003
        b.z += b.vz * dt
        b.vx *= 0.995
        if (b.y < 0.3) b.y = -10
        const sc = b.r * Math.min(1, L.bub * 1.5)
        dummy.position.set(b.x, b.y, b.z)
        dummy.scale.set(sc, sc, sc)
        dummy.updateMatrix()
        bubbles.setMatrixAt(i, dummy.matrix)
      })
      bubbles.instanceMatrix.needsUpdate = true
    }

    if (director.fxHud && f.frame % 6 === 0) {
      const on: Record<string, boolean> = {
        motion: L.motion > 0.15,
        vib: L.vib > 0.15 || f.pulse.air > 0,
        wind: L.wind > 0.15,
        water: f.pulse.water > 0,
        rain: L.rain > 0.15,
        fog: L.fog > 0.15,
        strobe: f.pulse.strobe > 0 || fl > 0.3,
        bub: L.bub > 0.15,
        scent: f.pulse.scent > 0,
        side: director.sideLevel > 0.2,
      }
      director.fxHud.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => el.classList.toggle('on', !!on[el.dataset.k ?? '']))
    }
  })

  return <primitive object={built.group} />
}
