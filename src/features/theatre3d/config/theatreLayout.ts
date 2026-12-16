// The shape of a 2D cinema hall, in metres: three price tiers of rows climbing away from the
// screen, aisles, the screen itself, the speakers and the room around them. Pure data, so the
// seat maths, the 3D room and the plain seat map all read the same numbers.

export type TierKey = 'classic' | 'prime' | 'recliner'

export interface TierLayout {
  name: string
  /** Seat colour on the seat map. */
  colour: string
  /** Seat colour once you sit down and the hall looks real: velvet or leather. */
  real: string
  /** Seats in the left, middle and right blocks of each row. */
  blocks: [number, number, number]
  /** Seat width. */
  width: number
  /** Row spacing, front to back. */
  pitch: number
  /** Row letters, front to back. */
  rows: string
}

export interface Speaker {
  name: string
  /** L, C, R, S (subwoofer); surrounds have no key. */
  key?: 'L' | 'C' | 'R' | 'S'
  /** -1 left wall, 1 right wall, for surrounds. */
  side?: -1 | 0 | 1
  rear?: boolean
  at: [number, number, number]
}

export interface TheatreLayout {
  screen: { width: number; height: number; centreY: number; z: number }
  /** Seated eye height above the seat's floor. */
  eye: number
  aisle: number
  /** Half the room's width. */
  roomX: number
  frontZ: number
  backZ: number
  roomHeight: number
  /** Where the first row sits. */
  firstRowZ: number
  /** Floor rise per row: flat front rows, then stadium steps. */
  rise: { front: number; flatRows: number; step: number; reclinerStep: number }
  tiers: Record<TierKey, TierLayout>
  tierOrder: TierKey[]
  door: { z0: number; z1: number; height: number }
  /** The projection booth window in the back wall. */
  booth: [number, number, number]
  speakers: Speaker[]
  surrounds: Speaker[]
}

const ROOM_X = 12
const BACK_Z = 11

function surrounds(): Speaker[] {
  const list: Speaker[] = []
  for (const z of [-6, -2.5, 1, 4.5, 8])
    for (const s of [-1, 1] as const) list.push({ name: s < 0 ? 'Left surround' : 'Right surround', side: s, at: [s * (ROOM_X - 0.3), 6.4, z] })
  for (const x of [-6, -2, 2, 6]) list.push({ name: 'Rear surround', rear: true, side: Math.sign(x) as -1 | 1, at: [x, 6.6, BACK_Z - 0.3] })
  return list
}

/** Audi 3 from the reference: 4 Classic, 6 Prime and 2 Recliner rows, 228 seats. */
export const theatreLayout: TheatreLayout = {
  screen: { width: 14.4, height: 6, centreY: 4.6, z: -13 },
  eye: 1.15,
  aisle: 1.3,
  roomX: ROOM_X,
  frontZ: -14.5,
  backZ: BACK_Z,
  roomHeight: 10.5,
  firstRowZ: -5.5,
  rise: { front: 0.12, flatRows: 4, step: 0.45, reclinerStep: 0.5 },
  tiers: {
    classic: { name: 'Classic', colour: '#d23a55', real: '#701223', blocks: [4, 10, 4], width: 0.6, pitch: 1.0, rows: 'ABCD' },
    prime: { name: 'Prime', colour: '#7a5cff', real: '#701223', blocks: [5, 12, 5], width: 0.62, pitch: 1.1, rows: 'EFGHIJ' },
    recliner: { name: 'Recliner', colour: '#1fa89c', real: '#3d2621', blocks: [3, 6, 3], width: 1.0, pitch: 1.8, rows: 'KL' },
  },
  tierOrder: ['classic', 'prime', 'recliner'],
  door: { z0: 8.8, z1: 10.4, height: 2.5 },
  booth: [0, 8.6, BACK_Z - 0.05],
  speakers: [
    { name: 'Left screen', key: 'L', at: [-5.2, 4.4, -13.5] },
    { name: 'Centre screen', key: 'C', at: [0, 4.4, -13.5] },
    { name: 'Right screen', key: 'R', at: [5.2, 4.4, -13.5] },
    { name: 'Subwoofer', key: 'S', at: [0, 1, -13.5] },
  ],
  surrounds: surrounds(),
}

export type Prices = Record<TierKey, number>
