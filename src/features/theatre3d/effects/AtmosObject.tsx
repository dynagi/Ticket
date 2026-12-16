// The moving sound of Dolby Atmos (and IMAX's overhead channel): a sound placed in the room
// rather than on a speaker, circling overhead and then flying over as a jet. You always hear
// it; in Atmos you can also show it as a yellow dot with a trail, and the speakers near it light
// up (the speakers read its position from the director).

import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useRuntime } from '../context'
import { useTheatreStore } from '../store/theatreStore'
import { soundObjectAt } from './fourdxTimeline'

const TRAIL = 40

export default function AtmosObject() {
  const { director } = useRuntime()
  const store = useTheatreStore()
  const { cfg } = director

  const built = useMemo(() => {
    const group = new THREE.Group()
    const geo = new THREE.SphereGeometry(0.22, 16, 12)
    const mat = new THREE.MeshBasicMaterial({ color: '#ffc83d', fog: false })
    const dot = new THREE.Mesh(geo, mat)
    const trailPos = new Float32Array(TRAIL * 3)
    const trailGeo = new THREE.BufferGeometry()
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3))
    const trailMat = new THREE.LineBasicMaterial({ color: '#ffc83d', transparent: true, opacity: 0.6, fog: false })
    const trail = new THREE.Line(trailGeo, trailMat)
    trail.frustumCulled = false
    group.add(dot, trail)
    group.visible = false
    return { group, dot, trail, trailPos, geo, mat, trailGeo, trailMat, primed: false }
  }, [])

  useEffect(
    () => () => {
      built.geo.dispose()
      built.mat.dispose()
      built.trailGeo.dispose()
      built.trailMat.dispose()
      director.soundObject = null
      director.audio.object(null, false, 0)
    },
    [built, director],
  )

  const room = useMemo(() => ({ roomX: cfg.roomX, roomHeight: cfg.roomHeight, backZ: cfg.backZ, frontZ: cfg.frontRowZ, screenZ: cfg.screen.z }), [cfg])

  useFrame(() => {
    const st = store.get()
    const seated = st.mode === 'seated'
    const tt = director.trailerTime
    const at = director.videoPlaying ? null : soundObjectAt(tt, room)
    director.audio.object(at && seated ? at : null, tt >= 20, cfg.atmos ? 0.7 : 0.25)
    const show = !!(cfg.atmos && st.showSoundObject && at && seated)
    built.group.visible = show
    director.soundObject = show ? at : null
    if (!show || !at) {
      built.primed = false
      return
    }
    built.dot.position.set(...at)
    const p = built.trailPos
    if (!built.primed) {
      for (let i = 0; i < TRAIL; i++) p.set(at, i * 3)
      built.primed = true
    } else {
      p.copyWithin(3, 0, (TRAIL - 1) * 3)
      p.set(at, 0)
    }
    built.trailGeo.attributes.position.needsUpdate = true
  })

  return <primitive object={built.group} />
}
