// Booking categories and where their flagship shops stand in the bazaar.
// Kept free of three.js so the UI bundle stays small.

export type CategoryId = 'flights' | 'trains' | 'movies' | 'hotels' | 'events' | 'buses'
export type StreetId = 'north' | 'east' | 'south' | 'west'
export type Vec3 = [number, number, number]

export interface Category {
  id: CategoryId
  name: string
  /** Invented shop / agency name shown on the sign board. */
  shopName: string
  /** Shop colour used inside the shop. */
  color: string
  /** Neon colour for the outside of the shop, its label, buttons and map marker. */
  glow: string
  street: StreetId
  /** Distance from the chowk centre along the street, in metres. */
  along: number
  /** Which side of the street: +1 / -1 (see streetFrame). */
  side: 1 | -1
  /** Height of the floating sign above the roof props (relative to the old 5.25 m roof). */
  labelHeight: number
  blurb: string
  keywords: string[]
  steps: string[]
}

export const STREET_HALF = 5
/** Flagship shop size (metres). `floor` is the height of the shop floor above the street. */
export const FLAGSHIP = { width: 12, depth: 11, front: 5.5, roof: 9.35, floor: 0.3 }
const SETBACK = STREET_HALF + FLAGSHIP.depth / 2

export const STREETS: Record<StreetId, { name: string; dir: [number, number]; length: number }> = {
  north: { name: 'Royal Street', dir: [0, -1], length: 70 },
  east: { name: 'Travel Street', dir: [1, 0], length: 86 },
  south: { name: 'Gate Street', dir: [0, 1], length: 86 },
  west: { name: 'Show Street', dir: [-1, 0], length: 86 },
}

/** Unit vector along a street (away from the chowk) and the perpendicular for side +1. */
export function streetFrame(street: StreetId) {
  const [dx, dz] = STREETS[street].dir
  return { dir: [dx, dz] as [number, number], perp: [-dz, dx] as [number, number] }
}

export const CATEGORIES: Category[] = [
  {
    id: 'flights',
    name: 'Flights',
    shopName: 'Sky Bazaar Travels',
    color: '#4fa3d9',
    glow: '#4FA8FF',
    street: 'east',
    along: 28,
    side: -1,
    labelHeight: 9.2,
    blurb: 'Walk the cabin and compare legroom before you pick a seat.',
    keywords: ['flight', 'flights', 'fly', 'plane', 'air', 'airport', 'airline'],
    steps: ['Search routes and fares', 'Walk the cabin in 3D', 'Choose a seat by view and legroom'],
  },
  {
    id: 'trains',
    name: 'Trains',
    shopName: 'Rajpath Rail Booking',
    color: '#3fa27e',
    glow: '#3EE6D2',
    street: 'east',
    along: 56,
    side: 1,
    labelHeight: 10.6,
    blurb: 'See coaches and berths in 3D, then pick where you’ll sleep.',
    keywords: ['train', 'trains', 'rail', 'railway', 'station', 'berth'],
    steps: ['Search trains between stations', 'Look inside each coach class', 'Pick your berth'],
  },
  {
    id: 'movies',
    name: 'Movies',
    shopName: 'Raj Mahal Talkies',
    color: '#d2414b',
    glow: '#FF5C7A',
    street: 'west',
    along: 28,
    side: 1,
    labelHeight: 10.4,
    blurb: 'Sit in any seat of the hall and check the screen before you book.',
    keywords: ['movie', 'movies', 'cinema', 'film', 'films', 'show', 'theatre', 'theater'],
    steps: ['Pick a film and a showtime', 'Walk the hall in 3D', 'Book the seat with the view you like'],
  },
  {
    id: 'hotels',
    name: 'Hotels',
    shopName: 'Haveli Stays',
    color: '#d9a441',
    glow: '#FFB547',
    street: 'north',
    along: 26,
    side: 1,
    labelHeight: 11.8,
    blurb: 'Tour the room and the view from the window before you book.',
    keywords: ['hotel', 'hotels', 'stay', 'room', 'rooms', 'resort', 'lodge'],
    steps: ['Search by city and dates', 'Tour rooms in 3D', 'Book the room you walked through'],
  },
  {
    id: 'events',
    name: 'Concerts & Events',
    shopName: 'Mela Live',
    color: '#a464d6',
    glow: '#B48CFF',
    street: 'west',
    along: 56,
    side: -1,
    labelHeight: 10.2,
    blurb: 'Stand in your section and see the stage from there.',
    keywords: ['event', 'events', 'concert', 'concerts', 'gig', 'sports', 'match', 'stadium', 'festival', 'comedy', 'music'],
    steps: ['Find concerts, sports and shows', 'See the stage from every section', 'Choose your seat or standing zone'],
  },
  {
    id: 'buses',
    name: 'Buses',
    shopName: 'Rajpath Travels',
    color: '#e07a2e',
    glow: '#FF8A3D',
    street: 'south',
    along: 56,
    side: 1,
    labelHeight: 9.2,
    blurb: 'Check seater and sleeper layouts from the inside.',
    keywords: ['bus', 'buses', 'coach', 'sleeper', 'seater'],
    steps: ['Search buses on your route', 'Look inside sleeper and seater layouts', 'Pick your seat'],
  },
]

export function getCategory(id: CategoryId): Category {
  return CATEGORIES.find((c) => c.id === id)!
}

export function matchCategories(query: string): Category[] {
  const tokens = query.toLowerCase().split(/[^a-z]+/).filter((t) => t.length >= 2)
  if (tokens.length === 0) return []
  return CATEGORIES.filter((c) =>
    tokens.some(
      (t) =>
        c.name.toLowerCase().includes(t) ||
        c.shopName.toLowerCase().includes(t) ||
        c.keywords.some((k) => k.startsWith(t) || t.startsWith(k)),
    ),
  )
}

/** World position and Y rotation of a flagship; its front (+z locally) faces the street. */
export function shopPose(c: Category): { position: Vec3; rotationY: number } {
  const { dir, perp } = streetFrame(c.street)
  const x = dir[0] * c.along + perp[0] * c.side * SETBACK
  const z = dir[1] * c.along + perp[1] * c.side * SETBACK
  const fx = -perp[0] * c.side
  const fz = -perp[1] * c.side
  return { position: [x, 0, z], rotationY: Math.atan2(fx, fz) }
}

/** Convert a point in a shop's local space (x across the front, y up, z towards the street) to world space. */
export function shopLocalToWorld(c: Category, [x, y, z]: Vec3): Vec3 {
  const { position, rotationY: th } = shopPose(c)
  return [position[0] + x * Math.cos(th) + z * Math.sin(th), y, position[2] - x * Math.sin(th) + z * Math.cos(th)]
}
