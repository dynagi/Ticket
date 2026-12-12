import { getCategory } from '../../data/categories'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import Airport from './Airport'
import { BusTerminal, RailStation } from './Stations'
import { Arena, HotelPodium, Multiplex } from './Venues'

const AUDIENCE: Record<DeviceTier, number> = { desktop: 900, tablet: 450, mobile: 250 }

/** The buildings behind the six entrances. Nobody should need to read a sign to know which is which. */
export default function Landmarks({ tier }: { tier: DeviceTier }) {
  return (
    <>
      <Airport category={getCategory('flights')} />
      <RailStation category={getCategory('trains')} />
      <BusTerminal category={getCategory('buses')} />
      <HotelPodium category={getCategory('hotels')} />
      <Multiplex category={getCategory('movies')} />
      <Arena category={getCategory('events')} crowd={AUDIENCE[tier]} />
    </>
  )
}
