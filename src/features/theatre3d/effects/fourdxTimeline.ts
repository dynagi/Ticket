// What the 4DX room does, and when, along the trailer: one-off cues (a water spray, a strobe,
// a scent, an air shot at your neck) and how strong the continuous effects are in each part.
// The reference's timeline is the default; a real film's cues can come from the backend in
// the same shape through the `effectsTimeline` prop.

export type FourDXCue = 'water' | 'strobe' | 'scent' | 'air'

export interface FourDXEvent {
  /** Seconds into the trailer. */
  at: number
  type: FourDXCue
  /** What a scent smells of, shown as a note. */
  label?: string
}

export interface FourDXLevels {
  motion: number
  vib: number
  wind: number
  rain: number
  fog: number
  bub: number
}

export const NO_EFFECTS: FourDXLevels = { motion: 0, vib: 0, wind: 0, rain: 0, fog: 0, bub: 0 }

export const DEFAULT_4DX_EVENTS: FourDXEvent[] = [
  { at: 5, type: 'scent', label: 'Scent: rain on dry earth' },
  { at: 8, type: 'water' },
  { at: 11.2, type: 'strobe' },
  { at: 12.6, type: 'strobe' },
  { at: 12.7, type: 'water' },
  { at: 14.1, type: 'strobe' },
  { at: 20.5, type: 'scent', label: 'Scent: jasmine and night air' },
  ...Array.from({ length: 8 }, (_, i) => ({ at: 15.62 + i * 0.62, type: 'air' as const })).filter((e) => e.at < 20),
]

/** How strong each continuous effect is at `t` seconds into the trailer. */
export function fourDXLevels(t: number): FourDXLevels {
  if (t >= 4 && t < 10) return { ...NO_EFFECTS, motion: 0.35, wind: t > 6 ? 0.4 : 0, rain: t > 7.5 ? 0.3 : 0 }
  if (t >= 10 && t < 15) return { motion: 0.6, vib: 0.5, wind: 1, rain: 1, fog: 0.8, bub: 0 }
  if (t >= 15 && t < 20) return { ...NO_EFFECTS, motion: 1, vib: 0.8, wind: 0.5, fog: 0.4 }
  if (t >= 20) return { ...NO_EFFECTS, motion: 0.25, bub: 1, fog: 0.3 }
  return NO_EFFECTS
}

/** A stretch of a film with steady effects, such as a storm or a chase. */
export interface FourDXScene {
  /** Seconds into the video. */
  from: number
  to: number
  /** How strong each effect is, 0 to 1; anything left out is off. */
  levels: Partial<FourDXLevels>
}

/** A film's full 4DX programme: its one-off cues and its scenes. */
export interface FourDXTrack {
  events: FourDXEvent[]
  /** Without scenes, the drawn trailer's own levels are used. */
  scenes?: FourDXScene[]
}

/** The cues alone (the older form) or a whole track: either can come from the backend. */
export type FourDXProgramme = FourDXEvent[] | FourDXTrack

export const trackOf = (p: FourDXProgramme | undefined): FourDXTrack => (!p ? { events: DEFAULT_4DX_EVENTS } : Array.isArray(p) ? { events: p } : p)

/** Effect levels at `t` on a track: its scenes when it has them, the drawn trailer's otherwise. */
export function trackLevels(track: FourDXTrack, t: number): FourDXLevels {
  if (!track.scenes) return fourDXLevels(t)
  const s = track.scenes.find((x) => t >= x.from && t < x.to)
  return s ? { ...NO_EFFECTS, ...s.levels } : NO_EFFECTS
}

/** The HUD's effect names, in order. */
export const FX_NAMES: [keyof FourDXLevels | 'water' | 'strobe' | 'scent' | 'side', string][] = [
  ['side', 'Side screens'],
  ['motion', 'Motion'],
  ['vib', 'Vibration'],
  ['wind', 'Wind'],
  ['water', 'Water'],
  ['rain', 'Rain'],
  ['fog', 'Fog'],
  ['strobe', 'Lightning'],
  ['bub', 'Bubbles'],
  ['scent', 'Scent'],
]

/** Where the Atmos / IMAX sound object is at `t`: circling overhead, then a jet flying over. */
export function soundObjectAt(t: number, room: { roomX: number; roomHeight: number; backZ: number; frontZ: number; screenZ: number }): [number, number, number] | null {
  const { roomX, roomHeight: RH, backZ: ZB, frontZ: ZF, screenZ } = room
  if (t >= 4 && t < 14.5) {
    const a = (t - 4) * 0.75
    return [Math.sin(a) * Math.min(7, roomX - 3), RH - 1.6 + Math.sin(t * 1.3) * 0.4, (ZF + ZB) / 2 + 1 + Math.cos(a) * 6]
  }
  if (t >= 20 && t < 23.5) {
    const u = (t - 20) / 3.5
    return [-3 + u * 6, RH - 1.4, screenZ + 1 + u * (ZB - screenZ - 1.5)]
  }
  return null
}

/** True when cue time `at` was passed between `last` and `now` on a looping clock. */
export const crossed = (at: number, last: number, now: number) => (last <= now ? at > last && at <= now : at > last || at <= now)
