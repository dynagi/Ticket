import type { City, Landmark } from './types'

const c = (id: string, name: string, state: string, lat: number, lng: number, landmark: Landmark = 'skyline'): City => ({
  id, name, state, lat, lng, landmark, popular: landmark !== 'skyline',
})

export const CITIES: City[] = [
  c('mumbai', 'Mumbai', 'Maharashtra', 19.076, 72.8777, 'gateway'),
  c('delhi', 'Delhi', 'Delhi', 28.6139, 77.209, 'indiagate'),
  c('bengaluru', 'Bengaluru', 'Karnataka', 12.9716, 77.5946, 'vidhana'),
  c('hyderabad', 'Hyderabad', 'Telangana', 17.385, 78.4867, 'charminar'),
  c('chennai', 'Chennai', 'Tamil Nadu', 13.0827, 80.2707, 'gopuram'),
  c('kolkata', 'Kolkata', 'West Bengal', 22.5726, 88.3639, 'bridge'),
  c('pune', 'Pune', 'Maharashtra', 18.5204, 73.8567, 'wada'),
  c('ahmedabad', 'Ahmedabad', 'Gujarat', 23.0225, 72.5714, 'minarets'),
  c('jaipur', 'Jaipur', 'Rajasthan', 26.9124, 75.7873, 'hawamahal'),
  c('kochi', 'Kochi', 'Kerala', 9.9312, 76.2673, 'nets'),
  c('agra', 'Agra', 'Uttar Pradesh', 27.1767, 78.0081),
  c('amritsar', 'Amritsar', 'Punjab', 31.634, 74.8723),
  c('bhopal', 'Bhopal', 'Madhya Pradesh', 23.2599, 77.4126),
  c('bhubaneswar', 'Bhubaneswar', 'Odisha', 20.2961, 85.8245),
  c('chandigarh', 'Chandigarh', 'Chandigarh', 30.7333, 76.7794),
  c('coimbatore', 'Coimbatore', 'Tamil Nadu', 11.0168, 76.9558),
  c('dehradun', 'Dehradun', 'Uttarakhand', 30.3165, 78.0322),
  c('guwahati', 'Guwahati', 'Assam', 26.1445, 91.7362),
  c('indore', 'Indore', 'Madhya Pradesh', 22.7196, 75.8577),
  c('kanpur', 'Kanpur', 'Uttar Pradesh', 26.4499, 80.3319),
  c('lucknow', 'Lucknow', 'Uttar Pradesh', 26.8467, 80.9462),
  c('madurai', 'Madurai', 'Tamil Nadu', 9.9252, 78.1198),
  c('mysuru', 'Mysuru', 'Karnataka', 12.2958, 76.6394),
  c('nagpur', 'Nagpur', 'Maharashtra', 21.1458, 79.0882),
  c('nashik', 'Nashik', 'Maharashtra', 19.9975, 73.7898),
  c('patna', 'Patna', 'Bihar', 25.5941, 85.1376),
  c('raipur', 'Raipur', 'Chhattisgarh', 21.2514, 81.6296),
  c('ranchi', 'Ranchi', 'Jharkhand', 23.3441, 85.3096),
  c('surat', 'Surat', 'Gujarat', 21.1702, 72.8311),
  c('thiruvananthapuram', 'Thiruvananthapuram', 'Kerala', 8.5241, 76.9366),
  c('vadodara', 'Vadodara', 'Gujarat', 22.3072, 73.1812),
  c('varanasi', 'Varanasi', 'Uttar Pradesh', 25.3176, 82.9739),
  c('visakhapatnam', 'Visakhapatnam', 'Andhra Pradesh', 17.6868, 83.2185),
]

/** Distance between two points on the map, in kilometres. */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
