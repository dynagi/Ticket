// The five cinema formats, ported from the reference's FMTS table: room size, screen, colours,
// price tiers and what each hall has (glasses, curved screen, laser, overhead speakers, 4DX
// effects, Atmos). Pure data, so the seat maths, the 3D room and the flat seat map all read the
// same numbers. One engine draws every format from these flags; nothing else is per-format.

export type FormatKey = '2d' | '3d' | 'imax' | '4dx' | 'screenx4' | 'atmos'
export const FORMAT_KEYS: FormatKey[] = ['2d', '3d', 'imax', '4dx', 'screenx4', 'atmos']

export interface TierConfig {
  key: string
  name: string
  /** Default price; the page passes the show's real prices. */
  price: number
  /** Seat colour on the seat map. */
  colour: string
  /** Upholstery once you sit down and the hall looks real. */
  real: string
  /** Seats in each block of a row, left to right; an aisle between blocks. */
  blocks: number[]
  /** Seat width, metres. */
  width: number
  /** Row spacing, front to back. */
  pitch: number
  /** Row letters, front to back. */
  rows: string
  /** How much each row of this tier rises over the one in front. */
  step: number
  /** Recliners, with footrests. */
  recliner?: boolean
  /** 4DX motion seats, raised 22 cm on bases of four. */
  motion?: boolean
}

export interface ScreenConfig {
  width: number
  height: number
  /** Height of the screen's centre. */
  centreY: number
  z: number
}

export interface FormatConfig {
  key: FormatKey
  label: string
  /** Default auditorium name. */
  audi: string
  /** One line about the format. */
  tag: string
  /** Half the room's width. */
  roomX: number
  roomHeight: number
  backZ: number
  /** Where the first row sits. */
  frontRowZ: number
  screen: ScreenConfig
  /** Radius of a curved screen; flat when left out. */
  curve?: number
  /** Trailer picture height at 1024 wide: 427 is 2.4:1, 539 is IMAX's 1.90:1. */
  trailerHeight: number
  wall: string
  panels: [string, string]
  /** Carpet base colour and pattern colour. */
  carpet: [string, string]
  curtain: boolean
  stage: boolean
  /** Black masking round the screen; without it the whole front wall is black. */
  mask: boolean
  sconce: boolean
  /** The screen width, in degrees of view, that this format is designed for. */
  fovTarget: number
  /** RealD 3D: glasses, silver screen frame, pop-outs. */
  glasses?: boolean
  /** Laser projection: two booth windows and a brighter picture. */
  laser?: boolean
  /** Overhead speakers: IMAX's four, or Atmos's two arrays. */
  overhead?: 'imax' | 'atmos'
  /** 4DX room effects. */
  fx4?: boolean
  /** Both side walls are projection screens, joined to the front screen at its corners (4DX Screen). */
  screenx?: boolean
  /** Dolby Atmos: a moving sound object and more surrounds. */
  atmos?: boolean
  tiers: TierConfig[]
  facts: [string, string][]
}

/** The 2D hall's tiers, shared by 2D, 3D and Atmos with their own prices. */
const T2: TierConfig[] = [
  { key: 'classic', name: 'Classic', price: 180, colour: '#d23a55', real: '#701223', blocks: [4, 10, 4], width: 0.6, pitch: 1, rows: 'ABCD', step: 0.12 },
  { key: 'prime', name: 'Prime', price: 280, colour: '#7a5cff', real: '#701223', blocks: [5, 12, 5], width: 0.62, pitch: 1.1, rows: 'EFGHIJ', step: 0.45 },
  { key: 'recliner', name: 'Recliner', price: 520, colour: '#1fa89c', real: '#3d2621', blocks: [3, 6, 3], width: 1, pitch: 1.8, rows: 'KL', step: 0.5, recliner: true },
]
const withPrices = (prices: number[], real?: string, reclinerReal?: string): TierConfig[] =>
  T2.map((t, i) => ({ ...t, price: prices[i], real: t.recliner ? (reclinerReal ?? t.real) : (real ?? t.real) }))

const STANDARD_ROOM = { roomX: 12, roomHeight: 10.5, backZ: 11, frontRowZ: -5.5, screen: { width: 14.4, height: 6, centreY: 4.6, z: -13 }, trailerHeight: 427 }

const BASE: Record<Exclude<FormatKey, 'screenx4'>, FormatConfig> = {
  '2d': {
    key: '2d',
    label: '2D',
    audi: 'Audi 3',
    tag: 'Standard digital projection, matte white screen, 7.1 surround.',
    ...STANDARD_ROOM,
    wall: '#2a1f3d',
    panels: ['#5b4878', '#3a2c55'],
    carpet: ['#1c1736', 'rgba(130,105,225,.32)'],
    curtain: true,
    stage: true,
    mask: true,
    sconce: true,
    fovTarget: 43,
    tiers: T2,
    facts: [
      ['Screen', '14.4 × 6 m, flat, matte white'],
      ['Projection', 'One digital projector'],
      ['Sound', '7.1 surround: 3 screen speakers, wall and rear surrounds'],
    ],
  },
  '3d': {
    key: '3d',
    label: '3D',
    audi: 'Audi 2',
    tag: 'RealD 3D: circular-polarised glasses and a silver screen.',
    ...STANDARD_ROOM,
    wall: '#231d33',
    panels: ['#4b3f63', '#332a48'],
    carpet: ['#17142b', 'rgba(110,140,230,.3)'],
    curtain: true,
    stage: true,
    mask: true,
    sconce: true,
    fovTarget: 43,
    glasses: true,
    tiers: withPrices([240, 340, 580]),
    facts: [
      ['Screen', '14.4 × 6 m silver screen that keeps the light polarised'],
      ['Projection', 'One projector, left and right eye images in circular polarised light'],
      ['Glasses', 'Passive RealD glasses, each lens lets one eye’s image through'],
      ['Sound', '7.1 surround'],
    ],
  },
  imax: {
    key: 'imax',
    label: 'IMAX',
    audi: 'IMAX Audi 1',
    tag: 'Laser projection, curved floor-to-ceiling screen, steep stadium seats, 12-channel sound.',
    roomX: 13,
    roomHeight: 15,
    backZ: 8.2,
    frontRowZ: -6.2,
    screen: { width: 22, height: 11.6, centreY: 6.6, z: -12.5 },
    curve: 40,
    trailerHeight: 539,
    wall: '#0f0f14',
    panels: ['#1b1b22', '#141419'],
    carpet: ['#10111c', 'rgba(80,110,200,.28)'],
    curtain: false,
    stage: false,
    mask: false,
    sconce: false,
    fovTarget: 70,
    laser: true,
    overhead: 'imax',
    tiers: [
      { key: 'front', name: 'Front', price: 350, colour: '#d23a55', real: '#1f2d4c', blocks: [5, 12, 5], width: 0.62, pitch: 1.05, rows: 'ABC', step: 0.35 },
      { key: 'prime', name: 'Prime', price: 520, colour: '#7a5cff', real: '#1f2d4c', blocks: [6, 14, 6], width: 0.62, pitch: 1.1, rows: 'DEFGHIJ', step: 0.62 },
      { key: 'top', name: 'Top rows', price: 600, colour: '#1fa89c', real: '#1f2d4c', blocks: [6, 14, 6], width: 0.62, pitch: 1.1, rows: 'KL', step: 0.62 },
    ],
    facts: [
      ['Screen', '22 × 11.6 m, curved, floor to ceiling, 1.90:1'],
      ['Projection', 'Two 4K laser projectors working together'],
      ['Sound', '12 channels plus sub-bass, with side and overhead speakers'],
      ['Seating', 'Steep rake: each row rises 62 cm so no head blocks the screen'],
    ],
  },
  '4dx': {
    key: '4dx',
    label: '4DX',
    audi: '4DX Audi 5',
    tag: 'Motion seats with wind, water, rain, fog, strobes, bubbles and scent.',
    roomX: 9,
    roomHeight: 9,
    backZ: 7.6,
    frontRowZ: -3.8,
    screen: { width: 11, height: 4.6, centreY: 3.9, z: -10 },
    trailerHeight: 427,
    wall: '#1b1b23',
    panels: ['#2c2c38', '#22222b'],
    carpet: ['#15151c', 'rgba(220,60,70,.28)'],
    curtain: false,
    stage: true,
    mask: true,
    sconce: true,
    fovTarget: 47,
    fx4: true,
    tiers: [
      { key: 'std', name: '4DX', price: 650, colour: '#d23a55', real: '#2b2b33', blocks: [4, 8, 4], width: 0.66, pitch: 1.25, rows: 'ABC', step: 0.3, motion: true },
      { key: 'prime', name: '4DX Prime', price: 780, colour: '#7a5cff', real: '#2b2b33', blocks: [4, 8, 4], width: 0.66, pitch: 1.25, rows: 'DEFGH', step: 0.5, motion: true },
    ],
    facts: [
      ['Seats', 'Motion bases of 4 seats that heave, roll, pitch and vibrate'],
      ['At your seat', 'Air and water jets in the seat in front, leg ticklers, scent'],
      ['In the room', 'Wall fans, ceiling rain bars, fog vents, strobes, bubble machines'],
      ['Water', 'Has an on/off switch on your armrest'],
    ],
  },
  atmos: {
    key: 'atmos',
    label: 'Dolby Atmos',
    audi: 'Audi 4',
    tag: 'Object-based sound: every speaker is fed separately, including two overhead arrays.',
    ...STANDARD_ROOM,
    wall: '#17141e',
    panels: ['#26222f', '#1c1925'],
    carpet: ['#141220', 'rgba(255,201,60,.22)'],
    curtain: true,
    stage: true,
    mask: true,
    sconce: true,
    fovTarget: 43,
    atmos: true,
    overhead: 'atmos',
    tiers: withPrices([220, 320, 560], '#4a1421', '#2f2220'),
    facts: [
      ['Screen', '14.4 × 6 m, flat'],
      ['Sound', 'Dolby Atmos: screen, side, rear and two overhead speaker arrays'],
      ['How it works', 'Sounds are objects placed in 3D; the processor picks which speakers play them'],
      ['Side speakers', 'Run all the way to the screen so sound can travel smoothly'],
    ],
  },
}

/** 4DX Screen: the 4DX hall with a wall-to-wall front screen and both side walls as screens from the front corners. */
const FOURDX = BASE['4dx']
const SCREENX4: FormatConfig = {
  ...FOURDX,
  key: 'screenx4',
  label: '4DX Screen',
  audi: '4DX Screen Audi 6',
  screen: { width: 17.9, height: 7.46, centreY: 4.45, z: -10 },
  mask: false,
  fovTarget: 62,
  tag: '4DX motion seats and effects, plus the picture spreading onto both side walls in big scenes.',
  screenx: true,
  tiers: FOURDX.tiers.map((t, i) => ({ ...t, price: [850, 980][i] })),
  facts: [...FOURDX.facts, ['Side screens', 'Both side walls are projection screens. In big scenes the picture spreads onto them, then fades back to the front screen']],
}

export const FORMATS: Record<FormatKey, FormatConfig> = { ...BASE, screenx4: SCREENX4 }

export const isFormatKey = (k: string | null | undefined): k is FormatKey => !!k && k in FORMATS

/** A format's config, with any changes from the page laid over it. */
export function formatConfig(key: FormatKey, override?: Partial<FormatConfig>): FormatConfig {
  return override ? { ...FORMATS[key], ...override, key } : FORMATS[key]
}

/** Seat prices for a tier set: the page's prices where given, the config's otherwise. */
export type Prices = Record<string, number>
export const tierPrice = (cfg: FormatConfig, prices: Prices | undefined, tier: string) => prices?.[tier] ?? cfg.tiers.find((t) => t.key === tier)?.price ?? 0

/** Seated eye height above the seat's floor, and aisle width: the same in every hall. */
export const EYE = 1.15
export const AISLE = 1.3
/** How far 4DX motion seats are raised. */
export const MOTION_LIFT = 0.22

/** The hall for a show's format as the site names it (2D, 3D, IMAX 3D, 4DX, 4DX Screen, Dolby Atmos). */
export function formatKeyOf(format: string | null | undefined): FormatKey {
  const f = (format ?? '').toLowerCase()
  if (f.includes('imax')) return 'imax'
  if (f.includes('4dx') && /screen|screenx/.test(f)) return 'screenx4'
  if (f.includes('4dx')) return '4dx'
  if (f.includes('atmos')) return 'atmos'
  if (f.includes('3d')) return '3d'
  return '2d'
}

/**
 * Tier prices from one show price: the cheapest tier costs the show's price and the others
 * keep the config's steps above it.
 */
export function pricesFrom(cfg: FormatConfig, showPrice: number): Prices {
  const low = Math.min(...cfg.tiers.map((t) => t.price))
  return Object.fromEntries(cfg.tiers.map((t) => [t.key, showPrice + t.price - low]))
}
