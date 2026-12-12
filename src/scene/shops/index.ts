import type { ComponentType } from 'react'
import type { CategoryId } from '../../data/categories'
import FlightsShop from './FlightsShop'
import TrainsShop from './TrainsShop'
import MoviesShop from './MoviesShop'
import HotelsShop from './HotelsShop'
import EventsShop from './EventsShop'
import BusesShop from './BusesShop'

export const SHOP_PROPS: Record<CategoryId, ComponentType> = {
  flights: FlightsShop,
  trains: TrainsShop,
  movies: MoviesShop,
  hotels: HotelsShop,
  events: EventsShop,
  buses: BusesShop,
}

import BusesInterior from './interiors/BusesInterior'
import EventsInterior from './interiors/EventsInterior'
import FlightsInterior from './interiors/FlightsInterior'
import HotelsInterior from './interiors/HotelsInterior'
import TrainsInterior from './interiors/TrainsInterior'

/** What's inside each shop: products, signage and furniture. The cinema opens into its own lobby instead. */
export const SHOP_INTERIORS: Partial<Record<CategoryId, ComponentType>> = {
  flights: FlightsInterior,
  trains: TrainsInterior,
  hotels: HotelsInterior,
  events: EventsInterior,
  buses: BusesInterior,
}
