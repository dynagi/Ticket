// The projection booth: its window (two for IMAX's twin lasers), the light from each to the
// screen as a faint cone tinted by the picture, and dust drifting through it. Beams and dust
// appear only as the house lights go down.

import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { canvasTexture } from '../lib/textures'
import { boothTexture } from '../textures/proceduralTextures'

const WHITE = new THREE.Color(1, 1, 1)

export default function Projector() {
  const { director, quality } = useRuntime()
  const SCR = director.cfg.screen
  const booth = director.hall.booth

  const built = useMemo(() => {
    const W0 = new THREE.Vector3(0, booth.y, booth.z)
    const S0 = new THREE.Vector3(0, SCR.centreY, SCR.z)
    const group = new THREE.Group()
    // The booth seen through its window: the projector and its lamp.
    const windowMat = new THREE.MeshBasicMaterial({ map: boothTexture(), fog: false })
    const windowGeo = new THREE.BoxGeometry(booth.xs.length > 1 ? 1.0 : 1.4, 0.7, 0.05)
    for (const x of booth.xs) {
      const w = new THREE.Mesh(windowGeo, windowMat)
      w.position.set(x, booth.y, booth.z + 0.03)
      group.add(w)
    }
    const geo = new THREE.CylinderGeometry(0.5, 0.012, 1, 48, 1, true)
    geo.rotateX(Math.PI / 2)
    geo.translate(0, 0, 0.5)
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: { op: { value: 0 }, col: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:
        'varying vec2 vU;uniform float op;uniform vec3 col;void main(){float a=op*(0.25+0.75*pow(clamp(1.0-vU.y,0.0,1.0),1.6));a*=0.6+0.4*sin(vU.x*120.0+vU.y*9.0)*0.5+0.2;a=clamp(a,0.0,1.0);gl_FragColor=vec4(col*a,a);}',
    })
    const beams = booth.xs.map((x) => {
      const beam = new THREE.Mesh(geo, beamMat)
      beam.position.set(x, booth.y, booth.z)
      beam.scale.set(SCR.width, SCR.height, beam.position.distanceTo(S0))
      beam.lookAt(S0)
      group.add(beam)
      return beam
    })

    const count = quality === 'high' ? 700 : 250
    const pos = new Float32Array(count * 3)
    const seeds = Array.from({ length: count }, () => [Math.random(), Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 6])
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const dot = canvasTexture(32, 32, (g) => {
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16)
      gr.addColorStop(0, 'rgba(255,255,255,1)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, 32, 32)
    })
    const dustMat = new THREE.PointsMaterial({ color: '#fff1d6', map: dot, size: 0.035, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    const dust = new THREE.Points(dustGeo, dustMat)
    dust.frustumCulled = false
    group.add(dust)
    return { group, beams, beamMat, geo, dust, dustGeo, dustMat, dot, pos, seeds, W0, S0, windowMat, windowGeo }
  }, [SCR, booth, quality])

  useEffect(
    () => () => {
      built.geo.dispose()
      built.beamMat.dispose()
      built.dustGeo.dispose()
      built.dustMat.dispose()
      built.dot.dispose()
      built.windowMat.map?.dispose()
      built.windowMat.dispose()
      built.windowGeo.dispose()
    },
    [built],
  )

  useFrame(({ clock }) => {
    const k = director.H
    const u = built.beamMat.uniforms
    u.op.value = 0.006 + 0.06 * (1 - k)
    ;(u.col.value as THREE.Color).copy(director.screenColour).lerp(WHITE, 0.55)
    built.dustMat.opacity = Math.max(0, 0.9 - k) * 0.45
    for (const b of built.beams) b.visible = k < 0.98
    built.dust.visible = k < 0.95
    if (!built.dust.visible) return
    const now = clock.elapsedTime
    const { pos, seeds, W0, S0 } = built
    for (let i = 0; i < seeds.length; i++) {
      const q = seeds[i]
      const t = (q[0] + now * 0.004) % 1
      const wob = Math.sin(now * 0.3 + q[3])
      pos[i * 3] = W0.x + (S0.x - W0.x) * t + ((q[1] * SCR.width) / 2) * t * 0.92 + wob * 0.05
      pos[i * 3 + 1] = W0.y + (S0.y - W0.y) * t + ((q[2] * SCR.height) / 2) * t * 0.9 + Math.cos(now * 0.25 + q[3]) * 0.05
      pos[i * 3 + 2] = W0.z + (S0.z - W0.z) * t
    }
    built.dustGeo.attributes.position.needsUpdate = true
  })

  return <primitive object={built.group} />
}
