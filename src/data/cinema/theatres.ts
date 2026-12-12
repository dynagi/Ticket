// Invented theatres in real cities. Generated the same way every time, so links keep working.

import { CITIES, distanceKm } from './cities'
import { pick, seeded } from './random'
import type { City, Format, Theatre } from './types'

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

/** Roughly how far out the theatres are scattered, in degrees (0.01 is about 1 km). */
const SPREAD = 0.085

function build(city: City): Theatre[] {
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
      const formats: Format[] = ['2D', '3D']
      if (i % 3 === 0) formats.push('IMAX 3D')
      if (i % 3 === 1) formats.push('Dolby Atmos')
      if (i % 4 === 2) formats.push('4DX')
      const amenities = AMENITIES.filter(() => rand() > 0.45).slice(0, 4)
      return {
        id: `${city.id}-${i + 1}`,
        cityId: city.id,
        name: i === 0 ? NAMES[0] : NAMES[1 + ((start + i) % (NAMES.length - 1))],
        area,
        lat,
        lng,
        distanceKm: distanceKm(city.lat, city.lng, lat, lng),
        rating: Math.round((3.6 + rand() * 1.2) * 10) / 10,
        amenities: amenities.length ? amenities : [pick(rand, AMENITIES)],
        formats,
        cancellable: rand() > 0.3,
      }
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

const cache = new Map<string, Theatre[]>()
export function theatresIn(cityId: string): Theatre[] {
  let list = cache.get(cityId)
  if (!list) {
    const city = CITIES.find((x) => x.id === cityId)
    list = city ? build(city) : []
    cache.set(cityId, list)
  }
  return list
}
