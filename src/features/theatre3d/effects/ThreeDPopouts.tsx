// RealD 3D: with the glasses on, bright specks leave the screen and fly out at you, as things
// do in a 3D film. They only appear while you are seated, the glasses are on and the made-up
// trailer is playing (a real video has its own picture).

import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { useTheatreStore } from '../store/theatreStore'

const COUNT = 70
const COLOURS = ['#ffc83d', '#ff4fa3', '#6fd3ff', '#b9a8ff']

export default function ThreeDPopouts() {
  const { director } = useRuntime()
  const store = useTheatreStore()
  const camera = useThree((s) => s.camera)
  const SCR = director.cfg.screen

  const built = useMemo(() => {
    const geo = new THREE.SphereGeometry(0.06, 10, 8)
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
    const mesh = new THREE.InstancedMesh(geo, mat, COUNT)
    mesh.frustumCulled = false
    mesh.visible = false
    const col = new THREE.Color()
    const specks = Array.from({ length: COUNT }, (_, i) => {
      mesh.setColorAt(i, col.set(COLOURS[i % COLOURS.length]))
      return { t: Math.random(), sp: 0.18 + Math.random() * 0.22, sx: (Math.random() - 0.5) * SCR.width * 0.8, sy: (Math.random() - 0.5) * SCR.height * 0.7, ox: (Math.random() - 0.5) * 2.6, oy: (Math.random() - 0.3) * 1.4, s: 0.5 + Math.random() * 1.4 }
    })
    return { mesh, geo, mat, specks }
  }, [SCR])

  useEffect(
    () => () => {
      built.mesh.dispose()
      built.geo.dispose()
      built.mat.dispose()
    },
    [built],
  )

  const d = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const st = store.get()
    const on = st.mode === 'seated' && st.glassesOn && !director.videoPlaying && director.trailerTime > 4
    built.mesh.visible = on
    if (!on) return
    const e = camera.position
    built.specks.forEach((p, i) => {
      p.t += dt * p.sp * (director.reduced ? 0.5 : 1)
      if (p.t > 1) {
        p.t = 0
        p.sx = (Math.random() - 0.5) * SCR.width * 0.8
        p.sy = (Math.random() - 0.5) * SCR.height * 0.7
      }
      const u = p.t * p.t
      d.position.set(p.sx + (e.x + p.ox - p.sx) * u * 0.9, SCR.centreY + p.sy + (e.y + p.oy - SCR.centreY - p.sy) * u * 0.9, SCR.z + 0.2 + (e.z - 1.2 - SCR.z) * u)
      const sc = p.s * (0.4 + u * 1.2) * (1 - Math.max(0, p.t - 0.9) * 10)
      d.scale.set(sc, sc, sc)
      d.updateMatrix()
      built.mesh.setMatrixAt(i, d.matrix)
    })
    built.mesh.instanceMatrix.needsUpdate = true
  })

  return <primitive object={built.mesh} />
}
