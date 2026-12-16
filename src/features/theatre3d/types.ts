import type { ChosenSeat } from './camera/director'
import type { Prices, TheatreLayout } from './config/theatreLayout'
import type { Quality } from './context'

export type { ChosenSeat, Prices, TheatreLayout, Quality }

export interface TheatreMovie {
  id: string
  title: string
  language: string | null
  /** Such as UA 13+. */
  certificate: string | null
  durationMin: number | null
  genre: string | null
  posterUrl: string | null
  /** An MP4, or an HLS stream where the browser plays HLS itself. Null draws a trailer in code. */
  trailerUrl: string | null
}

export interface TheatreShow {
  id: string
  /** Local start time, ISO style, such as 2026-12-12T21:30. */
  startsAt: string
  /** Such as Audi 3. */
  auditorium: string
  /** The cinema's name, such as AURA Cinemas, Andheri. */
  venue?: string
  /** 2D, 3D, IMAX… Defaults to 2D. */
  format?: string
}

export interface Theatre2DProps {
  movie: TheatreMovie
  show: TheatreShow
  /** The hall's shape; the standard 2D hall when left out. */
  layout?: TheatreLayout
  /** Seat ids already sold, such as ["A4", "F12"]. */
  bookedSeatIds: readonly string[]
  prices: Prices
  /** Called when you confirm a seat. The page takes the booking on from here. */
  onSeatConfirm: (seat: ChosenSeat) => void
  /** Leave the theatre (the back arrow). */
  onExit: () => void
  /** Swap to the plain 2D seat map. Hidden when left out. */
  onUse2D?: () => void
  /** Forces the drawing quality; picked from the device when left out. */
  quality?: Quality
}
