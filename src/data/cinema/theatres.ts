// The theatres of a city. Real cinemas with real coordinates when `npm run sync:theatres` has
// downloaded them (from Google Places, or OpenStreetMap without a key); invented ones otherwise,
// so the site always has something to show. Either way the result is the same every time, so
// links keep working.

import { CITIES, distanceKm } from './cities'
import { pick, seeded } from './random'
import type { City, Format, Theatre } from './types'

/** What `npm run sync:theatres` writes. The file is git-ignored, so this may match nothing. */
interface RealTheatres {
  source: 'google' | 'osm'
  fetched: string
  cities: Record<string, { id: string; cityId: string; placeId: string; name: string; area: string; address: string; lat: number; lng: number; distanceKm: number; rating: number | null; reviews: number | null }[]>
}
const real = import.meta.glob<RealTheatres>('./generated/theatres.json', { eager: true, import: 'default' })
const found = Object.values(real)[0]
// A download that reached no city at all counts as no download: the note must not claim the
// invented theatres came off a map.
const REAL: RealTheatres | null = found && Object.keys(found.cities ?? {}).length ? found : null

/** Where the theatre list came from, for the note under the list. */
export const theatreSource: 'google' | 'osm' | 'demo' = REAL?.source ?? 'demo'
export const theatresFetched = REAL?.fetched ?? null

const AREAS: Record<string, string[]> = {
  mumbai: ['Andheri West', 'Bandra', 'Lower Parel', 'Powai', 'Borivali', 'Ghatkopar', 'Chembur', 'Colaba'],
  delhi: ['Connaught Place', 'Saket', 'Rajouri Garden', 'Dwarka', 'Rohini', 'Vasant Kunj', 'Lajpat Nagar', 'Karol Bagh'],
  bengaluru: ['Koramangala', 'Indiranagar', 'Whitefield', 'Jayanagar', 'Malleshwaram', 'Hebbal', 'Electronic City'],
  hyderabad: ['Banjara Hills', 'Gachibowli', 'Kukatpally', 'Secunderabad', 'Madhapur', 'Himayatnagar', 'Uppal'],
  chennai: ['T. Nagar', 'Velachery', 'Anna Nagar', 'Adyar', 'Egmore', 'Mylapore', 'Porur'],
  kolkata: ['Park Street', 'Salt Lake', 'New Town', 'Gariahat', 'Howrah', 'Behala', 'Dum Dum'],
  pune: ['Kothrud', 'Viman Nagar', 'Hinjawadi', 'Camp', 'Hadapsar', 'Aundh', 'Shivajinagar'],
  ahmedabad: ['Navrangpura', 'Satellite', 'Maninagar', 'Bopal', 'Vastrapur', 'Gota'],
  jaipur: ['C-Scheme', 'Malviya Nagar', 'Vaishali Nagar', 'Raja Park', 'Mansarovar', 'Bani Park'],
  kochi: ['Edappally', 'Marine Drive', 'Kakkanad', 'Fort Kochi', 'Vyttila', 'Kaloor'],
}
const ANYWHERE = ['City Centre', 'Station Road', 'Civil Lines', 'Ring Road', 'Lake View']
const NAMES = ['Raj Mahal Talkies', 'Chandni Multiplex', 'Nakshatra Cineplex', 'Mayur Talkies', 'Sitara Screens', 'Indradhanush Cinemas', 'Rangmanch Grand', 'Deepali Cineplex']
const AMENITIES = ['Recliner seats', 'Food court', 'Parking', 'Wheelchair access', 'Dolby sound', 'Café', 'Near metro']

/** Roughly how far out the invented theatres are scattered, in degrees (0.01 is about 1 km). */
const SPREAD = 0.085

/** Halls, facilities and the cancellation rule are demo data either way: no map knows them. */
function halls(seed: string, i: number) {
  const rand = seeded(`halls:${seed}`)
  const formats: Format[] = ['2D', '3D']
  if (i % 3 === 0) formats.push('IMAX 3D')
  if (i % 3 === 1) formats.push('Dolby Atmos')
  if (i % 4 === 2) formats.push('4DX')
  // Some 4DX cinemas have a 4DX Screen hall too.
  if (i % 8 === 6) formats.push('4DX Screen')
  const amenities = AMENITIES.filter(() => rand() > 0.45).slice(0, 4)
  return {
    formats,
    amenities: amenities.length ? amenities : [pick(rand, AMENITIES)],
    cancellable: rand() > 0.3,
    /** Stands in for a rating when the map didn't bring one. */
    rating: Math.round((3.6 + rand() * 1.2) * 10) / 10,
  }
}

/** Real cinemas, as the screens want them. */
function fromReal(city: City, rows: RealTheatres['cities'][string]): Theatre[] {
  return rows.map((p, i) => {
    const demo = halls(`${city.id}:${p.placeId}`, i)
    return {
      id: p.id,
      cityId: city.id,
      name: p.name,
      area: p.area || city.name,
      address: p.address || undefined,
      lat: p.lat,
      lng: p.lng,
      distanceKm: p.distanceKm ?? distanceKm(city.lat, city.lng, p.lat, p.lng),
      rating: p.rating ?? demo.rating,
      reviews: p.reviews,
      amenities: demo.amenities,
      formats: demo.formats,
      cancellable: demo.cancellable,
      source: REAL?.source ?? 'demo',
    }
  })
}

/** Invented theatres, for cities the download found nothing for. */
function invent(city: City): Theatre[] {
  const rand = seeded(`theatres:${city.id}`)
  const areas = AREAS[city.id] ?? ANYWHERE.slice(0, 3 + Math.floor(rand() * 3))
  const start = Math.floor(rand() * NAMES.length)
  return areas
    .map((area, i) => {
      // Spread around the compass so map pins don't pile up.
      const angle = ((i + rand() * 0.5) / areas.length) * Math.PI * 2
      const reach = SPREAD * (0.28 + rand() * 0.72)
      const lat = city.lat + Math.sin(angle) * reach
      const lng = city.lng + Math.cos(angle) * reach
      const demo = halls(`${city.id}:${i}`, i)
      return {
        id: `${city.id}-${i + 1}`,
        cityId: city.id,
        name: i === 0 ? NAMES[0] : NAMES[1 + ((start + i) % (NAMES.length - 1))],
        area,
        lat,
        lng,
        distanceKm: distanceKm(city.lat, city.lng, lat, lng),
        rating: demo.rating,
        amenities: demo.amenities,
        formats: demo.formats,
        cancellable: demo.cancellable,
        source: 'demo' as const,
      }
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

const cache = new Map<string, Theatre[]>()
export function theatresIn(cityId: string): Theatre[] {
  let list = cache.get(cityId)
  if (!list) {
    const city = CITIES.find((x) => x.id === cityId)
    const rows = REAL?.cities[cityId]
    list = !city ? [] : rows?.length ? fromReal(city, rows) : invent(city)
    cache.set(cityId, list)
  }
  return list
}

/** Did this city's theatres come off a real map? */
export const isReal = (cityId: string) => Boolean(REAL?.cities[cityId]?.length)
