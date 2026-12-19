// Where the trains go. Every journey starts at Mumbai CSMT, the terminus the station is modelled
// on; these are the far ends of its long-distance trains. Coordinates are real, so the route map in
// the booking hall is recognisably India and the distance behind a fare is a true one.

export interface Station {
  /** Indian Railways station code, as it is printed on a ticket. */
  code: string
  city: string
  /** The station's own name, under the city on the board. */
  name: string
  lat: number
  lng: number
}

/** The terminus itself. */
export const CSMT: Station = {
  code: 'CSMT',
  city: 'Mumbai',
  name: 'Chhatrapati Shivaji Maharaj Terminus',
  lat: 18.9398,
  lng: 72.8355,
}

export const DESTINATIONS: Station[] = [
  { code: 'NZM', city: 'Delhi', name: 'Hazrat Nizamuddin', lat: 28.5888, lng: 77.2536 },
  { code: 'PUNE', city: 'Pune', name: 'Pune Junction', lat: 18.5286, lng: 73.8743 },
  { code: 'HWH', city: 'Kolkata', name: 'Howrah Junction', lat: 22.5838, lng: 88.3426 },
  { code: 'SUR', city: 'Solapur', name: 'Solapur', lat: 17.6633, lng: 75.8931 },
  { code: 'BSB', city: 'Varanasi', name: 'Banaras', lat: 25.3268, lng: 82.9871 },
  { code: 'MAO', city: 'Goa', name: 'Madgaon Junction', lat: 15.2655, lng: 73.9693 },
  { code: 'SBC', city: 'Bengaluru', name: 'KSR Bengaluru', lat: 12.9781, lng: 77.5695 },
  { code: 'HYB', city: 'Hyderabad', name: 'Hyderabad Deccan', lat: 17.3924, lng: 78.4675 },
  { code: 'FZR', city: 'Firozpur', name: 'Firozpur Cantonment', lat: 30.9325, lng: 74.6136 },
  { code: 'NGP', city: 'Nagpur', name: 'Nagpur Junction', lat: 21.1523, lng: 79.0886 },
]

export const stationBy = (code: string) =>
  code === CSMT.code ? CSMT : DESTINATIONS.find((s) => s.code === code) ?? null

/** Great-circle distance in kilometres. */
export function kmBetween(a: Station, b: Station) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Railways do not run in straight lines: the track between two cities is usually a fifth to a
 * third longer than the crow flies. Ghats, rivers and the Konkan coast see to that.
 */
export const railKm = (to: Station) => Math.round(kmBetween(CSMT, to) * 1.24)

/** Where a station sits on the route map: -1 to 1 each way across India, x east, y north. */
export function onMap(s: Station): [number, number] {
  const west = 68, east = 95, south = 7, north = 35
  return [((s.lng - west) / (east - west)) * 2 - 1, ((s.lat - south) / (north - south)) * 2 - 1]
}
