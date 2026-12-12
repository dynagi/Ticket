import { useMats } from '../materials'
import Merged from '../Merged'
import { Chhatri, Finial } from '../parts'
import { archGeo, onionGeo } from '../utils'
import { GATES } from './layout'

/** The old city gates, kept as lit gateways between the bazaar and the new city. */
export default function CityGates() {
  return (
    <>
      {GATES.map((g, i) => (
        <group key={i} position={g.position} rotation-y={g.rotationY}>
          <Merged>
            <Gate />
          </Merged>
        </group>
      ))}
    </>
  )
}

/** A Jaipur-style city gate. Local +z faces into the city. */
function Gate() {
  const m = useMats()
  const { city } = m
  const pink = m.sandstoneWide
  return (
    <group>
      {/* Central block with the arch, open on both faces */}
      <mesh position={[0, 6.5, 0]} material={pink}>
        <boxGeometry args={[11, 13, 5]} />
      </mesh>
      {[1, -1].map((s) => (
        <group key={s} rotation-y={s > 0 ? 0 : Math.PI}>
          <mesh position={[0, 0.02, 2.52]} geometry={archGeo(5.2, 8.4)} material={m.shade} />
          <mesh position={[0, 5.8, 2.56]} material={m.gold}>
            <torusGeometry args={[2.6, 0.16, 8, 32, Math.PI]} />
          </mesh>
          <mesh position={[0, 5.8, 2.6]} material={city.neonSaffron}>
            <torusGeometry args={[2.86, 0.05, 6, 40, Math.PI]} />
          </mesh>
          {[-2.6, 2.6].map((x) => (
            <mesh key={x} position={[x, 2.9, 2.56]} material={m.carved}>
              <boxGeometry args={[0.4, 5.8, 0.2]} />
            </mesh>
          ))}
          {/* Jharokha above the arch */}
          <group position={[0, 10.3, 2.9]}>
            <mesh position={[0, -0.9, 0]} material={m.carved}>
              <boxGeometry args={[4.2, 0.2, 1]} />
            </mesh>
            <mesh material={m.marble}>
              <boxGeometry args={[3.8, 1.6, 0.8]} />
            </mesh>
            {[-1.2, 0, 1.2].map((x) => (
              <group key={x}>
                <mesh position={[x, -0.55, 0.41]} geometry={archGeo(0.75, 1.1)} material={city.window} />
                <mesh position={[x, 0.8, 0]} geometry={onionGeo(0.45, 0.7)} material={m.marble} />
              </group>
            ))}
          </group>
        </group>
      ))}
      <mesh position={[0, 13.2, 0]} material={m.carved}>
        <boxGeometry args={[11.6, 0.4, 5.6]} />
      </mesh>
      <mesh position={[0, 12.92, 0]} material={city.neonCyan}>
        <boxGeometry args={[11.3, 0.1, 5.3]} />
      </mesh>
      <Chhatri position={[-3.8, 13.4, 0]} scale={1.6} />
      <Chhatri position={[3.8, 13.4, 0]} scale={1.6} />
      <mesh position={[0, 13.4, 0]} geometry={onionGeo(1.6, 2.6)} material={m.marble} />
      <Finial position={[0, 15.9, 0]} scale={1.2} />

      {/* Flanking towers */}
      {[-7.5, 7.5].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 7.5, 0]} material={pink}>
            <cylinderGeometry args={[2.6, 3, 15, 16]} />
          </mesh>
          <mesh position={[0, 15.2, 0]} material={m.carved}>
            <cylinderGeometry args={[2.9, 2.7, 0.5, 16]} />
          </mesh>
          <mesh position={[0, 15.4, 0]} geometry={onionGeo(2.1, 3)} material={m.marble} />
          <Finial position={[0, 18.3, 0]} scale={1} />
        </group>
      ))}
    </group>
  )
}
