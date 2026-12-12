import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Category } from '../../data/categories'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { useMats } from '../materials'
import Merged from '../Merged'
import { join, painted } from '../paint'
import { Chhatri } from '../parts'
import { archGeo, mat4, seededRandom, useDisposeOnUnmount } from '../utils'
import { Instances } from '../world/Instances'
import { B, C, Letters, SIDES, Site, span } from './kit'

/** Raj Mahal's multiplex: a dark theatre block ribbed with light, behind the old picture palace. Its LED screens are hung by the adverts. */
export function Multiplex({ category }: { category: Category }) {
  const { city, gold } = useMats()
  const own = useMemo(() => ({ wall: new THREE.MeshStandardMaterial({ color: '#2b1d5c', roughness: 0.45, metalness: 0.3, emissive: '#4b22d6', emissiveIntensity: 0.1 }) }), [])
  useDisposeOnUnmount(own)
  useFrame(() => void (own.wall.emissiveIntensity = 0.05 + dayLive.glow * 0.22))
  return (
    <Site category={category}>
      <Merged>
        <B p={[0, 12.5, -14.2]} s={[39.4, 25, 14.8]} m={own.wall} />
        <B p={[0, 25.2, -14.2]} s={[40, 0.6, 15.4]} m={city.black} />
        <B p={[0, 25.6, -6.6]} s={[40, 0.18, 0.18]} m={city.neonViolet} />
        {SIDES.map((s) => (
          <group key={s}>
            {/* Foyers either side of the old front */}
            <B p={[s * 13.2, 8, -2.2]} s={[12.8, 16, 10.4]} m={city.hall} />
            <B p={[s * 13.2, 16.2, -2.2]} s={[13.2, 0.5, 10.8]} m={city.black} />
            <B p={[s * 13.2, 16.6, 3.3]} s={[13.2, 0.16, 0.16]} m={city.shopNeon.movies} />
            <B p={[s * 13.2, 0.8, 3.15]} s={[12.9, 0.3, 0.3]} m={gold} />
            {[6.9, 19.5].map((x) => (
              <B key={x} p={[s * x, 8, 3.1]} s={[0.4, 16, 0.4]} m={city.black} />
            ))}
            {span(4, 12.9, 19.2).map((x) => (
              <B key={x} p={[s * x, 20.6, -6.7]} s={[0.16, 8, 0.16]} m={city.neonViolet} />
            ))}
            {span(5, -9, -20).map((z) => (
              <B key={z} p={[s * 19.8, 12.5, z]} s={[0.16, 23, 0.16]} m={city.neonViolet} />
            ))}
          </group>
        ))}
      </Merged>
    </Site>
  )
}

/** Haveli Stays: a palace-style podium with a rooftop pool, under its own tower. */
export function HotelPodium({ category }: { category: Category }) {
  const m = useMats()
  const { city } = m
  const own = useMemo(
    () => ({
      water: new THREE.MeshStandardMaterial({ color: '#1fb6cf', roughness: 0.05, metalness: 0.2, emissive: '#25c4e0', emissiveIntensity: 0.3 }),
      leaf: new THREE.ConeGeometry(0.22, 2.4, 4).rotateX(Math.PI / 2).translate(0, 0, 1.1),
      umbrella: new THREE.ConeGeometry(1.2, 0.6, 10),
    }),
    [],
  )
  useDisposeOnUnmount(own)
  useFrame(() => void (own.water.emissiveIntensity = 0.06 + dayLive.glow * 0.85))
  return (
    <Site category={category}>
      <Merged>
        {SIDES.map((s) => (
          <group key={s}>
            <B p={[s * 17, 4.2, -7.6]} s={[21, 8.4, 23]} m={m.sandstoneWide} />
            <B p={[s * 17, 8.5, -7.6]} s={[21.5, 0.35, 23.5]} m={m.carved} />
            <B p={[s * 17, 8.72, 4]} s={[21.5, 0.12, 0.12]} m={city.neonSaffron} />
            <B p={[s * 17, 4.5, 4]} s={[21.2, 0.25, 0.4]} m={m.gold} />
            {span(6, 8.6, 25.6).map((x) => (
              <group key={x}>
                <mesh geometry={archGeo(1.9, 3.4)} position={[s * x, 0.5, 3.93]} material={city.window} />
                <mesh geometry={archGeo(1.3, 2.3)} position={[s * x, 5.2, 3.93]} material={city.window} />
                <B p={[s * x, 4.9, 4.3]} s={[2.1, 0.14, 0.8]} m={m.carved} />
              </group>
            ))}
            <Chhatri position={[s * 25.6, 8.7, 2.2]} scale={2} />
          </group>
        ))}
        {/* Pool terrace on the west roof, garden on the east */}
        <B p={[-17, 8.75, -2.2]} s={[14.6, 0.2, 7.4]} m={m.marble} />
        <B p={[-17, 8.84, -2.2]} s={[12.6, 0.08, 5.2]} m={own.water} />
        {span(5, -22, -12).map((x) => (
          <group key={x}>
            <B p={[x, 9.1, 2.5]} s={[0.7, 0.16, 1.8]} m={city.white} />
            <B p={[x, 9.3, 3.2]} s={[0.7, 0.5, 0.12]} m={city.white} />
          </group>
        ))}
        {span(3, -21, -13).map((x) => (
          <group key={x}>
            <C p={[x, 8.8, 2.3]} r={0.05} h={2.2} m={m.wood} slim />
            <mesh geometry={own.umbrella} position={[x, 11.1, 2.3]} material={m.marble} />
          </group>
        ))}
        {([[-25.4, -5.6], [-8.8, -5.6], [9, 1.6], [13, -4], [19, 0.6], [24, -5]] as const).map(([x, z]) => (
          <group key={`${x}${z}`}>
            <C p={[x, 8.7, z]} r={0.16} h={4.4} m={m.wood} slim />
            {span(7, 0, 5.4).map((a) => (
              <mesh key={a} geometry={own.leaf} position={[x, 13.1, z]} rotation={[0.35, a, 0, 'YXZ']} material={city.garden} />
            ))}
          </group>
        ))}
        {([[12, -1], [17, -5], [22, -2]] as const).map(([x, z]) => (
          <B key={x} p={[x, 9.1, z]} s={[3.4, 0.9, 2.2]} m={city.garden} />
        ))}
      </Merged>
      <Letters text="HAVELI STAYS" color="#ffd08a" width={24} p={[0, 52, -6.7]} />
    </Site>
  )
}

const ARENA = { x: 0, z: -22, rx: 27, rz: 15.8 }
const PEOPLE = ['#e8eaf0', '#c2185b', '#f2a922', '#1f618d', '#16a085', '#7d3c98', '#d35400', '#34495e', '#c0392b']

/** The Mela Live bowl: open to the sky, with a packed house in front of a stage that never goes dark. */
export function Arena({ category, crowd }: { category: Category; crowd: number }) {
  const { city, sandstoneWide } = useMats()
  const beams = useRef<THREE.Group>(null)
  const own = useMemo(() => {
    // Seats climb from the floor to the rim, then the wall drops to the street.
    const profile = [[0.46, 0.5], [0.9, 9.4], [0.97, 9.6], [0.985, 11.4], [1, 11.4], [1.02, 0]].map(([x, y]) => new THREE.Vector2(x, y))
    return {
      // The seating stops either side of the stage (west); the outer wall goes all the way round.
      bowl: new THREE.LatheGeometry(profile.slice(0, 5), 64, Math.PI * 1.5 + 0.5, Math.PI * 2 - 1),
      wall: new THREE.LatheGeometry(profile.slice(4), 64),
      boards: new THREE.MeshBasicMaterial({ color: '#54349c' }),
      seats: new THREE.MeshStandardMaterial({ color: '#3d3467', roughness: 0.9, side: THREE.DoubleSide }),
      rim: new THREE.TorusGeometry(1, 0.007, 6, 80).rotateX(Math.PI / 2),
      floor: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
      person: join([
        painted(new THREE.BoxGeometry(0.46, 0.75, 0.3).translate(0, 0.5, 0), '#ffffff'),
        painted(new THREE.SphereGeometry(0.15, 6, 5).translate(0, 1.04, 0), '#8d5524'),
        painted(new THREE.BoxGeometry(0.1, 0.6, 0.1).translate(0.24, 1.05, 0.06), '#a0673a'),
      ]),
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
      phone: new THREE.BoxGeometry(0.12, 0.12, 0.04),
      cone: new THREE.CylinderGeometry(0.15, 2.6, 34, 20, 1, true).translate(0, -17, 0).rotateX(Math.PI),
      beam: new THREE.ShaderMaterial({
        uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; varying float vFace; varying float vId; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); vId = modelMatrix[3].z; gl_Position = projectionMatrix * mv; }',
        fragmentShader: `
          uniform float uPower; uniform float uTime; varying vec2 vUv; varying float vFace; varying float vId;
          void main() {
            vec3 c = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + vId * 0.9 + uTime * 0.35);
            float along = clamp(vUv.y, 0.0, 1.0);
            gl_FragColor = vec4(c * uPower * pow(along, 1.6) * smoothstep(0.0, 0.8, vFace), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    }
  }, [])
  useDisposeOnUnmount(own)

  const people = useMemo(() => {
    const rand = seededRandom(77)
    const m: THREE.Matrix4[] = []
    const colors: string[] = []
    const phones: THREE.Matrix4[] = []
    for (let i = 0; i < crowd; i++) {
      // Everyone looks west, at the stage; nobody sits behind it.
      const a = (rand() - 0.5) * Math.PI * 1.55
      const onFloor = rand() < 0.3
      const r = onFloor ? Math.sqrt(rand()) * 0.4 : 0.5 + Math.floor(rand() * 9) * 0.044
      const x = ARENA.x + Math.cos(a) * r * ARENA.rx + (onFloor ? 2 : 0)
      const z = ARENA.z + Math.sin(a) * r * ARENA.rz
      const y = onFloor ? 0.5 : 0.5 + ((r - 0.46) / 0.44) * 8.9
      const yaw = Math.atan2(-12 - x, ARENA.z - z)
      m.push(mat4([x, y, z], yaw, 0.95 + rand() * 0.25))
      colors.push(PEOPLE[Math.floor(rand() * PEOPLE.length)])
      if (rand() < 0.16) phones.push(mat4([x + Math.sin(yaw) * 0.3, y + 1.5, z + Math.cos(yaw) * 0.3], yaw))
    }
    // The band: singer in front, four behind.
    for (const [x, z] of [[-12.4, 0], [-14.2, -3.4], [-14.2, 3.4], [-16, -1.6], [-16, 1.6]]) {
      m.push(mat4([x, 1.95, ARENA.z + z], Math.PI / 2, 1.7))
      colors.push('#ffd27a')
    }
    return { m, colors, phones }
  }, [crowd])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    own.beam.uniforms.uPower.value = 0.06 + dayLive.glow * 0.75
    own.beam.uniforms.uTime.value = t
    beams.current?.children.forEach((b, i) => b.rotation.set(Math.sin(t * 0.5 + i * 1.1) * 0.5, 0, -0.35 + Math.sin(t * 0.37 + i * 2.1) * 0.4))
  })

  return (
    <Site category={category}>
      <Merged>
        <mesh geometry={own.bowl} position={[ARENA.x, 0, ARENA.z]} scale={[ARENA.rx, 1, ARENA.rz]} material={own.seats} />
        <mesh geometry={own.wall} position={[ARENA.x, 0, ARENA.z]} scale={[ARENA.rx, 1, ARENA.rz]} material={own.seats} />
        <mesh geometry={own.floor} position={[ARENA.x, 0.45, ARENA.z]} scale={[ARENA.rx * 0.5, 1, ARENA.rz * 0.5]} material={city.black} />
        {[1.2, 3.4, 5.6, 7.8, 10].map((y, i) => (
          <mesh key={y} geometry={own.rim} position={[ARENA.x, y, ARENA.z]} scale={[ARENA.rx * 1.025, 8, ARENA.rz * 1.025]} material={i % 2 ? city.shopNeon.events : city.neonViolet} />
        ))}
        <mesh geometry={own.rim} position={[ARENA.x, 11.5, ARENA.z]} scale={[ARENA.rx, 14, ARENA.rz]} material={city.neonCyan} />
        {/* Gatehouses that tie the bowl to the street */}
        {SIDES.map((s) => (
          <group key={s}>
            <B p={[s * 16, 3.4, 0]} s={[19, 6.8, 7]} m={sandstoneWide} />
            <B p={[s * 16, 6.95, 0]} s={[19.4, 0.3, 7.4]} m={city.black} />
            <B p={[s * 16, 7.15, 3.7]} s={[19.4, 0.14, 0.14]} m={city.shopNeon.events} />
            {span(4, 8.6, 23.4).map((x) => (
              <mesh key={x} geometry={archGeo(2.4, 4.6)} position={[s * x, 0.2, 3.53]} material={city.window} />
            ))}
          </group>
        ))}
        {/* Stage */}
        <B p={[-15, 1.1, ARENA.z]} s={[8, 1.6, 15]} m={city.black} />
        <B p={[-14.6, 1.92, ARENA.z]} s={[6.6, 0.06, 14.4]} m={own.boards} />
        <B p={[-11, 1.95, ARENA.z]} s={[0.12, 0.12, 15]} m={city.neonCyan} />
        <B p={[-18.2, 6, ARENA.z]} s={[0.8, 8.6, 14.4]} m={city.black} />
        {SIDES.map((s) => (
          <group key={s}>
            <C p={[-11.4, 0, ARENA.z + s * 7.6]} r={0.22} h={13} m={city.steel} slim />
            <C p={[-18.4, 0, ARENA.z + s * 7.6]} r={0.22} h={13} m={city.steel} slim />
            <B p={[-14.9, 13, ARENA.z + s * 7.6]} s={[7.4, 0.45, 0.45]} m={city.steel} />
            <B p={[-12.4, 3.6, ARENA.z + s * 6.4]} s={[1.5, 3.4, 1.6]} m={city.black} />
          </group>
        ))}
        {[-11.4, -18.4].map((x) => (
          <B key={x} p={[x, 13, ARENA.z]} s={[0.45, 0.45, 15.6]} m={city.steel} />
        ))}
        {span(6, -6, 6).map((z) => (
          <B key={z} p={[-11.4, 12.6, ARENA.z + z]} s={[0.4, 0.4, 0.4]} m={city.lamp} />
        ))}
      </Merged>
      <Instances geometry={own.person} material={own.cloth} matrices={people.m} colors={people.colors} shadows={false} />
      <Instances geometry={own.phone} material={city.lamp} matrices={people.phones} shadows={false} />
      <group ref={beams}>
        {span(6, -6, 6).map((z) => (
          <mesh key={z} geometry={own.cone} position={[-11.4, 12.8, ARENA.z + z]} material={own.beam} renderOrder={3} raycast={() => undefined} />
        ))}
      </group>
      <Letters text="MELA LIVE ARENA" color="#d9c2ff" width={22} p={[0, 13.4, -5]} />
    </Site>
  )
}
