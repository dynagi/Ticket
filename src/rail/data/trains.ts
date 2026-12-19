// The trains that leave CSMT. The names and numbers are the real ones that start from the
// terminus; the timings follow their timetables closely but are not kept up to date, and the
// fares, platforms, coaches and berths are worked out here. Everything is worked out the same way
// every time from the train and the date, so a berth that was free this morning is still free
// this afternoon.

import { CSMT, railKm, stationBy, type Station } from './stations'

/** A deterministic generator: the same seed always gives the same numbers. */
export function rng(seed: string) {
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

export type ClassId = '1A' | '2A' | '3A' | 'SL' | 'CC' | 'EC'

/** How a coach of each class is laid out inside. */
export type Layout = 'cabins' | 'bays6' | 'bays8' | 'chair5' | 'chair4'

export interface TravelClass {
  id: ClassId
  name: string
  /** The letter its coaches are numbered with: A1, B4, S7. */
  letter: string
  layout: Layout
  /** Air-conditioned, which is what GST is charged on. */
  ac: boolean
  /** Base fare per kilometre, and the reservation charge on top. */
  perKm: number
  reservation: number
  /** Added on any superfast train. */
  superfast: number
  /** How full this class usually is: sleeper fills first, first class last. */
  busy: number
  blurb: string
}

export const CLASSES: Record<ClassId, TravelClass> = {
  '1A': { id: '1A', name: 'AC First Class', letter: 'H', layout: 'cabins', ac: true, perKm: 2.95, reservation: 60, superfast: 75, busy: 0.45, blurb: 'Lockable cabins of two or four, with a door of your own.' },
  '2A': { id: '2A', name: 'AC 2 Tier', letter: 'A', layout: 'bays6', ac: true, perKm: 1.75, reservation: 50, superfast: 45, busy: 0.6, blurb: 'Two berths a side, curtains, and a reading light each.' },
  '3A': { id: '3A', name: 'AC 3 Tier', letter: 'B', layout: 'bays8', ac: true, perKm: 1.22, reservation: 40, superfast: 45, busy: 0.72, blurb: 'Three berths a side and two along the aisle. Bedding provided.' },
  SL: { id: 'SL', name: 'Sleeper', letter: 'S', layout: 'bays8', ac: false, perKm: 0.46, reservation: 20, superfast: 30, busy: 0.82, blurb: 'Fans, open windows, and the whole of India going past them.' },
  CC: { id: 'CC', name: 'AC Chair Car', letter: 'C', layout: 'chair5', ac: true, perKm: 1.05, reservation: 40, superfast: 45, busy: 0.66, blurb: 'Reclining seats, three and two across.' },
  EC: { id: 'EC', name: 'Executive Chair', letter: 'E', layout: 'chair4', ac: true, perKm: 2.2, reservation: 60, superfast: 75, busy: 0.5, blurb: 'Wider seats, two and two, with more legroom.' },
}

/** The kind of train, which decides its paint and what it is made of. */
export type Kind = 'rajdhani' | 'duronto' | 'vande' | 'mail' | 'intercity'

export interface Livery {
  body: string
  band: string
  roof: string
}

export const LIVERIES: Record<Kind, Livery> = {
  rajdhani: { body: '#9e2131', band: '#e9dcc0', roof: '#5a5f66' },
  duronto: { body: '#e5b62e', band: '#2f7d4a', roof: '#5a5f66' },
  vande: { body: '#f1f2f4', band: '#1f4fb8', roof: '#c9ced6' },
  mail: { body: '#a3392d', band: '#cfc6b4', roof: '#4d5259' },
  intercity: { body: '#1f4f9c', band: '#e8dfc8', roof: '#4d5259' },
}

export interface Service {
  number: string
  name: string
  to: string
  /** Minutes after midnight. */
  departs: number
  /** Scheduled running time in minutes. */
  minutes: number
  kind: Kind
  classes: ClassId[]
  superfast: boolean
  /** Meals are part of the fare. */
  catered: boolean
}

const at = (h: number, m: number) => h * 60 + m

/** Daily departures from CSMT, earliest first. */
export const SERVICES: Service[] = [
  { number: '22177', name: 'Mahanagari Express', to: 'BSB', departs: at(0, 10), minutes: at(26, 20), kind: 'mail', classes: ['2A', '3A', 'SL'], superfast: true, catered: false },
  { number: '22229', name: 'Vande Bharat Express', to: 'MAO', departs: at(5, 25), minutes: at(7, 45), kind: 'vande', classes: ['EC', 'CC'], superfast: true, catered: true },
  { number: '12859', name: 'Gitanjali Express', to: 'HWH', departs: at(6, 0), minutes: at(30, 20), kind: 'mail', classes: ['2A', '3A', 'SL'], superfast: true, catered: false },
  { number: '11007', name: 'Deccan Express', to: 'PUNE', departs: at(7, 0), minutes: at(4, 5), kind: 'intercity', classes: ['CC'], superfast: false, catered: false },
  { number: '10103', name: 'Mandovi Express', to: 'MAO', departs: at(7, 10), minutes: at(15, 5), kind: 'mail', classes: ['2A', '3A', 'SL'], superfast: false, catered: false },
  { number: '11301', name: 'Udyan Express', to: 'SBC', departs: at(8, 10), minutes: at(23, 50), kind: 'mail', classes: ['2A', '3A', 'SL'], superfast: false, catered: false },
  { number: '22221', name: 'Rajdhani Express', to: 'NZM', departs: at(16, 0), minutes: at(17, 35), kind: 'rajdhani', classes: ['1A', '2A', '3A'], superfast: true, catered: true },
  { number: '12123', name: 'Deccan Queen', to: 'PUNE', departs: at(17, 10), minutes: at(3, 15), kind: 'intercity', classes: ['EC', 'CC'], superfast: true, catered: false },
  { number: '11009', name: 'Sinhagad Express', to: 'PUNE', departs: at(17, 50), minutes: at(4, 10), kind: 'intercity', classes: ['CC'], superfast: false, catered: false },
  { number: '12137', name: 'Punjab Mail', to: 'FZR', departs: at(19, 35), minutes: at(32, 10), kind: 'mail', classes: ['1A', '2A', '3A', 'SL'], superfast: true, catered: false },
  { number: '12289', name: 'Nagpur Duronto', to: 'NGP', departs: at(20, 15), minutes: at(11, 45), kind: 'duronto', classes: ['1A', '2A', '3A', 'SL'], superfast: true, catered: true },
  { number: '12809', name: 'Howrah Mail', to: 'HWH', departs: at(21, 10), minutes: at(32, 30), kind: 'mail', classes: ['1A', '2A', '3A', 'SL'], superfast: true, catered: false },
  { number: '12701', name: 'Hussainsagar Express', to: 'HYB', departs: at(21, 50), minutes: at(14, 40), kind: 'mail', classes: ['2A', '3A', 'SL'], superfast: true, catered: false },
  { number: '12115', name: 'Siddheshwar Express', to: 'SUR', departs: at(22, 40), minutes: at(8, 5), kind: 'mail', classes: ['2A', '3A', 'SL'], superfast: true, catered: false },
  { number: '20111', name: 'Konkan Kanya Express', to: 'MAO', departs: at(23, 5), minutes: at(11, 55), kind: 'mail', classes: ['2A', '3A', 'SL'], superfast: true, catered: false },
]

/** The platforms the station is built with. CSMT's long-distance trains leave from 10 to 18. */
export const PLATFORMS = [13, 14, 15, 16]

/** A coach in the rake, counted from the locomotive. */
export interface Coach {
  /** What is painted by its door: B3, S7, PC. */
  id: string
  /** The class it carries, or null for a coach nobody books: pantry, luggage, general. */
  klass: ClassId | null
  /** What a coach nobody books is for, on the platform indicator. */
  note?: string
}

/** A train on a particular day, with everything the journey needs to know about it. */
export interface Train extends Service {
  /** The key it was worked out from: the number and the day. */
  id: string
  day: string
  from: Station
  dest: Station
  km: number
  platform: number
  rake: Coach[]
  /** Berths left in each class that day. */
  left: Partial<Record<ClassId, number>>
}

export const clock = (minutes: number) => {
  const m = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export const span = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`

/** Days after the departure that the train arrives: +1 on an overnight run. */
export const daysLater = (s: Service) => Math.floor((s.departs + s.minutes) / 1440)

/** How many coaches of a class a train carries. */
function coachesOf(kind: Kind, klass: ClassId): number {
  const table: Record<Kind, Partial<Record<ClassId, number>>> = {
    rajdhani: { '1A': 1, '2A': 4, '3A': 9 },
    duronto: { '1A': 1, '2A': 2, '3A': 5, SL: 5 },
    vande: { EC: 2, CC: 6 },
    mail: { '1A': 1, '2A': 2, '3A': 4, SL: 7 },
    intercity: { EC: 1, CC: 7 },
  }
  return table[kind][klass] ?? 0
}

/** The order of a train from the locomotive back, as the coach position board shows it. */
export function rakeOf(s: Service): Coach[] {
  const coaches: Coach[] = []
  const add = (klass: ClassId) => {
    const c = CLASSES[klass]
    for (let i = 1; i <= coachesOf(s.kind, klass); i++) coaches.push({ id: `${c.letter}${i}`, klass })
  }
  const other = (id: string, note: string) => coaches.push({ id, klass: null, note })
  if (s.kind === 'vande') {
    // No locomotive: the driving cars at each end are coaches too.
    add('EC')
    add('CC')
    return coaches
  }
  if (s.kind === 'intercity') {
    other('GS', 'General')
    add('EC')
    if (s.number === '12123') other('DC', 'Dining car')
    add('CC')
    other('GS', 'General')
    other('SLR', 'Guard & luggage')
    return coaches
  }
  if (s.kind === 'rajdhani') {
    other('EOG', 'Power car')
    add('1A')
    add('2A')
    other('PC', 'Pantry car')
    add('3A')
    other('EOG', 'Power car')
    return coaches
  }
  other('SLR', 'Guard & luggage')
  other('GS', 'General')
  for (const k of ['1A', '2A', '3A'] as ClassId[]) if (s.classes.includes(k)) add(k)
  other('PC', 'Pantry car')
  if (s.classes.includes('SL')) add('SL')
  other('GS', 'General')
  other('SLR', 'Guard & luggage')
  return coaches
}

/** The fare for a class on a train, before meals and GST. */
export function fareFor(s: Service, klass: ClassId, km = railKm(stationBy(s.to)!)) {
  const c = CLASSES[klass]
  // Long journeys are cheaper per kilometre, as the real fare table tapers.
  const taper = km > 1000 ? 0.88 : km > 500 ? 0.94 : 1
  const base = Math.max(c.perKm * 50, c.perKm * km * taper)
  // On a catered train the meals are in the fare.
  const meals = s.catered ? Math.round(Math.min(km, 1400) * 0.32 + 120) : 0
  const premium = s.kind === 'rajdhani' || s.kind === 'duronto' || s.kind === 'vande' ? 1.28 : 1
  return Math.round((base * premium + c.reservation + (s.superfast ? c.superfast : 0) + meals) / 5) * 5
}

/** Every train out of CSMT on a day, earliest first, optionally only those going to one place. */
export function trainsOn(day: string, to?: string | null): Train[] {
  return SERVICES.filter((s) => !to || s.to === to).map((s) => trainOn(s, day))
}

export function trainOn(s: Service, day: string): Train {
  const dest = stationBy(s.to)!
  const r = rng(`${s.number}-${day}`)
  const rake = rakeOf(s)
  const left: Partial<Record<ClassId, number>> = {}
  for (const k of s.classes) {
    const seats = rake.filter((c) => c.klass === k).length * berthsPerCoach(CLASSES[k].layout)
    // Some days a class is all but gone; most days there is some room.
    left[k] = Math.max(0, Math.round(seats * (1 - CLASSES[k].busy) * (0.25 + r() * 1.1)))
  }
  return {
    ...s,
    id: `${s.number}-${day}`,
    day,
    from: CSMT,
    dest,
    km: railKm(dest),
    platform: PLATFORMS[Math.floor(r() * PLATFORMS.length)],
    rake,
    left,
  }
}

export const trainBy = (number: string, day: string) => {
  const s = SERVICES.find((x) => x.number === number)
  return s ? trainOn(s, day) : null
}

/** Berths or seats in one coach of a layout. */
export function berthsPerCoach(layout: Layout) {
  switch (layout) {
    case 'cabins': return 20
    case 'bays6': return 54
    case 'bays8': return 72
    case 'chair5': return 80
    case 'chair4': return 56
  }
}

/** Today, as the key trains are worked out from. */
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The next week of travel dates, as keys and as words for the ticket. */
export function nextDays(from = new Date(), count = 7) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)
    return {
      key: dayKey(d),
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
      date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    }
  })
}

/** Where on the platform a coach stands, counted in coach lengths from the locomotive end. */
export const coachIndex = (t: Train, coach: string) => t.rake.findIndex((c) => c.id === coach)

/** The places a train goes, for the destination list: only those with a train. */
export const reachableDestinations = () => [...new Set(SERVICES.map((s) => s.to))].map((c) => stationBy(c)!).filter(Boolean)
