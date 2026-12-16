// What a seat is like to sit in, measured from the hall's own geometry: how far the screen is,
// how much of your view it fills, how far you look up and to the side, whether the head in
// front gets in the way, how far each speaker is, and a score that sums it up.

import type { TheatreLayout } from '../config/theatreLayout'
import type { Hall, Seat } from './buildSeats'

export type Vec3 = [number, number, number]

/** Speed of sound in air, metres a second. */
export const SOUND_SPEED = 343

const deg = (r: number) => (r * 180) / Math.PI
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Where your eyes are when you sit in a seat. */
export const eyeOf = (layout: TheatreLayout, seat: Pick<Seat, 'x' | 'y' | 'z'>): Vec3 => [seat.x, seat.y + layout.eye, seat.z + 0.12]

export interface SpeakerDistance {
  name: string
  metres: number
}

export interface SeatMetrics {
  eye: Vec3
  /** Straight-line distance to the screen plane. */
  distance: number
  /** How wide the screen looks, in degrees. */
  fov: number
  /** How far off the screen's centre line, in degrees. */
  offCentre: number
  /** How far you look up to the screen's centre, in degrees (negative is down). */
  lookUp: number
  /** Centimetres your sight line clears a seated head in front, at the screen's bottom edge. Null in the front row. */
  clearance: number | null
  /** Left, centre and right screen speakers and the subwoofer. */
  main: SpeakerDistance[]
  nearestLeft: number
  nearestRight: number
  nearestRear: number
  /** 20 to 99. */
  sound: number
  /** 30 to 99. */
  score: number
  /** Centimetres of knee room. */
  legroom: number
}

/** Every measurement for one seat. */
export function seatMetrics(layout: TheatreLayout, hall: Hall, seat: Seat): SeatMetrics {
  const scr = layout.screen
  const e = eyeOf(layout, seat)
  const d = e[2] - scr.z
  const fov = deg(2 * Math.atan(scr.width / 2 / d))
  const offCentre = deg(Math.atan(Math.abs(e[0]) / d))
  const lookUp = deg(Math.atan((scr.centreY - e[1]) / d))

  let clearance: number | null = null
  if (seat.row > 0) {
    const front = hall.rows[seat.row - 1]
    const headZ = front.z + 0.12
    const headY = front.y + layout.eye + 0.12
    // Where the line from your eye to the bottom of the screen passes over the row in front.
    const t = (e[2] - headZ) / (e[2] - scr.z)
    const lineY = e[1] + (scr.centreY - scr.height / 2 - e[1]) * t
    clearance = (lineY - headY) * 100
  }

  const main = layout.speakers.map((s) => ({ name: s.name, metres: dist(e, s.at) }))
  const sideWall = (side: -1 | 1) => Math.min(...layout.surrounds.filter((s) => !s.rear && s.side === side).map((s) => dist(e, s.at)))
  const nearestRear = Math.min(...layout.surrounds.filter((s) => s.rear).map((s) => dist(e, s.at)))

  const view =
    100 -
    Math.max(0, Math.abs(fov - 43) - 7) * 1.6 -
    offCentre * 1.1 -
    Math.max(0, lookUp - 12) * 2.2 -
    Math.max(0, -lookUp - 6) * 2 -
    (clearance !== null && clearance < 8 ? (8 - clearance) * 1.4 : 0)
  // The mix is set for a spot a little behind the middle of the hall.
  const sound = 100 - Math.hypot(e[0], e[2] - 3) * 6
  const score = Math.round(Math.max(30, Math.min(99, 0.6 * view + 0.4 * sound)))
  return {
    eye: e,
    distance: d,
    fov,
    offCentre,
    lookUp,
    clearance,
    main,
    nearestLeft: sideWall(-1),
    nearestRight: sideWall(1),
    nearestRear,
    sound: Math.round(Math.max(20, Math.min(99, sound))),
    score,
    legroom: Math.round((layout.tiers[seat.tier].pitch - 0.62) * 100),
  }
}

/** The highest-scoring free seat, in one tier or the whole hall. `avoid` is skipped if it can be. */
export function bestSeat(layout: TheatreLayout, hall: Hall, tier: string | null, avoid = -1): number {
  let best = -1
  let top = -Infinity
  for (const s of hall.seats) {
    if (s.booked || (tier && s.tier !== tier)) continue
    const m = seatMetrics(layout, hall, s).score + (s.index === avoid ? -50 : 0)
    if (m > top) {
      top = m
      best = s.index
    }
  }
  return best
}

/** How much sooner the nearer of the left and right speakers is heard, in milliseconds. */
export const arrivalGapMs = (left: number, right: number) => (Math.abs(left - right) / SOUND_SPEED) * 1000

export function balanceText(left: number, right: number): string {
  if (Math.abs(left - right) < 0.3) return 'Centred: the left and right speakers reach your ears together.'
  return `The ${left < right ? 'left' : 'right'} speaker is ${Math.abs(left - right).toFixed(1)} m closer, so its sound arrives ${arrivalGapMs(left, right).toFixed(1)} ms sooner.`
}

export const verdict = (score: number) =>
  score >= 90
    ? 'One of the best seats in the house'
    : score >= 78
      ? 'Great view and great sound'
      : score >= 62
        ? 'A good seat'
        : score >= 48
          ? 'Okay, with a few compromises'
          : 'Very close to the screen, so expect to look up a lot'

export const fovLabel = (f: number) => (f > 62 ? 'Very close: the screen fills your eyes' : f > 48 ? 'Immersive' : f >= 33 ? 'The ideal cinema range' : 'Relaxed, a little far')
export const lookUpLabel = (u: number) => (u > 20 ? 'Neck strain likely' : u > 12 ? 'Slight upward tilt' : u > -6 ? 'Comfortable, near eye level' : 'You look down a little')
export const offCentreLabel = (o: number) => (o < 6 ? 'Centred on the screen' : o < 14 ? 'Slightly to the side' : 'An angled view')
export const clearanceLabel = (c: number | null) =>
  c === null ? 'No one sits in front of you' : c > 15 ? 'Clear view over the heads in front' : c > 5 ? 'Mostly clear over heads' : 'Heads may cover the bottom of the screen'
