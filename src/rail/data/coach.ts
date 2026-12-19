// Inside a coach: where every berth or seat sits, in metres, and which have gone. Pure, so the 3D
// coach and the list beside it agree on every berth.
//
// A coach is laid out along z, from one vestibule to the other, with x across it. The aisle runs
// down the +x side, so the bays of berths are on the -x side and the side berths are on +x, as in
// a real Indian Railways sleeper.

import { berthsPerCoach, CLASSES, rng, type ClassId, type Coach, type Layout, type Train } from './trains'

/** An LHB coach, which every class here is built as. */
export const COACH = {
  /** Over the buffers. */
  length: 23.5,
  /** Outside the body. */
  width: 3.24,
  /** Inside, wall to wall. */
  inner: 2.96,
  /** Floor to ceiling inside. */
  height: 2.55,
  /** The run between the vestibules and the toilets that has berths in it. */
  usable: 19.8,
  /** The coach floor above the rail. */
  floor: 1.28,
}

export type BerthKind = 'LB' | 'MB' | 'UB' | 'SL' | 'SU' | 'WS' | 'MS' | 'AS'

export const BERTH_NAMES: Record<BerthKind, string> = {
  LB: 'Lower', MB: 'Middle', UB: 'Upper', SL: 'Side lower', SU: 'Side upper',
  WS: 'Window', MS: 'Middle', AS: 'Aisle',
}

export interface Berth {
  /** The number printed over it. */
  n: number
  kind: BerthKind
  /** Which bay, cabin or row it is in, from 0. */
  bay: number
  /** For first class, the cabin letter. */
  cabin?: string
  /** Its middle, in the coach's own metres, and how high it is off the floor. */
  x: number
  y: number
  z: number
  /** Lies along the coach (side berths), rather than across it. */
  along: boolean
  /** A seat rather than a berth. */
  seat: boolean
  /** Which wall its window is in: -1 or 1. */
  side: -1 | 1
  window: boolean
  taken: boolean
}

export interface CoachPlan {
  coach: Coach
  klass: ClassId
  layout: Layout
  berths: Berth[]
  /** Bays, cabins or rows, and how far apart they are. */
  bays: number
  pitch: number
}

/** The far end of the usable run, from which bays are counted. */
const START = -COACH.usable / 2

/** Every berth in a coach of this layout, all of them free. */
export function layoutBerths(layout: Layout): { berths: Omit<Berth, 'taken'>[]; bays: number; pitch: number } {
  const berths: Omit<Berth, 'taken'>[] = []
  const put = (b: Omit<Berth, 'taken'>) => berths.push(b)
  switch (layout) {
    case 'bays8':
    case 'bays6': {
      const bays = 9
      const pitch = COACH.usable / bays
      const three = layout === 'bays8'
      const tiers: [BerthKind, number][] = three ? [['LB', 0.45], ['MB', 1.15], ['UB', 1.85]] : [['LB', 0.45], ['UB', 1.6]]
      let n = 1
      for (let b = 0; b < bays; b++) {
        const z0 = START + b * pitch
        for (const z of [z0 + 0.38, z0 + pitch - 0.38]) {
          for (const [kind, y] of tiers) put({ n: n++, kind, bay: b, x: -0.52, y, z, along: false, seat: false, side: -1, window: kind === 'LB' })
        }
        put({ n: n++, kind: 'SL', bay: b, x: 1.12, y: 0.45, z: z0 + pitch / 2, along: true, seat: false, side: 1, window: true })
        put({ n: n++, kind: 'SU', bay: b, x: 1.12, y: 1.85, z: z0 + pitch / 2, along: true, seat: false, side: 1, window: false })
      }
      return { berths, bays, pitch }
    }
    case 'cabins': {
      const bays = 6
      const pitch = COACH.usable / bays
      let n = 1
      for (let c = 0; c < bays; c++) {
        const z0 = START + c * pitch
        // The two end compartments are coupés of two; the middle four are cabins of four.
        const coupe = c === 0 || c === bays - 1
        const stacks = coupe ? [z0 + 0.5] : [z0 + 0.5, z0 + pitch - 0.5]
        for (const z of stacks) {
          for (const [kind, y] of [['LB', 0.48], ['UB', 1.55]] as [BerthKind, number][]) {
            put({ n: n++, kind, bay: c, cabin: 'ABCDEF'[c], x: -0.42, y, z, along: false, seat: false, side: -1, window: kind === 'LB' })
          }
        }
      }
      return { berths, bays, pitch }
    }
    case 'chair5':
    case 'chair4': {
      const five = layout === 'chair5'
      const bays = five ? 16 : 14
      const pitch = (COACH.usable - 1) / bays
      const across: [number, BerthKind][] = five
        ? [[-1.12, 'WS'], [-0.64, 'AS'], [0.26, 'AS'], [0.72, 'MS'], [1.18, 'WS']]
        : [[-1.08, 'WS'], [-0.58, 'AS'], [0.58, 'AS'], [1.08, 'WS']]
      let n = 1
      for (let r = 0; r < bays; r++) {
        const z = START + 0.5 + pitch * (r + 0.5)
        for (const [x, kind] of across) put({ n: n++, kind, bay: r, x, y: 0.46, z, along: false, seat: true, side: x < 0 ? -1 : 1, window: kind === 'WS' })
      }
      return { berths, bays, pitch }
    }
  }
}

/**
 * One coach of a train on its day, with the berths that have gone. How full it is follows the
 * berths the train has left in the class, so the board at the booking window and the coach agree.
 */
export function coachPlan(train: Train, coachId: string): CoachPlan | null {
  const coach = train.rake.find((c) => c.id === coachId)
  if (!coach || !coach.klass) return null
  const klass = CLASSES[coach.klass]
  const { berths, bays, pitch } = layoutBerths(klass.layout)
  const coaches = train.rake.filter((c) => c.klass === coach.klass).length
  const total = coaches * berthsPerCoach(klass.layout)
  const free = (train.left[coach.klass] ?? 0) / Math.max(1, total)
  const r = rng(`${train.id}-${coach.id}`)
  return {
    coach,
    klass: coach.klass,
    layout: klass.layout,
    bays,
    pitch,
    berths: berths.map((b) => ({ ...b, taken: r() > free })),
  }
}

/** The coaches of a class on a train, for moving along to the next one. */
export const coachesIn = (train: Train, klass: ClassId) => train.rake.filter((c) => c.klass === klass)

/** Free berths in a coach. */
export const freeBerths = (plan: CoachPlan) => plan.berths.filter((b) => !b.taken)

/** Kinds of berth people ask for, in the order they are usually asked for. */
export const PREFERENCES: BerthKind[] = ['LB', 'SL', 'MB', 'UB', 'SU', 'WS', 'AS', 'MS']

/**
 * The berth to offer first: one of the kind asked for if there is one, else the most comfortable
 * free one. Lower berths are what most people want; on a seat, the window.
 */
export function bestBerth(plan: CoachPlan, want?: BerthKind | null): Berth | null {
  const free = freeBerths(plan)
  if (!free.length) return null
  if (want) {
    const match = free.find((b) => b.kind === want)
    if (match) return match
  }
  for (const kind of PREFERENCES) {
    // Towards the middle of the coach, away from the doors and the toilets.
    const of = free.filter((b) => b.kind === kind).sort((a, b) => Math.abs(a.z) - Math.abs(b.z))
    if (of.length) return of[0]
  }
  return free[0]
}

/** A berth's full name, as it is printed on a ticket: "B3 · 21 Lower". */
export const berthLabel = (plan: CoachPlan, b: Berth) =>
  `${plan.coach.id} · ${b.cabin ? `Cabin ${b.cabin} · ` : ''}${b.n} ${BERTH_NAMES[b.kind]}`
