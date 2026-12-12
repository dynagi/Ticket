import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { FLAGSHIP } from '../../data/categories'
import { INVENTED_FILMS } from '../../data/cinema/films'
import type { Movie } from '../../data/cinema/types'
import { runClips, usePoster } from '../../cinema/clips'
import { auraStore, useAura } from '../../store/useAuraStore'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { useMats } from '../materials'
import { canvasTexture, redraw } from '../signage'
import { archGeo, fillInstances, latheGeo, mat4, onionGeo } from '../utils'
import CinemaCard from './CinemaCard'
import { useOwned } from './kit'

const { width: W, front: F, roof: ROOF, floor: FLOOR } = FLAGSHIP
const DOOR = { w: 3.4, h: 4.3 }
const SIGN = { w: 9.4, h: 1.7, y: 6.45, z: F + 0.32 }
const POSTER: [number, number] = [1.8, 2.7]

/** Front wall with an arched opening. */
function makeWall() {
  const hw = W / 2 + 0.1
  const s = new THREE.Shape([new THREE.Vector2(-hw, 0), new THREE.Vector2(hw, 0), new THREE.Vector2(hw, 5.3), new THREE.Vector2(-hw, 5.3)])
  const r = DOOR.w / 2
  const hole = new THREE.Path()
  hole.moveTo(-r, 0.01)
  hole.lineTo(-r, DOOR.h - r)
  hole.absarc(0, DOOR.h - r, r, Math.PI, 0, true)
  hole.lineTo(r, 0.01)
  hole.lineTo(-r, 0.01)
  s.holes.push(hole)
  return new THREE.ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: false, curveSegments: 24 })
}

/** Glowing outline that follows the arch, `grow` metres outside it. */
function makeArchTube(grow: number) {
  const r = DOOR.w / 2 + grow
  const pts = [new THREE.Vector3(-r, 0, 0)]
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI - (i / 24) * Math.PI
    pts.push(new THREE.Vector3(Math.cos(a) * r, DOOR.h - DOOR.w / 2 + Math.sin(a) * r, 0))
  }
  pts.push(new THREE.Vector3(r, 0, 0))
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 90, 0.055, 8)
}

function bulbMatrices() {
  const out: THREE.Matrix4[] = []
  const hw = SIGN.w / 2 - 0.14
  const hh = SIGN.h / 2 - 0.14
  for (let i = 0; i <= 28; i++) {
    const x = -hw + (i / 28) * hw * 2
    out.push(mat4([x, SIGN.y + hh, SIGN.z + 0.17]), mat4([x, SIGN.y - hh, SIGN.z + 0.17]))
  }
  for (let i = 1; i < 4; i++) for (const s of [-1, 1]) out.push(mat4([s * hw, SIGN.y - hh + (i / 4) * hh * 2, SIGN.z + 0.17]))
  return out
}

/** A lit case with one of the films playing in it. */
function PosterCase({ x, film, frame, edge }: { x: number; film: Movie; frame: THREE.Material; edge: THREE.Material }) {
  const poster = usePoster(film, POSTER, true)
  const ref = useRef<THREE.Mesh>(null)
  const at = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, clock }) => {
    if (!ref.current) return
    const u = poster.material.uniforms
    u.uTime.value = clock.elapsedTime
    u.uBright.value = 0.85 + dayLive.glow * 0.5
    const d = ref.current.getWorldPosition(at).distanceTo(camera.position)
    if (poster.clip) poster.clip.rank = auraStore.get().mode === 'walk' && d < 30 ? d : Infinity
  })
  return (
    <group position={[x, 2.5, F + 0.62]}>
      <mesh position-z={0.04} material={frame} castShadow>
        <boxGeometry args={[POSTER[0] + 0.36, POSTER[1] + 0.36, 0.2]} />
      </mesh>
      <mesh position-z={0.05} material={edge}>
        <boxGeometry args={[POSTER[0] + 0.14, POSTER[1] + 0.14, 0.2]} />
      </mesh>
      <mesh ref={ref} position-z={0.165} material={poster.material}>
        <planeGeometry args={POSTER} />
      </mesh>
    </group>
  )
}

/** Raj Mahal Talkies: purple marquee, gold dome, moving posters and a glowing doorway into the cinema. */
export default function MoviesShop() {
  const m = useMats()
  const inCity = useAura((s) => s.inCity)
  const bulbs = useRef<THREE.InstancedMesh>(null)
  const beams = useRef<THREE.Group>(null)
  const matrices = useMemo(bulbMatrices, [])

  const own = useOwned(() => {
    const sign = canvasTexture(1504, 272, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#6c3bff')
      g.addColorStop(1, '#4b22d6')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#ffc83d'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '800 128px Sora, system-ui, sans-serif'
      ctx.fillText('RAJ MAHAL TALKIES', w / 2, h * 0.53, w - 150)
    })
    // The sign uses the cinema's own font, which the homepage doesn't otherwise load.
    void import('@fontsource/sora/latin-800.css')
      .then(() => document.fonts.load('800 64px Sora'))
      .then(() => redraw(sign))
      .catch(() => undefined)
    return {
      wallGeo: makeWall(),
      tubeGeo: makeArchTube(0.1),
      tubeGeo2: makeArchTube(0.36),
      bulbGeo: new THREE.SphereGeometry(0.07, 8, 6),
      wall: new THREE.MeshStandardMaterial({ color: '#e8e1ff', roughness: 0.6 }),
      purple: new THREE.MeshStandardMaterial({ color: '#4b22d6', roughness: 0.45, emissive: '#4b22d6', emissiveIntensity: 0.12 }),
      carpet: new THREE.MeshStandardMaterial({ color: '#4b22d6', roughness: 0.95 }),
      signTex: sign,
      sign: new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.3 }),
      neon: new THREE.MeshBasicMaterial({ color: '#9b78ff' }),
      warm: new THREE.MeshBasicMaterial({ color: '#ffc83d' }),
      bulb: new THREE.MeshBasicMaterial(),
      beam: new THREE.MeshBasicMaterial({
        color: '#d9c8ff',
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      door: new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uPower: { value: 1 } },
        vertexShader:
          'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // A bright hall seen through the arch: light in the middle, purple at the sides, slow rays.
        fragmentShader: `
          uniform float uTime; uniform float uPower; varying vec2 vP;
          void main() {
            vec2 p = vP - vec2(0.0, 1.5);
            float r = length(p * vec2(1.0, 0.7));
            float a = atan(p.x, p.y);
            float rays = 0.5 + 0.5 * sin(a * 14.0 + uTime * 0.5) * sin(a * 9.0 - uTime * 0.35);
            vec3 c = mix(vec3(1.0, 0.95, 0.82), vec3(0.42, 0.2, 1.0), smoothstep(0.15, 2.1, r));
            c += rays * 0.16 * smoothstep(0.1, 1.2, r);
            gl_FragColor = vec4(c * uPower, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    }
  })

  useLayoutEffect(() => {
    if (bulbs.current) fillInstances(bulbs.current, matrices, matrices.map(() => '#ffffff'))
  }, [matrices])

  const color = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const g = dayLive.glow
    const mesh = bulbs.current
    if (mesh) {
      for (let i = 0; i < matrices.length; i++) {
        const on = Math.sin(i * 1.3 - t * 6) > 0.2
        mesh.setColorAt(i, color.setRGB(on ? 3 : 0.9, on ? 2.2 : 0.6, on ? 0.7 : 0.2))
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    own.door.uniforms.uTime.value = t
    own.door.uniforms.uPower.value = 1.15 + g * 0.35
    own.sign.emissiveIntensity = 0.25 + g * 0.75
    own.neon.color.set('#8a5cff').multiplyScalar(1.1 + g * 1.6)
    own.warm.color.set('#ffc83d').multiplyScalar(1 + g * 1.1)
    // Searchlights only show after dark.
    own.beam.opacity = 0.07 * g
    if (beams.current) {
      beams.current.children[0].rotation.z = 0.35 + Math.sin(t * 0.4) * 0.35
      beams.current.children[1].rotation.z = -0.35 - Math.sin(t * 0.4 + 1.2) * 0.35
    }
    runClips(t)
  })

  return (
    <group>
      {/* Front wall and the doorway */}
      <mesh position={[0, FLOOR, F + 0.02]} geometry={own.wallGeo} material={own.wall} />
      <mesh position={[0, FLOOR, F - 0.1]} geometry={archGeo(DOOR.w + 0.1, DOOR.h + 0.05)} material={own.door} />
      <mesh position={[0, FLOOR, F + 0.5]} geometry={own.tubeGeo} material={own.warm} />
      <mesh position={[0, FLOOR, F + 0.48]} geometry={own.tubeGeo2} material={own.neon} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (W / 2 - 0.1), FLOOR + 2.65, F + 0.3]} material={own.purple}>
          <boxGeometry args={[0.5, 5.3, 0.55]} />
        </mesh>
      ))}

      {/* Marquee */}
      <mesh position={[0, SIGN.y, SIGN.z]} material={own.purple}>
        <boxGeometry args={[SIGN.w, SIGN.h, 0.3]} />
      </mesh>
      <mesh position={[0, SIGN.y, SIGN.z + 0.16]} material={own.sign}>
        <planeGeometry args={[SIGN.w, SIGN.h]} />
      </mesh>
      <instancedMesh ref={bulbs} args={[own.bulbGeo, own.bulb, matrices.length]} />
      <mesh position={[0, SIGN.y - SIGN.h / 2 - 0.1, F + 0.5]} material={m.gold}>
        <boxGeometry args={[W + 0.3, 0.12, 0.8]} />
      </mesh>
      <mesh position={[0, SIGN.y - SIGN.h / 2 - 0.17, F + 0.86]} material={own.warm}>
        <boxGeometry args={[W, 0.05, 0.05]} />
      </mesh>

      <Suspense fallback={null}>
        <PosterCase x={-4.05} film={INVENTED_FILMS[0]} frame={own.purple} edge={own.warm} />
        <PosterCase x={4.05} film={INVENTED_FILMS[10]} frame={own.purple} edge={own.warm} />
      </Suspense>

      {/* Gold dome on a drum */}
      <group position={[0, ROOF, -0.6]}>
        <mesh position-y={0.6} material={own.wall}>
          <cylinderGeometry args={[2.9, 3.1, 1.2, 32]} />
        </mesh>
        <mesh position-y={1.2} rotation-x={Math.PI / 2} material={own.neon}>
          <torusGeometry args={[2.95, 0.08, 8, 64]} />
        </mesh>
        <mesh position-y={1.2} geometry={onionGeo(2.8, 4, 32)} material={m.gold} />
        <mesh
          position-y={5.1}
          geometry={latheGeo('cinema-finial', [[0.16, 0], [0.22, 0.2], [0.06, 0.4], [0.16, 0.6], [0.03, 0.8], [0, 1.6]], 12)}
          material={m.gold}
        />
        <group ref={beams}>
          {[-4, 4].map((x) => (
            <group key={x} position={[x, 0.3, -1.6]}>
              <mesh position-y={10} material={own.beam}>
                <cylinderGeometry args={[2.1, 0.24, 20, 20, 1, true]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* Purple carpet between gold posts */}
      <mesh position={[0, 0.03, F + 2.4]} rotation-x={-Math.PI / 2} material={own.carpet} receiveShadow>
        <planeGeometry args={[2.6, 4]} />
      </mesh>
      {[-1.6, 1.6].flatMap((x) =>
        [F + 1.6, F + 4].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.45, z]} material={m.gold}>
            <cylinderGeometry args={[0.05, 0.08, 0.9, 8]} />
          </mesh>
        )),
      )}
      {inCity && <CinemaCard />}
    </group>
  )
}
