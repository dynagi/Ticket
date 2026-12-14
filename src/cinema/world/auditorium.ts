// The shape of an auditorium, in metres. The screen stands at the far end (-z) and the rows climb
// away from it, so every row looks over the one in front. Plain numbers only, so the 3D hall, the
// seat map and the view-from-your-seat camera all agree.

import type { Seat, SeatPlan } from '../../data/cinema/seats'

export const HALL = {
  /** Half the width of the room, and how far back it runs from the screen. */
  halfWidth: 15.5,
  screenZ: -17.5,
  backZ: 16,
  /** The screen itself. */
  screen: { w: 23, h: 10.4, sill: 1.9 },
  ceiling: 11.4,
}

/** Room taken by one seat, and by one row. */
export const SEAT = { pitch: 1.12, depth: 1.18, rise: 0.33, width: 0.95 }
/** The front row stands this far from the screen. */
const FRONT = 5.6
/** Where the floor of each row sits, counted from the screen. */
export const rowY = (rowAt: number) => rowAt * SEAT.rise
export const rowZ = (rowAt: number) => HALL.screenZ + FRONT + rowAt * SEAT.depth * 1.42

/** Where a seat stands on the floor of the hall. */
export function seatAt(plan: SeatPlan, seat: Seat): [x: number, y: number, z: number] {
  const middle = (plan.width - 1) / 2
  const x = (seat.colAt - middle) * SEAT.pitch * (seat.couple ? 1 : 1)
  return [x, rowY(seat.rowAt), rowZ(seat.rowAt)]
}

/** Where your eyes are when you sit in a seat, and what you would be looking at. */
export function viewFrom(plan: SeatPlan, seat: Seat) {
  const [x, y, z] = seatAt(plan, seat)
  return {
    pos: [x, y + 1.18, z - 0.1] as [number, number, number],
    look: [x * 0.22, HALL.screen.sill + HALL.screen.h * 0.45, HALL.screenZ] as [number, number, number],
  }
}

/** How much of the screen a seat sees: 1 dead centre, less from the edges and the front row. */
export function seatQuality(plan: SeatPlan, seat: Seat) {
  const [x, , z] = seatAt(plan, seat)
  const away = z - HALL.screenZ
  // Too close and you crane your neck; too far and the screen is small.
  const distance = 1 - Math.abs(away - (HALL.screen.w * 1.15)) / (HALL.screen.w * 1.6)
  const angle = 1 - Math.abs(Math.atan2(x, away)) / 0.72
  return Math.max(0, Math.min(1, distance * 0.45 + angle * 0.55))
}

/** A whole-hall view, for choosing seats: back of the room, looking down at the rows. */
export function hallView(wide: boolean) {
  return {
    pos: [0, 10.5 + (wide ? 0 : 3.4), HALL.backZ + (wide ? 8.5 : 15)] as [number, number, number],
    look: [0, 2.2, -2] as [number, number, number],
    fov: wide ? 46 : 58,
  }
}
