import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useMats } from '../../materials'
import { BODY_FONT, makeLabelTexture, makePosterTexture, makeSignTexture } from '../../signage'
import { mat4 } from '../../utils'
import { Instances } from '../../world/Instances'
import { Panel, useOwned } from '../kit'

const STAGE = { h: 0.6, front: -2.6, back: -5.0, half: 4.3 }

const ledVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
// LED wall: a beating equaliser over a slow purple-to-saffron wash, drawn as a grid of pixels.
const ledFragment = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 grid = vec2(64.0, 24.0);
    vec2 cell = floor(vUv * grid) / grid;
    vec2 inCell = fract(vUv * grid);
    float dot = step(0.12, inCell.x) * step(inCell.x, 0.88) * step(0.12, inCell.y) * step(inCell.y, 0.88);
    float beat = pow(0.5 + 0.5 * sin(uTime * 6.0), 4.0);
    float h = 0.25 + 0.35 * abs(sin(cell.x * 9.0 + uTime * 2.3)) * (0.6 + 0.4 * sin(cell.x * 3.0 - uTime)) + beat * 0.2;
    vec3 wash = mix(vec3(0.35, 0.1, 0.55), vec3(1.0, 0.55, 0.15), 0.5 + 0.5 * sin(cell.x * 2.0 + uTime * 0.5));
    float bar = step(cell.y, h);
    vec3 col = wash * (0.18 + bar * 1.1) + vec3(1.0, 0.9, 0.7) * step(abs(cell.y - h), 0.03) * 1.2;
    gl_FragColor = vec4(col * dot, 1.0);
  }
`

/** Mela Live: a little stage with an LED wall, moving lights, a band's instruments and ticket zones on the floor. */
export default function EventsInterior() {
  const m = useMats()
  const heads = useRef<THREE.Group>(null)
  const time = useMemo(() => ({ value: 0 }), [])
  const own = useOwned(() => ({
    led: new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: ledVertex, fragmentShader: ledFragment, toneMapped: false }),
    black: new THREE.MeshStandardMaterial({ color: '#17120f', roughness: 0.8 }),
    cone: new THREE.MeshStandardMaterial({ color: '#4a4440', roughness: 0.5 }),
    drum: new THREE.MeshStandardMaterial({ color: '#a464d6', roughness: 0.4, metalness: 0.2 }),
    skin: new THREE.MeshStandardMaterial({ color: '#f3eadb', roughness: 0.6 }),
    keys: new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.4 }),
    beam: new THREE.MeshBasicMaterial({ color: '#ffd9a8', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    beamGeo: new THREE.ConeGeometry(0.7, 3.6, 16, 1, true).translate(0, -1.8, 0),
    floor: new THREE.MeshStandardMaterial({ color: '#2a1c24', roughness: 0.9 }),
    box: new THREE.BoxGeometry(1, 1, 1),
    logo: makeSignTexture({ title: 'Mela Live', subtitle: 'See the stage from your seat before you book', accent: '#a464d6', width: 1024, height: 170 }),
    sufi: makePosterTexture({ title: 'Sufi Night', tagline: 'Qawwali at the fort, Saturday', credit: 'Mela Live presents', top: '#1b1f3a', bottom: '#5b2a86', accent: '#f3c872', motif: 'stage' }),
    cricket: makePosterTexture({ title: 'Royals v Falcons', tagline: 'Pink City Premier League final', credit: 'Book stands on AURA', top: '#2e8b57', bottom: '#0f3b3a', accent: '#fbe7a0', motif: 'bat' }),
    comedy: makePosterTexture({ title: 'Comedy Chaupal', tagline: 'Stand-up under the stars', credit: 'Mela Live presents', top: '#e0731f', bottom: '#6e1e1a', accent: '#fff1c4', motif: 'mic' }),
    holi: makePosterTexture({ title: 'Holi Beats', tagline: 'Colours, drums and dance', credit: 'Mela Live presents', top: '#c2185b', bottom: '#f2a922', accent: '#fbf3e6', motif: 'sun' }),
    pit: makeLabelTexture({ text: 'Fan pit', color: '#fbebd0', font: BODY_FONT, width: 384, height: 96 }),
    gold: makeLabelTexture({ text: 'Gold', color: '#2a160b', font: BODY_FONT, width: 384, height: 96 }),
    silver: makeLabelTexture({ text: 'Silver', color: '#2a160b', font: BODY_FONT, width: 384, height: 96 }),
    zonePit: new THREE.MeshStandardMaterial({ color: '#a464d6', transparent: true, opacity: 0.55, roughness: 1 }),
    zoneGold: new THREE.MeshStandardMaterial({ color: '#d9a441', transparent: true, opacity: 0.55, roughness: 1 }),
    zoneSilver: new THREE.MeshStandardMaterial({ color: '#c9c4bc', transparent: true, opacity: 0.55, roughness: 1 }),
  }))
  const labelMats = useOwned(
    () => ({
      pit: new THREE.MeshBasicMaterial({ map: own.pit, transparent: true }),
      gold: new THREE.MeshBasicMaterial({ map: own.gold, transparent: true }),
      silver: new THREE.MeshBasicMaterial({ map: own.silver, transparent: true }),
    }),
    [own],
  )

  useFrame(({ clock }, dt) => {
    time.value += dt
    const t = clock.elapsedTime
    heads.current?.children.forEach((h, i) => {
      h.rotation.z = Math.sin(t * 0.9 + i * 1.3) * 0.5
      h.rotation.x = 0.25 + Math.sin(t * 0.7 + i) * 0.25
    })
  })

  const barricade = useMemo(() => {
    const out: THREE.Matrix4[] = []
    for (let x = -3.9; x <= 3.9; x += 0.16) out.push(mat4([x, 0.4, -1.9], 0, [0.025, 0.75, 0.025]))
    for (const y of [0.05, 0.78]) out.push(mat4([0, y, -1.9], 0, [7.9, 0.05, 0.05]))
    return out
  }, [])

  const deckY = STAGE.h
  const midZ = (STAGE.front + STAGE.back) / 2
  return (
    <group>
      <mesh position={[0, 0.01, 0.2]} rotation-x={-Math.PI / 2} material={own.floor}>
        <planeGeometry args={[10.6, 9.8]} />
      </mesh>

      {/* Stage deck and LED wall */}
      <mesh position={[0, deckY / 2, midZ]} material={own.black}>
        <boxGeometry args={[STAGE.half * 2, deckY, STAGE.back - STAGE.front]} />
      </mesh>
      <mesh position={[0, deckY - 0.02, STAGE.front + 0.01]} material={m.gold}>
        <boxGeometry args={[STAGE.half * 2, 0.04, 0.04]} />
      </mesh>
      <mesh position={[0, deckY + 1.55, STAGE.back + 0.06]} material={own.led}>
        <planeGeometry args={[7.0, 2.9]} />
      </mesh>
      <Panel map={own.logo} size={[3.8, 0.63]} position={[0, 4.55, -3.3]} glow={0.6} />

      {/* Truss with four moving-head lights and their beams */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 4.05, deckY + 1.85, -3.3]} material={m.iron}>
          <boxGeometry args={[0.16, 3.7, 0.16]} />
        </mesh>
      ))}
      <mesh position={[0, 4.15, -3.3]} material={m.iron}>
        <boxGeometry args={[8.3, 0.18, 0.18]} />
      </mesh>
      <group ref={heads}>
        {[-3, -1, 1, 3].map((x) => (
          <group key={x} position={[x, 3.95, -3.3]}>
            <mesh material={own.black}>
              <boxGeometry args={[0.25, 0.3, 0.25]} />
            </mesh>
            <mesh geometry={own.beamGeo} material={own.beam} />
          </group>
        ))}
      </group>

      {/* Speaker stacks */}
      {[-1, 1].map((s) =>
        [0, 1].map((k) => (
          <group key={`${s}${k}`} position={[s * 3.75, deckY + 0.45 + k * 0.9, -3.9]}>
            <mesh material={own.black}>
              <boxGeometry args={[0.8, 0.88, 0.6]} />
            </mesh>
            <mesh position={[0, 0, 0.31]} rotation-x={Math.PI / 2} material={own.cone}>
              <cylinderGeometry args={[0.28, 0.28, 0.02, 20]} />
            </mesh>
          </group>
        )),
      )}

      {/* Drum kit */}
      <group position={[0, deckY, -4.2]}>
        <mesh position={[0, 0.32, 0]} rotation-x={Math.PI / 2} material={own.drum}>
          <cylinderGeometry args={[0.3, 0.3, 0.35, 20]} />
        </mesh>
        <mesh position={[0, 0.32, 0.18]} rotation-x={Math.PI / 2} material={own.skin}>
          <cylinderGeometry args={[0.28, 0.28, 0.01, 20]} />
        </mesh>
        {[-0.38, 0.38].map((x) => (
          <mesh key={x} position={[x, 0.62, 0.15]} rotation-x={0.4} material={own.drum}>
            <cylinderGeometry args={[0.14, 0.14, 0.14, 16]} />
          </mesh>
        ))}
        {[-0.7, 0.7].map((x) => (
          <group key={x} position={[x, 0, 0.1]}>
            <mesh position={[0, 0.5, 0]} material={m.iron}>
              <cylinderGeometry args={[0.012, 0.012, 1, 6]} />
            </mesh>
            <mesh position={[0, 1.0, 0]} rotation-x={0.15} material={m.gold}>
              <cylinderGeometry args={[0.24, 0.24, 0.01, 24]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Tabla pair on a little rug, keyboard on a stand, two microphones */}
      <group position={[-2, deckY, -3.3]}>
        <mesh position={[0, 0.01, 0]} rotation-x={-Math.PI / 2} material={own.zoneGold}>
          <planeGeometry args={[0.9, 0.7]} />
        </mesh>
        <mesh position={[-0.15, 0.13, 0]} material={m.wood}>
          <cylinderGeometry args={[0.1, 0.12, 0.26, 16]} />
        </mesh>
        <mesh position={[0.18, 0.11, 0]} material={m.gold}>
          <sphereGeometry args={[0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
      <group position={[2, deckY, -3.3]} rotation-y={-0.3}>
        <mesh position={[0, 0.85, 0]} material={own.black}>
          <boxGeometry args={[1.0, 0.08, 0.3]} />
        </mesh>
        <mesh position={[0, 0.9, 0.04]} material={own.keys}>
          <boxGeometry args={[0.9, 0.02, 0.14]} />
        </mesh>
        {[-0.35, 0.35].map((x) => (
          <mesh key={x} position={[x, 0.42, 0]} rotation-z={x > 0 ? 0.3 : -0.3} material={m.iron}>
            <boxGeometry args={[0.03, 0.9, 0.03]} />
          </mesh>
        ))}
      </group>
      {[-0.9, 0.9].map((x) => (
        <group key={x} position={[x, deckY, -2.95]}>
          <mesh position={[0, 0.75, 0]} material={m.iron}>
            <cylinderGeometry args={[0.012, 0.012, 1.5, 6]} />
          </mesh>
          <mesh position={[0, 1.52, 0.03]} material={own.black}>
            <sphereGeometry args={[0.045, 10, 8]} />
          </mesh>
        </group>
      ))}

      {/* Crowd barrier and the ticket zones marked on the floor */}
      <Instances geometry={own.box} material={m.iron} matrices={barricade} shadows={false} receive={false} />
      {(
        [
          [own.zonePit, labelMats.pit, -1.2, 1.3],
          [own.zoneGold, labelMats.gold, 0.35, 1.5],
          [own.zoneSilver, labelMats.silver, 2.05, 1.5],
        ] as const
      ).map(([zone, label, z, d], i) => (
        <group key={i} position={[0, 0.02 + i * 0.002, z]}>
          <mesh rotation-x={-Math.PI / 2} material={zone}>
            <planeGeometry args={[7.6, d - 0.12]} />
          </mesh>
          <mesh position={[-2.6, 0.005, 0]} rotation-x={-Math.PI / 2} material={label}>
            <planeGeometry args={[1.4, 0.35]} />
          </mesh>
        </group>
      ))}

      {/* Posters */}
      <Panel map={own.sufi} size={[1.2, 1.8]} position={[-5.55, 2.5, -2.4]} rotationY={Math.PI / 2} />
      <Panel map={own.cricket} size={[1.2, 1.8]} position={[-5.55, 2.5, -0.6]} rotationY={Math.PI / 2} />
      <Panel map={own.comedy} size={[1.2, 1.8]} position={[5.55, 2.5, -2.4]} rotationY={-Math.PI / 2} />
      <Panel map={own.holi} size={[1.2, 1.8]} position={[5.55, 2.5, -0.6]} rotationY={-Math.PI / 2} />
    </group>
  )
}
