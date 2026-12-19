// The platforms: two islands of concrete with yellow edges, the four tracks either side of them on
// their ballast, buffer stops at the concourse end, iron sheds over the first stretch, and the
// trains. The visitor's train stands at its platform with every coach numbered and the coach
// position board hung over the edge; the others are the evening's other departures.

import { useMemo } from 'react'
import Merged from '../../scene/Merged'
import type { AirMats } from '../../air/world/mats'
import { B, C, Words } from '../../air/world/parts'
import { trainsOn, type Train } from '../data/trains'
import { useRail } from '../store'
import type { RailMats } from './mats'
import { BUFFERS, coachFor, coachZ, COLUMN_EVERY, islandOf, PLATFORM, SHED_LENGTH, TRACKS } from './station'
import TrainModel, { RAIL_Y } from './TrainModel'

const LENGTH = PLATFORM.length + 40
const MID = PLATFORM.from - LENGTH / 2

/** The ground, the ballast and the rails of all four tracks, and the buffer stops at their ends. */
function Tracks({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  return (
    <Merged>
      <B p={[0, RAIL_Y - 0.32, MID]} s={[60, 0.2, LENGTH]} m={rm.road} />
      {Object.values(TRACKS).map((x) => (
        <group key={x}>
          <mesh position={[x, RAIL_Y - 0.17, MID]} rotation-x={-Math.PI / 2} material={rm.ballast}>
            <planeGeometry args={[3.2, LENGTH]} />
          </mesh>
          {[-0.84, 0.84].map((dx) => <B key={dx} p={[x + dx, RAIL_Y - 0.08, MID]} s={[0.08, 0.16, LENGTH]} m={rm.rail} />)}
          {/* A buffer stop: a steel frame with two sprung buffers, painted in warning stripes. */}
          <B p={[x, RAIL_Y + 0.5, BUFFERS + 0.9]} s={[2.6, 1.2, 0.6]} m={rm.edge} />
          {[-0.9, 0.9].map((dx) => <C key={dx} p={[x + dx, RAIL_Y + 0.75, BUFFERS + 0.45]} r={0.2} h={0.4} m={mats.steel} />)}
          <B p={[x, RAIL_Y + 1.25, BUFFERS + 0.9]} s={[2.4, 0.2, 0.62]} m={rm.cloth} />
        </group>
      ))}
    </Merged>
  )
}

/** The two islands, with their edges, the sheds over them, and the lights under the sheds. */
function Islands({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  const columns = useMemo(() => {
    const out: number[] = []
    for (let z = PLATFORM.from - 8; z > PLATFORM.from - SHED_LENGTH; z -= COLUMN_EVERY) out.push(z)
    return out
  }, [])
  const shedMid = PLATFORM.from - SHED_LENGTH / 2
  return (
    <Merged>
      {PLATFORM.centres.map((c) => (
        <group key={c}>
          <mesh position={[c, -PLATFORM.height / 2, PLATFORM.from - PLATFORM.length / 2]} material={rm.concrete} receiveShadow>
            <boxGeometry args={[PLATFORM.half * 2, PLATFORM.height, PLATFORM.length]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <B p={[c + s * (PLATFORM.half - 0.3), 0.005, PLATFORM.from - PLATFORM.length / 2]} s={[0.14, 0.012, PLATFORM.length]} m={rm.edge} />
              <B p={[c + s * (PLATFORM.half - 0.02), -0.06, PLATFORM.from - PLATFORM.length / 2]} s={[0.06, 0.14, PLATFORM.length]} m={rm.limestone} />
            </group>
          ))}
          {/* The shed: a butterfly roof on iron columns, each with a bracket either side. */}
          {[-1, 1].map((s) => (
            <mesh key={`r${s}`} position={[c + s * 3.4, 7.15, shedMid]} rotation-z={s * 0.09} material={rm.canopy}>
              <boxGeometry args={[6.9, 0.08, SHED_LENGTH]} />
            </mesh>
          ))}
          <B p={[c, 6.82, shedMid]} s={[0.4, 0.3, SHED_LENGTH]} m={rm.iron} />
          {[-1, 1].map((s) => <B key={`l${s}`} p={[c + s * 2.6, 6.95, shedMid]} s={[0.16, 0.06, SHED_LENGTH - 6]} m={mats.glow} />)}
          {columns.map((z) => (
            <group key={z} position={[c, 0, z]}>
              <C p={[0, 3.4, 0]} r={0.17} h={6.8} m={rm.iron} sides={10} />
              <C p={[0, 0.25, 0]} r={0.32} h={0.5} m={rm.iron} sides={10} />
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * 1.8, 6.45, 0]} rotation-z={s * -0.32} material={rm.iron}>
                  <boxGeometry args={[3.8, 0.14, 0.14]} />
                </mesh>
              ))}
            </group>
          ))}
          {/* Benches between the columns, on the side away from the walk. */}
          {columns.filter((_, i) => i % 2 === 1 && i < 10).map((z) => (
            <group key={`b${z}`} position={[c, 0, z + COLUMN_EVERY / 2]}>
              <B p={[0, 0.45, 0]} s={[0.5, 0.06, 2.2]} m={rm.teak} />
              <B p={[0, 0.22, 0]} s={[0.4, 0.44, 0.1]} m={rm.iron} />
            </group>
          ))}
        </group>
      ))}
    </Merged>
  )
}

/** The coach position board over the edge of the platform: a lit box over each coach's place. */
function CoachBoards({ train, mine, mats, rm }: { train: Train; mine: string | null; mats: AirMats; rm: RailMats }) {
  const { centre, side } = islandOf(train.platform)
  const x = centre + side * (PLATFORM.half - 0.6)
  const n = train.rake.length
  // Only as far down as the shed goes: past it there is nothing to hang a board from.
  const coaches = train.rake.map((c, i) => ({ c, i, z: coachZ(n, i) })).filter((k) => k.z > PLATFORM.from - SHED_LENGTH + 6)
  return (
    <group>
      <Merged>
        {coaches.map(({ z, c }) => (
          <group key={`${c.id}${z}`} position={[x, 0, z]}>
            <C p={[0, 5.6, 0]} r={0.025} h={2.4} m={mats.steel} />
            <B p={[0, 4.15, 0]} s={[0.18, 0.62, 1.3]} m={rm.led} />
          </group>
        ))}
      </Merged>
      {coaches.map(({ z, c }) => {
        const me = c.id === mine
        return (
          <group key={`w${c.id}${z}`}>
            {[-1, 1].map((f) => (
              <Words
                key={f}
                text={c.id}
                p={[x + f * 0.1, 4.15, z]}
                r={f * Math.PI / 2}
                height={0.44}
                color={me ? '#3EE6D2' : c.klass ? '#ff9a1f' : '#9a8a70'}
                glow={me ? 2.4 : 1.4}
              />
            ))}
          </group>
        )
      })}
    </group>
  )
}

/** Platform numbers over the head of each island, facing the concourse. */
function Heads() {
  return (
    <>
      {PLATFORM.centres.map((c) => {
        const [a, b] = Object.entries(TRACKS).filter(([, x]) => Math.sign(x - c) !== 0 && Math.abs(x - c) < 7).map(([pf]) => pf)
        return (
          <group key={c} position={[c, 5.3, PLATFORM.from - 1]}>
            <Words text={`← ${a}`} p={[-1.6, 0, 0]} height={0.9} color="#ffd27a" glow={1.6} />
            <Words text={`${b} →`} p={[1.6, 0, 0]} height={0.9} color="#ffd27a" glow={1.6} />
          </group>
        )
      })}
    </>
  )
}

/** Everything north of the concourse. */
export default function Platforms({ rm, mats, lite }: { rm: RailMats; mats: AirMats; lite: boolean }) {
  const train = useRail((s) => s.train)
  const klass = useRail((s) => s.klass)
  const coachId = useRail((s) => s.coach)
  const day = useRail((s) => s.day)
  const mine = train ? coachFor({ train, klass, coach: coachId }) : null
  // The other platforms hold the evening's other departures, so the station is never empty.
  const others = useMemo(() => {
    const all = trainsOn(day).filter((t) => t.number !== train?.number)
    const free = Object.keys(TRACKS).map(Number).filter((pf) => pf !== train?.platform)
    return free.slice(0, lite ? 1 : 3).map((pf, i) => ({ ...all[(i * 5 + 3) % all.length], platform: pf }))
  }, [day, train?.number, train?.platform, lite])
  return (
    <group>
      <Tracks rm={rm} mats={mats} />
      <Islands rm={rm} mats={mats} />
      <Heads />
      {train && (
        <>
          <TrainModel train={train} x={TRACKS[train.platform]} mats={mats} full mine={mine} side={islandOf(train.platform).centre > TRACKS[train.platform] ? 1 : -1} />
          <CoachBoards train={train} mine={mine} mats={mats} rm={rm} />
        </>
      )}
      {others.map((t) => (
        <TrainModel key={`${t.number}-${t.platform}`} train={t} x={TRACKS[t.platform]} mats={mats} full={false} side={1} cap={lite ? 6 : 10} />
      ))}
    </group>
  )
}
