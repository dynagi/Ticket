import type { City } from '../data/cinema/types'
import { distanceKm } from '../data/cinema/cities'

/** Where the visitor is, if they chose to share it. Kept in memory only and never sent anywhere. */
let here: { lat: number; lng: number } | null = null

export const setHere = (p: typeof here) => {
  here = p
}
/** The shared position when it is in or near this city, else null. */
export const hereIn = (city: City) => (here && distanceKm(here.lat, here.lng, city.lat, city.lng) < 60 ? here : null)
