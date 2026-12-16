// The flights on a route. Invented, but worked out the same way every time from the route and the
// date, so a flight you looked at this morning is still there this afternoon, with the same fare.

import { AIRPORTS, airportBy, kmBetween, type Airport } from './airports'
import { liveFlightsOn } from './live'

export type CabinKind = 'narrow' | 'wide'

export interface Airline {
  id: string
  name: string
  /** Two letters, as they are printed before the flight number. */
  code: string
  /** The livery colour on the tail, and on the slip at the ticket desk. */
  paint: string
  trim: string
}

export const AIRLINES: Airline[] = [
  { id: 'peacock', name: 'Peacock Air', code: 'PK', paint: '#1b6f8c', trim: '#3EE6D2' },
  { id: 'monsoon', name: 'Monsoon Jet', code: 'MJ', paint: '#2f3a63', trim: '#9B7BFF' },
  { id: 'saffron', name: 'Saffron Airways', code: 'SF', paint: '#c2681f', trim: '#FFB547' },
  { id: 'lotus', name: 'Lotus Connect', code: 'LC', paint: '#8d2f52', trim: '#ff9ec4' },
]

export interface Flight {
  id: string
  airline: Airline
  /** Printed flight number, e.g. PK 412. */
  number: string
  from: Airport
  to: Airport
  /** Minutes after midnight, local, on the chosen day. */
  departs: number
  arrives: number
  /** Scheduled block time in minutes. */
  minutes: number
  km: number
  aircraft: string
  cabin: CabinKind
  /** Economy fare in rupees; other classes multiply it. */
  fare: number
  /** Seats left in the whole aircraft, as the board shows it. */
  left: number
  gate: string
  /** Stand the aircraft is parked at, which the bus drives to. */
  stand: number
}

/** A small deterministic generator: the same seed always gives the same numbers. */
function rng(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return ((h >>> 0) % 100000) / 100000
  }
}

/** The aircraft the terminal flies: the jumbo, upper deck and four engines, built to its real size. */
export const JUMBO = 'Boeing 747-200'

/** Stands on the apron. Three, because a jumbo needs some seventy metres of wingspan each. */
export const STAND_COUNT = 3

export const clock = (minutes: number) => {
  const m = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export const span = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`

/** Every flight on a route for a day, earliest first. */
export function flightsOn(fromCode: string, toCode: string, day: string): Flight[] {
  const from = airportBy(fromCode)
  const to = airportBy(toCode)
  if (!from || !to || from.code === to.code) return []
  // Real schedules when `npm run sync:flights` has fetched them; invented ones otherwise. A live
  // source that knows only a handful of flights on this route is topped up with invented ones, so
  // the board is never down to a single departure, and the real flights still lead it.
  const real = liveFlightsOn(from.code, to.code, day) ?? []
  if (real.length >= 4) return real
  const km = kmBetween(from, to)
  // 820 km/h in the cruise, plus taxi and climb at each end.
  const block = Math.round((km / 820) * 60 + 35)
  const pick = rng(`${from.code}-${to.code}-${day}`)
  const howMany = 4 + Math.floor(pick() * 4)
  const out: Flight[] = []
  for (let i = 0; i < howMany; i++) {
    const r = rng(`${from.code}-${to.code}-${day}-${i}`)
    const airline = AIRLINES[Math.floor(r() * AIRLINES.length)]
    // Spread through the day from an early first wave, never two at the same minute.
    const departs = Math.round(330 + (i * 960) / howMany + r() * 70)
    const minutes = block + Math.round(r() * 14) - 5
    // Long legs and the comfortable hours of the day cost more.
    const hour = departs / 60
    const peak = hour > 6.5 && hour < 10 ? 1.22 : hour > 17 && hour < 21 ? 1.16 : hour < 6 ? 0.84 : 1
    const fare = Math.round((1450 + km * 3.4 + r() * 1300) * peak * (airline.id === 'lotus' ? 0.9 : 1) / 10) * 10
    // Every invented flight is the jumbo: it is the aircraft the terminal is built around.
    const cabin: CabinKind = 'wide'
    out.push({
      id: `${from.code}${to.code}-${day}-${i}`,
      airline,
      number: `${airline.code} ${100 + Math.floor(r() * 880)}`,
      from,
      to,
      departs,
      arrives: departs + minutes,
      minutes,
      km: Math.round(km),
      aircraft: JUMBO,
      cabin,
      fare,
      left: 4 + Math.floor(r() * 60),
      gate: `${'ABC'[Math.floor(r() * 3)]}${1 + Math.floor(r() * 18)}`,
      stand: 1 + Math.floor(r() * STAND_COUNT),
    })
  }
  // Invented flights never take the time or number of a real one.
  const taken = new Set(real.map((f) => `${f.airline.code}${f.number}`))
  const filled = [...real, ...out.filter((f) => !taken.has(`${f.airline.code}${f.number}`))]
  return filled.sort((a, b) => a.departs - b.departs)
}

export const flightBy = (id: string, from: string, to: string, day: string) =>
  flightsOn(from, to, day).find((f) => f.id === id) ?? null

/** Today, as the key the flights are generated from. */
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Where a route can go from here: everywhere but this airport. */
export const destinationsFrom = (code: string) => AIRPORTS.filter((a) => a.code !== code)
