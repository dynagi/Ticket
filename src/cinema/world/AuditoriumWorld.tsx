// Inside the hall: the screen at the far end with the trailer on it, curtains either side, and
// rows of seats climbing away from it. Click a seat to choose it, or sit in one and see what the
// screen looks like from there.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { allSeats, type SeatClass, type SeatPlan } from '../../data/cinema/seats'
import type { Movie } from '../../data/cinema/types'
import { HALL, hallView, rowY, rowZ, SEAT, seatAt, viewFrom } from './auditorium'
import { booking, useBooking } from './booking'
import { BigScreen, flat, makeText, Ready, useCleanScene, useOwn, useWide } from './parts'
import { makeSolid } from './solid'

/** Seat colours: free, by class; then taken, chosen and pointed at. */
const CLASS_COLOUR: Record<SeatClass, string> = { classic: '#4b3a8f', prime: '#6c3bff', recliner: '#b8559f' }
const TAKEN = '#2b2742'
const CHOSEN = '#ffc83d'
const OVER = '#3EE6D2'

const useKit = () =>
  useOwn(() => ({
    wall: makeSolid('#1b1140', '#3a2470', { tall: 12 }),
    step: makeSolid('#241845', '#3b2a63', { tall: 6 }),
    curtain: makeSolid('#4a0f33', '#a52a6b', { tall: 12 }),
    ceiling: flat('#140c2e'),
    rail: flat('#ffc83d'),
    exit: flat('#4bd98a'),
    dark: flat('#0d0823'),
  }))
type Kit = ReturnType<typeof useKit>

// ------------------------------------------------------------------ The room

function Room({ own }: { own: Kit }) {
  const { halfWidth, screenZ, backZ, ceiling, screen } = HALL
  const depth = backZ - screenZ
  const midZ = (backZ + screenZ) / 2
  return (
    <>
      {/* Side walls, with a band of acoustic panels. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * halfWidth, ceiling / 2, midZ]} material={own.wall}>
          <boxGeometry args={[0.4, ceiling, depth]} />
        </mesh>
      ))}
      {/* The wall behind the screen, and the one behind you. */}
      <mesh position={[0, ceiling / 2, screenZ - 0.5]} material={own.dark}>
        <boxGeometry args={[halfWidth * 2, ceiling, 0.4]} />
      </mesh>
      <mesh position={[0, ceiling / 2, backZ]} material={own.wall}>
        <boxGeometry args={[halfWidth * 2, ceiling, 0.4]} />
      </mesh>
      <mesh position={[0, ceiling, midZ]} rotation-x={Math.PI / 2} material={own.ceiling}>
        <planeGeometry args={[halfWidth * 2, depth]} />
      </mesh>
      {/* The screen's frame and the masking round it. */}
      <mesh position={[0, screen.sill + screen.h / 2, screenZ - 0.2]} material={own.dark}>
        <boxGeometry args={[screen.w + 1.2, screen.h + 1.2, 0.3]} />
      </mesh>
      {/* Curtains, drawn back either side. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (screen.w / 2 + 1.6), screen.sill + screen.h / 2, screenZ + 0.3]} material={own.curtain}>
          <boxGeometry args={[2.4, screen.h + 1.8, 0.7]} />
        </mesh>
      ))}
      {/* A pelmet over the screen. */}
      <mesh position={[0, screen.sill + screen.h + 1.1, screenZ + 0.3]} material={own.curtain}>
        <boxGeometry args={[screen.w + 4.4, 1.3, 0.7]} />
      </mesh>
    </>
  )
}

/** The stepped floor each row stands on, and the strip lights along the gangways. */
function Floor({ plan, own }: { plan: SeatPlan; own: Kit }) {
  const steps = useRef<THREE.InstancedMesh>(null)
  const list = useMemo(() => {
    const q = new THREE.Quaternion()
    return plan.rows.map((r) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(0, rowY(r.rowAt) - 0.1, rowZ(r.rowAt)),
        q,
        new THREE.Vector3(HALL.halfWidth * 2 - 0.4, 0.2 + SEAT.rise, SEAT.depth * 1.42),
      ),
    )
  }, [plan])
  useLayoutEffect(() => {
    const m = steps.current
    if (!m) return
    list.forEach((x, i) => m.setMatrixAt(i, x))
    m.instanceMatrix.needsUpdate = true
  }, [list])
  return (
    <>
      <instancedMesh key={list.length} ref={steps} args={[undefined, undefined, Math.max(1, list.length)]} material={own.step} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
      {/* The floor in front of the first row. */}
      <mesh position={[0, -0.1, HALL.screenZ + 2.4]} material={own.step}>
        <boxGeometry args={[HALL.halfWidth * 2 - 0.4, 0.2, 6]} />
      </mesh>
      {/* Little lights up each gangway, so the steps can be seen in the dark. */}
      {plan.aisles.map((a) => {
        const x = (a - (plan.width - 1) / 2) * SEAT.pitch
        return plan.rows.map((r) => (
          <mesh key={`${a}-${r.rowAt}`} position={[x, rowY(r.rowAt) + 0.06, rowZ(r.rowAt)]} rotation-x={-Math.PI / 2} material={own.rail}>
            <circleGeometry args={[0.1, 10]} />
          </mesh>
        ))
      })}
    </>
  )
}

/** Every seat in the hall, in one mesh, coloured by what has happened to it. */
function Seats({ plan, still }: { plan: SeatPlan; still: boolean }) {
  const backs = useRef<THREE.InstancedMesh>(null)
  const bases = useRef<THREE.InstancedMesh>(null)
  const seats = useMemo(() => allSeats(plan), [plan])
  const shape = useMemo(() => {
    const q = new THREE.Quaternion()
    const backList: THREE.Matrix4[] = []
    const baseList: THREE.Matrix4[] = []
    for (const s of seats) {
      const [x, y, z] = seatAt(plan, s)
      const wide = (s.couple ? 1.86 : 1) * SEAT.width
      // The back, which is also what you click.
      backList.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.62, z + 0.22), q, new THREE.Vector3(wide, 0.92, 0.22)))
      // The cushion.
      baseList.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.42, z - 0.05), q, new THREE.Vector3(wide, 0.2, 0.62)))
    }
    return { backList, baseList }
  }, [plan, seats])

  // Colours are set from the store without rebuilding anything.
  const paint = useRef<() => void>(() => undefined)
  useLayoutEffect(() => {
    for (const [ref, list] of [[backs, shape.backList], [bases, shape.baseList]] as const) {
      const m = ref.current
      if (!m) continue
      list.forEach((x, i) => m.setMatrixAt(i, x))
      m.instanceMatrix.needsUpdate = true
    }
    const colour = new THREE.Color()
    paint.current = () => {
      const { chosen, over } = booking.get()
      const picked = new Set(chosen)
      seats.forEach((s, i) => {
        const hex = s.taken ? TAKEN : picked.has(s.id) ? CHOSEN : over === s.id ? OVER : CLASS_COLOUR[s.kind]
        colour.set(hex)
        backs.current?.setColorAt(i, colour)
        bases.current?.setColorAt(i, colour.clone().multiplyScalar(s.taken ? 1 : 0.72))
      })
      if (backs.current?.instanceColor) backs.current.instanceColor.needsUpdate = true
      if (bases.current?.instanceColor) bases.current.instanceColor.needsUpdate = true
    }
    paint.current()
  }, [shape, seats])
  // Repaint whenever the choice changes, without re-rendering the hall.
  useEffect(() => booking.watch(() => paint.current()), [])

  const hit = (e: { instanceId?: number }) => (e.instanceId === undefined ? null : seats[e.instanceId] ?? null)
  return (
    <>
      <instancedMesh
        key={`b${seats.length}`}
        ref={backs}
        args={[undefined, undefined, Math.max(1, seats.length)]}
        frustumCulled={false}
        onPointerMove={(e) => {
          e.stopPropagation()
          const s = hit(e)
          if (booking.get().over !== (s?.id ?? null)) booking.set({ over: s && !s.taken ? s.id : null })
          document.body.style.cursor = s && !s.taken ? 'pointer' : ''
        }}
        onPointerOut={() => {
          booking.set({ over: null })
          document.body.style.cursor = ''
        }}
        onClick={(e) => {
          if (e.delta > 6) return
          e.stopPropagation()
          const s = hit(e)
          if (s) booking.toggle(s)
        }}
      >
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`s${seats.length}`} ref={bases} args={[undefined, undefined, Math.max(1, seats.length)]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <RowLetters plan={plan} still={still} />
    </>
  )
}

/** The row letter at the end of each row, as in a real hall. */
function RowLetters({ plan, still }: { plan: SeatPlan; still: boolean }) {
  const maps = useMemo(
    () =>
      plan.rows.map((r) =>
        makeText(64, 64, (c) => {
          c.fillStyle = '#8f7bd8'
          c.font = '800 46px Sora, system-ui, sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(r.name, 32, 34)
        }),
      ),
    [plan],
  )
  useEffect(() => () => maps.forEach((m) => m.dispose()), [maps])
  void still
  return (
    <>
      {plan.rows.map((r, i) =>
        [-1, 1].map((s) => (
          <sprite key={`${r.name}${s}`} position={[s * (HALL.halfWidth - 1.1), rowY(r.rowAt) + 0.8, rowZ(r.rowAt)]} scale={[0.6, 0.6, 1]}>
            <spriteMaterial map={maps[i]} toneMapped={false} transparent depthWrite={false} />
          </sprite>
        )),
      )}
    </>
  )
}

// ------------------------------------------------------------------ The camera

/** Moves between the whole-hall view and the view from a seat. */
function Look({ plan, still }: { plan: SeatPlan; still: boolean }) {
  const camera = useThree((s) => s.camera)
  const wide = useWide()
  const sitting = useBooking((s) => s.sitting)
  const goal = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 46 })
  const now = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 46, started: false })

  useEffect(() => {
    const seat = sitting ? allSeats(plan).find((s) => s.id === sitting) : null
    const whole = hallView(wide)
    const shot = seat ? viewFrom(plan, seat) : whole
    goal.current.pos.set(...shot.pos)
    goal.current.look.set(...shot.look)
    // Sitting down feels closer, so the view opens up a little.
    goal.current.fov = seat ? (wide ? 62 : 72) : whole.fov
    if (!now.current.started) {
      now.current.started = true
      now.current.pos.copy(goal.current.pos)
      now.current.look.copy(goal.current.look)
      now.current.fov = goal.current.fov
      // Come in from behind the back row on the first look.
      if (!seat) now.current.pos.z += 9
    }
  }, [sitting, plan, wide])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const ease = still ? 1 : Math.min(1, dt * 3.4)
    now.current.pos.lerp(goal.current.pos, ease)
    now.current.look.lerp(goal.current.look, ease)
    now.current.fov += (goal.current.fov - now.current.fov) * ease
    const cam = camera as THREE.PerspectiveCamera
    cam.position.copy(now.current.pos)
    cam.lookAt(now.current.look)
    if (Math.abs(cam.fov - now.current.fov) > 0.01) {
      cam.fov = now.current.fov
      cam.updateProjectionMatrix()
    }
  })
  return null
}

/** Where the camera waits while the seat plan is still coming. */
function FirstLook() {
  const camera = useThree((s) => s.camera)
  const wide = useWide()
  useEffect(() => {
    const shot = hallView(wide)
    camera.position.set(...shot.pos)
    camera.lookAt(...shot.look)
  }, [camera, wide])
  return null
}

// ------------------------------------------------------------------ The world

export default function AuditoriumWorld({ movie, still, desktop }: { movie: Movie | null; still: boolean; desktop: boolean }) {
  const plan = useBooking((s) => s.plan)
  const dark = useBooking((s) => s.dark)
  const own = useKit()
  const camera = useThree((s) => s.camera)
  useCleanScene('#0b0722')

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const was = { fov: cam.fov, near: cam.near, far: cam.far }
    cam.near = 0.25
    cam.far = 220
    cam.updateProjectionMatrix()
    return () => {
      Object.assign(cam, was)
      cam.updateProjectionMatrix()
    }
  }, [camera])

  const { screen, screenZ } = HALL
  return (
    <>
      <Room own={own} />
      {/* The seats arrive with the show's seat plan, a moment after the room itself. */}
      {plan && <Floor plan={plan} own={own} />}
      {plan && <Seats plan={plan} still={still} />}
      <BigScreen
        url={movie?.backdropUrl ?? null}
        size={[screen.w, screen.h]}
        bend={1.2}
        melt={0.02}
        position={[0, screen.sill + screen.h / 2, screenZ + 0.05]}
        clip={desktop ? movie?.screenClip : null}
        plays={() => true}
        dim={() => (dark ? 1 : 0.82)}
        still={still}
      />
      {/* Exit signs over the gangways. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (HALL.halfWidth - 0.6), 3.4, HALL.backZ - 1.2]} material={own.exit}>
          <boxGeometry args={[0.1, 0.46, 1.1]} />
        </mesh>
      ))}
      {plan && <Look plan={plan} still={still} />}
      {!plan && <FirstLook />}
      <Ready />
    </>
  )
}
