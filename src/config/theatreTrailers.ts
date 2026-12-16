// Full trailers for the 3D theatre's screen, played in the halls listed instead of the film's
// short preview, such as a 4DX special. A 4DX trailer comes with its programme: what the
// room does, in seconds of the video. This is the only file to edit when such videos change.
//
// The videos live in public/assets/movies/previews/ and are git-ignored, like the other previews.
// When a file is missing, the hall plays the film's usual preview (or the drawn trailer).

import type { FormatKey } from '../features/theatre3d/config/formats'
import type { FourDXTrack } from '../features/theatre3d/effects/fourdxTimeline'
import type { SideScreenCue } from '../features/theatre3d/lib/sideScreens'

export interface TheatreTrailer {
  /** The film's id in AURA, such as "avengers-doomsday-1003596". */
  movieId: string
  /** The halls it plays in (its 4DX programme runs only in 4DX). */
  formats: FormatKey[]
  /** An MP4 in public/assets/movies/previews/. */
  video: string
  /** 4DX and 4DX Screen: the room's programme along this video. */
  fx4?: FourDXTrack
  /** 4DX Screen: when the picture spreads onto the side walls, in seconds of this video. */
  sides?: SideScreenCue[]
  /** 4DX Screen: videos made for the left and right walls, if there are any. */
  sideVideos?: [string, string]
}

/**
 * Avengers: Doomsday, the 4DX special (3:15). Quiet family drama for the first 47 seconds, the
 * studio logo, Doom's green cathedral, the lightning storm, the shield's flight through the
 * city, the battle and the optic blast, then the title and the end cards.
 */
const DOOMSDAY_4DX: FourDXTrack = {
  scenes: [
    { from: 28, to: 31.5, levels: { motion: 0.35, vib: 0.3 } }, // he runs in through the door and falls
    { from: 32, to: 34, levels: { wind: 0.3 } }, // sunny field, the horse and the bike
    { from: 41.5, to: 46, levels: { wind: 0.4, fog: 0.3, motion: 0.2 } }, // night, lights in the trees
    { from: 48, to: 50, levels: { motion: 0.45, vib: 0.35 } }, // studio logo
    { from: 55.5, to: 59, levels: { fog: 0.45, wind: 0.25 } }, // grey forest, the helmet
    { from: 60, to: 65, levels: { motion: 0.25, wind: 0.3 } }, // the old truck on the farm road
    { from: 82, to: 88, levels: { fog: 0.8, vib: 0.25, motion: 0.2 } }, // December 18, Doom in the green cathedral
    { from: 94, to: 96, levels: { wind: 0.2 } }, // the city under a second planet
    { from: 96, to: 101.5, levels: { motion: 0.8, vib: 0.6, wind: 1, rain: 1, fog: 0.3 } }, // the lightning storm
    { from: 101.5, to: 103.5, levels: { fog: 0.6, motion: 0.2 } }, // Doom's green hand
    { from: 103.5, to: 111, levels: { motion: 1, vib: 0.4, wind: 0.9 } }, // the shield flies through the city
    { from: 114, to: 118, levels: { motion: 0.6, vib: 0.5, wind: 0.3 } }, // Falcon and the red blast
    { from: 120, to: 122, levels: { motion: 0.3 } }, // the ship's tunnel
    { from: 128, to: 130, levels: { wind: 0.3 } }, // the desert meeting
    { from: 132, to: 135.5, levels: { fog: 0.6, vib: 0.5, rain: 0.4, wind: 0.5 } }, // Doom's smoke, lightning in the forest
    { from: 136, to: 162, levels: { motion: 0.6, vib: 0.4, wind: 0.6, fog: 0.7 } }, // the battlefield
    { from: 162, to: 164, levels: { motion: 1, vib: 1, wind: 0.8 } }, // the optic blast
    { from: 164, to: 170, levels: { fog: 0.5, motion: 0.2, bub: 0.6 } }, // the title
    { from: 184, to: 195.5, levels: { fog: 0.2, bub: 0.3 } }, // end cards
  ],
  events: [
    { at: 29.8, type: 'air' },
    { at: 32.2, type: 'scent', label: 'Scent: fresh grass and summer field' },
    { at: 42.4, type: 'strobe' },
    { at: 66.2, type: 'scent', label: 'Scent: wood smoke from the fireplace' },
    { at: 84.5, type: 'scent', label: 'Scent: incense in the cathedral' },
    { at: 96.3, type: 'strobe' },
    { at: 97.2, type: 'water' },
    { at: 97.5, type: 'strobe' },
    { at: 98.4, type: 'strobe' },
    { at: 99.6, type: 'strobe' },
    { at: 100.5, type: 'strobe' },
    { at: 100.8, type: 'water' },
    { at: 104.4, type: 'air' },
    { at: 105.2, type: 'air' },
    { at: 106.4, type: 'air' },
    { at: 116.2, type: 'strobe' },
    { at: 116.4, type: 'air' },
    { at: 134.2, type: 'strobe' },
    { at: 134.5, type: 'water' },
    { at: 134.9, type: 'strobe' },
    { at: 137, type: 'scent', label: 'Scent: smoke and ash from the battle' },
    { at: 138.6, type: 'air' },
    { at: 150.4, type: 'air' },
    { at: 152.2, type: 'air' },
    { at: 156.3, type: 'strobe' },
    { at: 156.5, type: 'air' },
    { at: 158.6, type: 'air' },
    { at: 162.1, type: 'air' },
    { at: 162.6, type: 'air' },
    { at: 163.2, type: 'water' },
  ],
}

/** Doomsday's big scenes, when 4DX Screen spreads the picture onto the side walls. */
const DOOMSDAY_SIDES: SideScreenCue[] = [
  { from: 96, to: 101.5 }, // the lightning storm
  { from: 103.5, to: 111 }, // the shield flies through the city
  { from: 114, to: 118, level: 0.8 }, // Falcon and the red blast
  { from: 136, to: 164 }, // the battlefield and the optic blast
  { from: 164, to: 170, level: 0.55 }, // the title
]

export const THEATRE_TRAILERS: TheatreTrailer[] = [
  { movieId: 'avengers-doomsday-1003596', formats: ['2d', '3d', 'imax', '4dx', 'screenx4', 'atmos'], video: '/assets/movies/previews/avengers-doomsday-4dx.mp4', fx4: DOOMSDAY_4DX, sides: DOOMSDAY_SIDES },
]
