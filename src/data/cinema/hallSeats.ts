// Which seats of a show are already sold, for the 3D theatre and the plain seat map. Demo data:
// picked the same way every time for the same show, busier in the middle of the hall and when
// the show is selling fast. A real backend returns the sold seat ids instead.

import { formatConfig, formatKeyOf, pricesFrom, type FormatKey } from '../../features/theatre3d/config/formats'
import { buildHall } from '../../features/theatre3d/lib/buildLayout'
import { seeded } from './random'
import type { Availability, Show } from './types'

/** How full the hall is, from how the show is selling. */
const BUSY: Record<Availability, number> = { available: 0.7, fast: 1, almost: 1.5, soldout: 99 }

/** The sold seats of a show, in its own format's hall (or in `format`'s, for a preview). */
export function soldSeats(show: Pick<Show, 'id' | 'availability' | 'format'>, format: FormatKey = formatKeyOf(show.format)): string[] {
  const rand = seeded(`hall:${show.id}:${format}`)
  const busy = BUSY[show.availability]
  const hall = buildHall(formatConfig(format))
  const n = hall.rows.length
  return hall.seats
    .filter((s) => {
      // The centre of the middle rows goes first.
      const mid = Math.abs(s.x) < 3.2 && s.row > n * 0.3 && s.row < n * 0.85
      return rand() < (mid ? 0.55 : 0.3) * busy
    })
    .map((s) => s.id)
}

/** Seat prices from the show's own price: the cheapest tier at it, the others above it. */
export const hallPrices = (price: number, format: FormatKey = '2d') => pricesFrom(formatConfig(format), price)

/** The screen a show plays on, such as Audi 3: fixed for the same show. */
export const auditoriumOf = (showId: string) => `Audi ${1 + Math.floor(seeded(`audi:${showId}`)() * 6)}`

export interface ChosenHallSeat {
  showId: string
  id: string
  tier: string
  price: number
}

/** Keeps the seat picked for a show for this tab, for the checkout step to read when it exists. */
export function saveChosenSeat(seat: ChosenHallSeat) {
  try {
    sessionStorage.setItem('aura:seat', JSON.stringify(seat))
  } catch {
    // Storage blocked: the seat still shows as held on screen.
  }
}
