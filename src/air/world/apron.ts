// The apron's layout and the sizes of the aircraft parked on it. Pure numbers, so the model, the
// bus that drives out to it and the checks all agree on where an aircraft's door is.

import { STAND_COUNT } from '../data/flights'
import { HALL } from './terminal'

/** Where the apron begins, in front of the terminal's glass wall. */
export const APRON_FROM = HALL.back - 4
export const APRON_TO = APRON_FROM - 150

/**
 * The real dimensions, in metres, of the two kinds of aircraft parked here: a Boeing 747-200 and
 * an A320-sized single-aisle. `floor` is the height of the fuselage's centre line above the
 * ground; `door` is how far the first door is behind the nose.
 */
export interface Shape {
  length: number
  radius: number
  halfSpan: number
  floor: number
  wing: { root: number; tip: number; sweep: number; z: number }
  tailplane: { half: number; root: number; tip: number; sweep: number }
  fin: { height: number; root: number; tip: number; sweep: number }
  /** The engines' distance out along each wing, as fractions of the half span. */
  engines: number[]
  /** The nacelle's radius. */
  nacelle: number
  /** The upper deck's hump, if it has one. */
  hump: boolean
  winglets: boolean
  door: number
  /** The nose: the share of the length it takes, and how full it stays (lower is blunter). */
  nose: { length: number; round: number }
}

export const SHAPES: Record<'jumbo' | 'narrow', Shape> = {
  jumbo: {
    length: 70.6,
    radius: 3.25,
    halfSpan: 29.8,
    floor: 3.25 + 2.4,
    wing: { root: 14, tip: 4, sweep: 19, z: 70.6 * 0.02 },
    tailplane: { half: 11, root: 7.5, tip: 2.5, sweep: 7 },
    fin: { height: 11, root: 10, tip: 3.5, sweep: 8 },
    engines: [0.36, 0.68],
    nacelle: 1.35,
    hump: true,
    winglets: false,
    door: 11,
    nose: { length: 0.11, round: 0.5 },
  },
  narrow: {
    length: 37.6,
    radius: 1.98,
    halfSpan: 17.9,
    floor: 1.98 + 1.7,
    wing: { root: 6.5, tip: 1.6, sweep: 7.5, z: -37.6 * 0.02 },
    tailplane: { half: 6.2, root: 3.8, tip: 1.3, sweep: 3 },
    fin: { height: 6, root: 5.5, tip: 2, sweep: 4.5 },
    engines: [0.34],
    nacelle: 1.0,
    hump: false,
    winglets: true,
    door: 5,
    nose: { length: 0.13, round: 0.6 },
  },
}

export const shapeOf = (wide: boolean) => (wide ? SHAPES.jumbo : SHAPES.narrow)

/** The stands across the apron: as many as flights use, a jumbo's span and a margin apart. */
const PITCH = SHAPES.jumbo.halfSpan * 2 + 8
export const STANDS = Array.from({ length: STAND_COUNT }, (_, i) => (i - (STAND_COUNT - 1) / 2) * PITCH)

/** Where an aircraft's centre sits: far enough out that a jumbo's nose clears the bus lane. */
export const BUS_LANE = APRON_FROM - 6
export const STAND_Z = BUS_LANE - 10 - SHAPES.jumbo.length / 2

export const standX = (stand: number) => STANDS[Math.max(0, Math.min(STANDS.length - 1, stand - 1))]

/** The first door on the aircraft's left side, where the steps go: x, z and the sill's height. */
export function doorAt(stand: number, wide = true) {
  const s = shapeOf(wide)
  return { x: standX(stand) + s.radius, z: STAND_Z + s.length / 2 - s.door, sill: s.floor - s.radius * 0.32 }
}

/** The length of the steps up to that door, at a comfortable pitch. */
export const stepsFor = (sill: number) => sill * 1.45

/** Where the bus stops: beside the foot of the steps. */
export function busStopAt(stand: number, wide = true) {
  const d = doorAt(stand, wide)
  return { x: d.x + 4.6, z: d.z - stepsFor(d.sill) }
}
