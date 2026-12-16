import type { ChosenSeat } from './camera/director'
import type { FormatConfig, FormatKey, Prices } from './config/formats'
import type { Quality } from './context'
import type { FourDXEvent, FourDXProgramme, FourDXScene, FourDXTrack } from './effects/fourdxTimeline'
import type { SideScreenCue } from './lib/sideScreens'

export type { ChosenSeat, FormatConfig, FormatKey, FourDXEvent, FourDXProgramme, FourDXScene, FourDXTrack, Prices, Quality, SideScreenCue }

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
  /**
   * 4DX Screen: videos for the left and right side walls, made for them and as long as the main
   * trailer (CORS-enabled). Without them the side walls stay dark with a real video, unless a
   * `sideScreenTimeline` is given.
   */
  sideTrailerUrls?: readonly [string, string]
}

export interface TheatreShow {
  id: string
  /** Local start time, ISO style, such as 2026-12-12T21:30. */
  startsAt: string
  /** Such as Audi 3. */
  auditorium: string
  /** The cinema's name, such as AURA Cinemas, Andheri. */
  venue?: string
  /** The show's format as the site names it: 2D, 3D, IMAX 3D, 4DX, 4DX Screen or Dolby Atmos. Defaults to 2D. */
  format?: string
}

export interface TheatreProps {
  /** The hall to open; the show's own format when left out. */
  format?: FormatKey
  movie: TheatreMovie
  show: TheatreShow
  /** Seat ids already sold for this show, such as ["A4", "F12"]. */
  bookedSeatIds: readonly string[]
  /** Price per tier key of the show's format, such as { classic: 180, prime: 280, recliner: 520 }. */
  prices: Prices
  /** Changes to the format's hall (rows, screen, tiers…), laid over the built-in config. */
  layoutOverride?: Partial<FormatConfig>
  /**
   * 4DX programme for the trailer, timed in seconds of the video: one-off cues (water, strobe,
   * scent, air) alone, or with scenes that set wind, rain, fog, motion and so on. The drawn
   * trailer's own programme when left out.
   */
  effectsTimeline?: FourDXProgramme
  /**
   * 4DX Screen: when the side walls show, in seconds of the trailer video. With side videos it
   * picks the stretches they show; without them the front picture spreads onto the walls during
   * these stretches. The drawn trailer has its own.
   */
  sideScreenTimeline?: readonly SideScreenCue[]
  /** Called when you confirm a seat. The page takes the booking on from here. */
  onSeatConfirm: (seat: ChosenSeat) => void
  /** Leave the theatre (the back arrow). */
  onExit: () => void
  /** Swap to the plain 2D seat map ("Skip 3D"). Hidden when left out. */
  onUse2D?: () => void
  /** Told when you switch to another format's hall, so the page can keep it in the address. */
  onFormatChange?: (format: FormatKey) => void
  /** Sold seats to show when previewing a format other than the show's; none when left out. */
  previewBookedSeatIds?: (format: FormatKey) => readonly string[]
  /** Forces the drawing quality; picked from the device when left out. */
  quality?: Quality
}
