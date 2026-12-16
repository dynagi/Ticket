// What a seat is like: how big the screen looks, how far you look up, whether heads block the
// picture, how far each speaker is, and a score that weighs it all for the format. Ported from
// the reference's metrics(), labels and bestSeat().

import { EYE, type FormatConfig } from '../config/formats'
import type { Hall, Seat, Speaker, Vec3 } from './buildLayout'

export type { Vec3 }

/** Speed of sound in air, metres a second. */
export const SOUND_SPEED = 343

const deg = (r: number) => (r * 180) / Math.PI
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Where your eyes are in a seat: eye height above the seat (and its lift), a little behind its centre. */
export const eyeOf = (seat: Pick<Seat, 'x' | 'y' | 'z' | 'lift'>): Vec3 => [seat.x, seat.y + seat.lift + EYE, seat.z + 0.12]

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
  offCentre: number
  /** How far you look up to the screen's centre, in degrees (negative is down). */
  lookUp: number
  /** Centimetres your sight line clears a seated head in front at the screen's bottom edge. Null in the front row. */
  clearance: number | null
  /** Screen speakers and the subwoofer (and IMAX's top speaker). */
  main: SpeakerDistance[]
  nearestLeft: number | null
  nearestRight: number | null
  nearestRear: number | null
  nearestOverhead: number | null
  /** 20 to 99. */
  sound: number
  /** 30 to 99. */
  score: number
  /** Centimetres of knee room. */
  legroom: number
  /** 4DX Screen: metres across to the left and right wall pictures, and whether you sit beside them (not behind). */
  sideScreens: { left: number; right: number; beside: boolean } | null
}

const nearest = (e: Vec3, list: Speaker[]) => (list.length ? Math.min(...list.map((s) => dist(e, s.at))) : null)

export function seatMetrics(hall: Hall, seat: Seat): SeatMetrics {
  const cfg = hall.cfg
  const scr = cfg.screen
  const e = eyeOf(seat)
  const d = e[2] - scr.z
  const fov = deg(2 * Math.atan(scr.width / 2 / d))
  const offCentre = deg(Math.atan(Math.abs(e[0]) / d))
  const lookUp = deg(Math.atan((scr.centreY - e[1]) / d))

  let clearance: number | null = null
  if (seat.row > 0) {
    const front = hall.rows[seat.row - 1]
    const headZ = front.z + 0.12
    const headY = front.y + (hall.tiers[front.tier].motion ? 0.22 : 0) + EYE + 0.12
    // Where the line from your eye to the bottom of the screen passes over the row in front.
    const t = (e[2] - headZ) / (e[2] - scr.z)
    const lineY = e[1] + (scr.centreY - scr.height / 2 - e[1]) * t
    clearance = (lineY - headY) * 100
  }

  const sp = hall.speakers
  const main = sp.main.map((s) => ({ name: s.name, metres: dist(e, s.at) }))
  const view =
    100 -
    Math.max(0, Math.abs(fov - cfg.fovTarget) - 8) * 1.5 -
    offCentre * 1.1 -
    Math.max(0, lookUp - (cfg.key === 'imax' ? 20 : 12)) * 2.2 -
    Math.max(0, -lookUp - 8) * 2 -
    (clearance !== null && clearance < 8 ? (8 - clearance) * 1.4 : 0)
  // The mix is set for a spot about 62% of the way back from the screen.
  const sweet = scr.z + (cfg.backZ - scr.z) * 0.62
  const sound = 100 - Math.hypot(e[0], e[2] - sweet) * 6
  return {
    eye: e,
    distance: d,
    fov,
    offCentre,
    lookUp,
    clearance,
    main,
    nearestLeft: nearest(e, sp.walls.filter((s) => s.side === -1)),
    nearestRight: nearest(e, sp.walls.filter((s) => s.side === 1)),
    nearestRear: nearest(e, sp.rear),
    nearestOverhead: nearest(e, sp.overhead),
    sound: Math.round(Math.max(20, Math.min(99, sound))),
    score: Math.round(Math.max(30, Math.min(99, 0.6 * view + 0.4 * sound))),
    legroom: Math.round((hall.tiers[seat.tier].pitch - 0.62) * 100),
    sideScreens: hall.sides ? { left: cfg.roomX - 0.05 + seat.x, right: cfg.roomX - 0.05 - seat.x, beside: seat.z + 0.12 < hall.sides.z1 + 2 } : null,
  }
}

/** The highest-scoring free seat, in one tier or the whole hall. `avoid` is skipped if it can be. */
export function bestSeat(hall: Hall, tier: string | null, avoid = -1): number {
  let best = -1
  let top = -Infinity
  for (const s of hall.seats) {
    if (s.booked || (tier && s.tier !== tier)) continue
    const m = seatMetrics(hall, s).score + (s.index === avoid ? -50 : 0)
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

export const fovLabel = (f: number, cfg: Pick<FormatConfig, 'fovTarget' | 'key'>) => {
  const i = cfg.fovTarget
  return f > i + 20 ? 'Very close: the screen fills your eyes' : f > i + 6 ? 'Extra immersive' : f >= i - 10 ? (cfg.key === 'imax' ? 'IMAX sweet range' : 'The ideal cinema range') : 'Relaxed, a little far'
}
export const lookUpLabel = (u: number) => (u > 20 ? 'Neck strain likely' : u > 12 ? 'Slight upward tilt' : u > -6 ? 'Comfortable, near eye level' : 'You look down a little')
export const offCentreLabel = (o: number) => (o < 6 ? 'Centred on the screen' : o < 14 ? 'Slightly to the side' : 'An angled view')
export const clearanceLabel = (c: number | null) =>
  c === null ? 'No one sits in front of you' : c > 15 ? 'Clear view over the heads in front' : c > 5 ? 'Mostly clear over heads' : 'Heads may cover the bottom of the screen'
