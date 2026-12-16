// Real flights, when there are any.
//
// `npm run sync:flights` asks Amadeus for the schedules and fares on each route and writes them to
// src/data/air/generated/schedules.json. That file is git-ignored — airline schedules and fares go
// stale, and they are not ours to redistribute — so on a fresh clone there is nothing here and the
// terminal falls back to its own invented flights. Both come out as the same `Flight`, so nothing
// downstream knows or cares which it is looking at.

import { airportBy, kmBetween } from './airports'
import { AIRLINES, JUMBO, STAND_COUNT, type Airline, type CabinKind, type Flight } from './flights'

/** One real flight, as the sync script writes it. Times are minutes after local midnight. */
export interface Schedule {
  /** Marketing carrier's two-letter code, e.g. 6E. */
  carrier: string
  carrierName?: string
  number: string
  departs: number
  arrives: number
  minutes: number
  /** Economy fare in rupees, when the source gave one. */
  fare?: number
  /** ICAO/IATA type code, e.g. 320, 738, 788. */
  aircraft?: string
}

/** What the generated file holds: schedules by `FROM-TO`, and when they were fetched. */
export interface Schedules {
  fetched: string
  source: string
  /** The date the schedules were read for, as YYYY-MM-DD. */
  on: string
  routes: Record<string, Schedule[]>
}

/** The liveries of the carriers that actually fly these routes. */
const CARRIERS: Record<string, Airline> = {
  '6E': { id: 'indigo', name: 'IndiGo', code: '6E', paint: '#0b2b78', trim: '#5b8def' },
  AI: { id: 'airindia', name: 'Air India', code: 'AI', paint: '#b01a2e', trim: '#e8b64c' },
  UK: { id: 'vistara', name: 'Vistara', code: 'UK', paint: '#4b2a6b', trim: '#d6b25e' },
  SG: { id: 'spicejet', name: 'SpiceJet', code: 'SG', paint: '#9e1b32', trim: '#f2a922' },
  QP: { id: 'akasa', name: 'Akasa Air', code: 'QP', paint: '#c2521f', trim: '#ff9e5e' },
  IX: { id: 'airindiaexpress', name: 'Air India Express', code: 'IX', paint: '#d1541f', trim: '#ffcf7a' },
  G8: { id: 'gofirst', name: 'Go First', code: 'G8', paint: '#1d4e8f', trim: '#6fb1ff' },
}

/** The airline for a carrier code: a real livery if we know it, otherwise one of the house four. */
export function carrierOf(code: string, name?: string): Airline {
  const known = CARRIERS[code.toUpperCase()]
  if (known) return known
  let h = 0
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0
  const house = AIRLINES[h % AIRLINES.length]
  return { ...house, id: `other-${code.toLowerCase()}`, name: name ?? code, code: code.toUpperCase() }
}

/**
 * Which cabin a type code means. IATA codes name the family in their first two digits — 77W, 789,
 * 359 — so that is what is read, rather than trying to list every variant.
 */
const WIDE_FAMILIES = ['74', '76', '77', '78', '30', '31', '33', '34', '35', '38']

export function cabinOf(aircraft: string | undefined, _km?: number): CabinKind {
  // A source that does not say what flies the route gets the terminal's own aircraft, the jumbo.
  if (!aircraft) return 'wide'
  const code = aircraft.replace(/[^0-9A-Za-z]/g, '').toUpperCase().replace(/^[AB]/, '')
  return WIDE_FAMILIES.includes(code.slice(0, 2)) ? 'wide' : 'narrow'
}

/** A gate and a stand for a real flight: not in the schedule, but steady for a given flight. */
function standing(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const n = h >>> 0
  return { gate: `${'ABC'[n % 3]}${1 + ((n >> 3) % 18)}`, stand: 1 + ((n >> 8) % STAND_COUNT), left: 4 + ((n >> 11) % 60) }
}

/** One real schedule, as the rest of the terminal wants it. */
export function toFlight(s: Schedule, fromCode: string, toCode: string, day: string): Flight | null {
  const from = airportBy(fromCode)
  const to = airportBy(toCode)
  if (!from || !to) return null
  const km = Math.round(kmBetween(from, to))
  const airline = carrierOf(s.carrier, s.carrierName)
  const id = `${from.code}${to.code}-${day}-${s.carrier}${s.number}`
  const { gate, stand, left } = standing(id)
  const minutes = s.minutes || Math.max(30, s.arrives - s.departs)
  return {
    id,
    airline,
    number: `${s.carrier.toUpperCase()} ${s.number}`,
    from,
    to,
    departs: s.departs,
    arrives: s.arrives || s.departs + minutes,
    minutes,
    km,
    // The real type when the source knows it; otherwise the jumbo, rather than a guess dressed as fact.
    aircraft: s.aircraft ?? JUMBO,
    cabin: cabinOf(s.aircraft, km),
    // Without a fare from the source, charge by the kilometre as the invented flights do.
    fare: s.fare ?? Math.round((1450 + km * 3.4) / 10) * 10,
    left,
    gate,
    stand,
  }
}

/** The schedules file, if `npm run sync:flights` has been run. */
const loaded = Object.values(
  import.meta.glob<{ default: Schedules }>('../../data/air/generated/schedules.json', { eager: true }),
)[0]?.default

export const liveSource = loaded ? { source: loaded.source, fetched: loaded.fetched, on: loaded.on } : null

/** Real flights on a route, or null where there are none to show. */
export function liveFlightsOn(fromCode: string, toCode: string, day: string): Flight[] | null {
  if (!loaded) return null
  const key = `${fromCode}-${toCode}`.toUpperCase()
  const rows = loaded.routes[key]
  if (!rows?.length) return null
  const out = rows
    .map((s) => toFlight(s, fromCode, toCode, day))
    .filter((f): f is Flight => f !== null)
    .sort((a, b) => a.departs - b.departs)
  return out.length ? out : null
}
