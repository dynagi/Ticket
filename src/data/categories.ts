// Booking categories and where their landmarks stand in the city.
// Kept free of three.js so the UI bundle stays small.

export type CategoryId = 'flights' | 'trains' | 'movies' | 'hotels' | 'events' | 'buses'
export type Vec3 = [number, number, number]

export interface Category {
  id: CategoryId
  name: string
  /** One word, for small buttons. */
  short: string
  /** Invented shop / agency name shown on the sign board. */
  shopName: string
  /** Shop colour used inside the shop. */
  color: string
  /** Neon colour for the outside of the shop, its label, buttons and map marker. */
  glow: string
  /** Centre of the entrance hall in the city, and which way its front faces (0 = south). */
  at: [number, number]
  facing: number
  /** The landmark behind it: how far it reaches to each side and back from the hall's centre. */
  site: { half: number; back: number }
  /** Height of the floating sign above the roof props (relative to the old 5.25 m roof). */
  labelHeight: number
  blurb: string
  keywords: string[]
  steps: string[]
}

/** Entrance hall size (metres). `floor` is the height of the shop floor above the street. */
export const FLAGSHIP = { width: 12, depth: 11, front: 5.5, roof: 9.35, floor: 0.3 }

export const CATEGORIES: Category[] = [
  {
    id: 'flights',
    name: 'Flights',
    short: 'Flights',
    shopName: 'Sky Bazaar Travels',
    color: '#4fa3d9',
    glow: '#4FA8FF',
    at: [180, 0],
    facing: -Math.PI / 2,
    site: { half: 46, back: 34 },
    labelHeight: 9.2,
    blurb: 'Walk the cabin and compare legroom before you pick a seat.',
    keywords: ['flight', 'flights', 'fly', 'plane', 'air', 'airport', 'airline'],
    steps: ['Search routes and fares', 'Walk the cabin in 3D', 'Choose a seat by view and legroom'],
  },
  {
    id: 'trains',
    name: 'Trains',
    short: 'Trains',
    shopName: 'Rajpath Rail Booking',
    color: '#3fa27e',
    glow: '#3EE6D2',
    at: [54, 42.5],
    facing: 0,
    site: { half: 20, back: 20 },
    labelHeight: 10.6,
    blurb: 'See coaches and berths in 3D, then pick where you’ll sleep.',
    keywords: ['train', 'trains', 'rail', 'railway', 'station', 'berth'],
    steps: ['Search trains between stations', 'Look inside each coach class', 'Pick your berth'],
  },
  {
    id: 'movies',
    name: 'Movies',
    short: 'Movies',
    shopName: 'Raj Mahal Talkies',
    color: '#d2414b',
    glow: '#FF5C7A',
    at: [-54, -15.5],
    facing: 0,
    site: { half: 20, back: 22 },
    labelHeight: 19.6,
    blurb: 'Walk into the lobby, find your film and choose a theatre and showtime.',
    keywords: ['movie', 'movies', 'cinema', 'film', 'films', 'show', 'theatre', 'theater'],
    steps: ['Pick a film and a showtime', 'Walk the hall in 3D', 'Book the seat with the view you like'],
  },
  {
    id: 'hotels',
    name: 'Hotels',
    short: 'Hotels',
    shopName: 'Haveli Stays',
    color: '#d9a441',
    glow: '#FFB547',
    at: [42, -85.5],
    facing: 0,
    site: { half: 28, back: 20 },
    labelHeight: 11.8,
    blurb: 'Tour the room and the view from the window before you book.',
    keywords: ['hotel', 'hotels', 'stay', 'room', 'rooms', 'resort', 'lodge'],
    steps: ['Search by city and dates', 'Tour rooms in 3D', 'Book the room you walked through'],
  },
  {
    id: 'events',
    name: 'Concerts & Events',
    short: 'Events',
    shopName: 'Mela Live',
    color: '#a464d6',
    glow: '#B48CFF',
    at: [-122, -15.5],
    facing: 0,
    site: { half: 28, back: 38.5 },
    labelHeight: 10.2,
    blurb: 'Stand in your section and see the stage from there.',
    keywords: ['event', 'events', 'concert', 'concerts', 'gig', 'sports', 'match', 'stadium', 'festival', 'comedy', 'music'],
    steps: ['Find concerts, sports and shows', 'See the stage from every section', 'Choose your seat or standing zone'],
  },
  {
    id: 'buses',
    name: 'Buses',
    short: 'Buses',
    shopName: 'Rajpath Travels',
    color: '#e07a2e',
    glow: '#FF8A3D',
    at: [122, 42.5],
    facing: 0,
    site: { half: 28, back: 20 },
    labelHeight: 9.2,
    blurb: 'Check seater and sleeper layouts from the inside.',
    keywords: ['bus', 'buses', 'coach', 'sleeper', 'seater'],
    steps: ['Search buses on your route', 'Look inside sleeper and seater layouts', 'Pick your seat'],
  },
]

/** The cinema, the airport and the station can be used; the other shops are still a preview. */
export const isBookable = (id: CategoryId) => id === 'movies' || id === 'flights' || id === 'trains'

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

/** World position and Y rotation of an entrance hall; its front (+z locally) faces the street. */
export function shopPose(c: Category): { position: Vec3; rotationY: number } {
  return { position: [c.at[0], 0, c.at[1]], rotationY: c.facing }
}

/** Convert a point in a shop's local space (x across the front, y up, z towards the street) to world space. */
export function shopLocalToWorld(c: Category, [x, y, z]: Vec3): Vec3 {
  const { position, rotationY: th } = shopPose(c)
  return [position[0] + x * Math.cos(th) + z * Math.sin(th), y, position[2] - x * Math.sin(th) + z * Math.cos(th)]
}
