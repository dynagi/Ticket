// Which seats of a show are already sold, for the 3D theatre and the plain seat map. Demo data:
// picked the same way every time for the same show, busier in the middle of the hall and when
// the show is selling fast. A real backend returns the sold seat ids instead.

import { theatreLayout } from '../../features/theatre3d/config/theatreLayout'
import { buildHall } from '../../features/theatre3d/lib/buildSeats'
import { seeded } from './random'
import type { Availability, Show } from './types'

/** How full the hall is, from how the show is selling. */
const BUSY: Record<Availability, number> = { available: 0.7, fast: 1, almost: 1.5, soldout: 99 }

export function soldSeats(show: Pick<Show, 'id' | 'availability'>): string[] {
  const rand = seeded(`hall:${show.id}`)
  const busy = BUSY[show.availability]
  return buildHall(theatreLayout)
    .seats.filter((s) => {
      // The centre of the middle rows goes first.
      const mid = Math.abs(s.x) < 3.2 && s.row > 3 && s.row < 10
      return rand() < (mid ? 0.55 : 0.3) * busy
    })
    .map((s) => s.id)
}

/** Seat prices from the show's own price: Classic at it, Prime and Recliner above it. */
export const hallPrices = (price: number) => ({ classic: price, prime: price + 70, recliner: price + 190 })
