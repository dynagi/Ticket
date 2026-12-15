// Walking the aisle. Where a person can stand inside the aircraft, what they bump into, and what
// seat they are standing beside — all of it worked out from the seating plan, so it stays true for
// a narrow body and a wide body alike.

import { acrossCabin, AISLE, type AirSeat, type CabinPlan } from '../data/cabin'

/** Eye-level of the chase camera inside the tube, and how far back it rides. */
export const CABIN_BOOM = { back: 2.6, up: 1.72, aim: 1.25, low: 0.9 }
/** How close you must be to a seat to be offered it. */
export const CABIN_REACH = 1.15
/** Half the width of a person, for bumping into seat rows. */
const SHOULDER = 0.26
/** Clear floor ahead of the first row and behind the last, for the galleys. */
const ENDS = 1.6

export interface Aisle {
  /** Centre of the aisle, across the cabin. */
  x: number
  /** Half its width, less a little so you brush past the seats rather than through them. */
  half: number
}

/** The aisles of an aircraft, read off the widest class's layout. */
export function aislesOf(plan: CabinPlan): Aisle[] {
  // The class with the most seats across tells us where the aisles run for the whole tube.
  const widest = plan.classes.reduce((best, k) =>
    acrossCabin(k.layout, k.wide).length > acrossCabin(best.layout, best.wide).length ? k : best,
  )
  const slots = [...widest.layout]
  const total = slots.reduce((n, c) => n + (c === ' ' ? AISLE : widest.wide), 0)
  let at = -total / 2
  const out: Aisle[] = []
  for (const c of slots) {
    const w = c === ' ' ? AISLE : widest.wide
    if (c === ' ') out.push({ x: at + w / 2, half: AISLE / 2 - 0.04 })
    at += w
  }
  return out
}

/** How far down the cabin a person may walk. */
export function cabinRun(plan: CabinPlan) {
  return { from: -ENDS, to: plan.length + ENDS }
}

/** Where a person may stand: in an aisle, between the galleys at either end. */
export function standableInCabin(plan: CabinPlan, x: number, z: number, aisles = aislesOf(plan)) {
  const run = cabinRun(plan)
  if (z < run.from || z > run.to) return false
  // The galleys at either end are open across the whole tube.
  const open = z < 0.2 || z > plan.length - 0.2
  if (open) return Math.abs(x) < plan.width / 2 - SHOULDER
  return aisles.some((a) => Math.abs(x - a.x) <= a.half - SHOULDER + 0.06)
}

/** A step along the aisle, sliding along the seat rows rather than stopping dead against them. */
export function walkCabin(plan: CabinPlan, x: number, z: number, dx: number, dz: number, aisles = aislesOf(plan)) {
  let nx = x
  let nz = z
  if (standableInCabin(plan, x + dx, z, aisles)) nx = x + dx
  if (standableInCabin(plan, nx, z + dz, aisles)) nz = z + dz
  else if (standableInCabin(plan, x, z + dz, aisles)) {
    nx = x
    nz = z + dz
  }
  return { x: nx, z: nz }
}

/** Where a person starts: in the forward galley, facing aft down the aisle. */
export function cabinDoor(plan: CabinPlan) {
  const aisles = aislesOf(plan)
  return { x: aisles[0]?.x ?? 0, z: -ENDS + 0.4, angle: 0 }
}

/** The free seat a person is standing beside, if any: nearest first, and only within reach. */
export function seatBeside(plan: CabinPlan, x: number, z: number): AirSeat | null {
  let best: AirSeat | null = null
  let away = CABIN_REACH
  for (const seat of plan.seats) {
    if (seat.taken) continue
    const d = Math.hypot(seat.x - x, seat.z - z)
    if (d < away) {
      away = d
      best = seat
    }
  }
  return best
}

/** The chase camera inside the tube: behind the shoulder, pulled in where the galley wall is. */
export function cabinChase(plan: CabinPlan, x: number, z: number, angle: number) {
  const run = cabinRun(plan)
  const backX = -Math.sin(angle)
  const backZ = -Math.cos(angle)
  let reach = CABIN_BOOM.back
  while (reach > 0.4) {
    const cz = z + backZ * reach
    if (cz > run.from - 0.6 && cz < run.to + 0.6) break
    reach -= 0.3
  }
  return {
    pos: [x + backX * reach, CABIN_BOOM.up, z + backZ * reach] as [number, number, number],
    aim: [x + Math.sin(angle) * 2, CABIN_BOOM.aim, z + Math.cos(angle) * 2] as [number, number, number],
    reach,
  }
}
