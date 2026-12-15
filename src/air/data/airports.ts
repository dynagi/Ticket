// The airports the journey can run between. Coordinates are the real ones, so the route table
// draws a map you can recognise and the distance behind a fare is a true distance.

export interface Airport {
  /** IATA code, as it is painted on the board. */
  code: string
  /** ICAO code, which is what air traffic data is keyed by. */
  icao: string
  city: string
  /** The airport's own name, under the city on the board. */
  name: string
  lat: number
  lng: number
}

export const AIRPORTS: Airport[] = [
  { code: 'DEL', icao: 'VIDP', city: 'Delhi', name: 'Indira Gandhi International', lat: 28.5562, lng: 77.1 },
  { code: 'BOM', icao: 'VABB', city: 'Mumbai', name: 'Chhatrapati Shivaji Maharaj', lat: 19.0887, lng: 72.8679 },
  { code: 'BLR', icao: 'VOBL', city: 'Bengaluru', name: 'Kempegowda International', lat: 13.1986, lng: 77.7066 },
  { code: 'MAA', icao: 'VOMM', city: 'Chennai', name: 'Chennai International', lat: 12.9941, lng: 80.1709 },
  { code: 'CCU', icao: 'VECC', city: 'Kolkata', name: 'Netaji Subhas Chandra Bose', lat: 22.6547, lng: 88.4467 },
  { code: 'HYD', icao: 'VOHS', city: 'Hyderabad', name: 'Rajiv Gandhi International', lat: 17.2403, lng: 78.4294 },
  { code: 'COK', icao: 'VOCI', city: 'Kochi', name: 'Cochin International', lat: 10.152, lng: 76.4019 },
  { code: 'GOI', icao: 'VOGO', city: 'Goa', name: 'Dabolim', lat: 15.3808, lng: 73.8314 },
  { code: 'AMD', icao: 'VAAH', city: 'Ahmedabad', name: 'Sardar Vallabhbhai Patel', lat: 23.0772, lng: 72.6347 },
  { code: 'PNQ', icao: 'VAPO', city: 'Pune', name: 'Pune International', lat: 18.5822, lng: 73.9197 },
  { code: 'JAI', icao: 'VIJP', city: 'Jaipur', name: 'Jaipur International', lat: 26.8242, lng: 75.8122 },
  { code: 'LKO', icao: 'VILK', city: 'Lucknow', name: 'Chaudhary Charan Singh', lat: 26.7606, lng: 80.8893 },
  { code: 'IXC', icao: 'VICG', city: 'Chandigarh', name: 'Shaheed Bhagat Singh', lat: 30.6735, lng: 76.7885 },
  { code: 'GAU', icao: 'VEGT', city: 'Guwahati', name: 'Lokpriya Gopinath Bordoloi', lat: 26.1061, lng: 91.5859 },
  { code: 'TRV', icao: 'VOTV', city: 'Thiruvananthapuram', name: 'Trivandrum International', lat: 8.4821, lng: 76.9201 },
  { code: 'BBI', icao: 'VEBS', city: 'Bhubaneswar', name: 'Biju Patnaik International', lat: 20.2444, lng: 85.8178 },
  { code: 'NAG', icao: 'VANP', city: 'Nagpur', name: 'Dr. Babasaheb Ambedkar', lat: 21.0922, lng: 79.0472 },
  { code: 'SXR', icao: 'VISR', city: 'Srinagar', name: 'Sheikh ul-Alam', lat: 33.9871, lng: 74.7742 },
  { code: 'IXR', icao: 'VERC', city: 'Ranchi', name: 'Birsa Munda', lat: 23.3143, lng: 85.3217 },
  { code: 'VNS', icao: 'VIBN', city: 'Varanasi', name: 'Lal Bahadur Shastri', lat: 25.4524, lng: 82.8593 },
]

export const airportBy = (code: string) => AIRPORTS.find((a) => a.code === code) ?? null

/** Great-circle distance in kilometres. */
export function kmBetween(a: Airport, b: Airport) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Where an airport sits on the route table: -1 to 1 each way across a map of India, x east,
 * y north. The bounds are the country's, with a little air around the edges.
 */
export function onMap(a: Airport): [number, number] {
  const west = 68, east = 95, south = 7, north = 35
  return [((a.lng - west) / (east - west)) * 2 - 1, ((a.lat - south) / (north - south)) * 2 - 1]
}
