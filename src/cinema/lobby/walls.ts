import type { Movie } from '../../data/cinema/types'
import type { Look, Section } from './hall'

// The hall as an aquarium tunnel: the vault and the floor are panes of glass, and behind every pane a
// film plays, the way fish swim past a tunnel under the sea. Look left, right, up or down at your feet
// and there is a film. This file says where every pane is and which film is behind it; the drawing is
// in Aquarium.tsx.

/** Where the arches stand, front to back. The panes fill the bays between them. */
export const ARCHES = [10, 3, -4, -11, -18, -25, -32, -39]
/** The vault's radius, and the panes' radius just inside it. */
const VAULT = 13
export const PANE_R = 12.86

/** right: the right wall. top: the ceiling. left: the left wall. floorL and floorR: the two halves of the floor. */
export type PaneKind = 'right' | 'top' | 'left' | 'floorL' | 'floorR'
export const KINDS: PaneKind[] = ['right', 'top', 'left', 'floorL', 'floorR']

export interface Pane {
  key: string
  kind: PaneKind
  /** Bay number, front (behind the visitor) to back (the main screen). */
  bay: number
  /** Front and back of the pane, along the hall. */
  z0: number
  z1: number
  /** Around the vault, in radians from the right side of the floor; or across the floor, in metres. */
  a0: number
  a1: number
  /** Width over height, as the visitor sees it. */
  ratio: number
  /** Width and height in metres. */
  size: [number, number]
  /** Middle of the pane. */
  at: [number, number, number]
  /** Points spread over the pane, to tell how squarely it is looked at even when its middle is out of sight. */
  spots: [number, number, number][]
}

/** Upright panes (the walls) play the films' upright previews; the wide ones (ceiling and floor) their wide clips. */
export const tallPane = (k: PaneKind) => k === 'right' || k === 'left'

const GAP = 0.012
const THIRD = Math.PI / 3

/** Every pane in the hall. */
export function makePanes(): Pane[] {
  const edges = [16, ...ARCHES]
  const out: Pane[] = []
  for (let bay = 0; bay < edges.length - 1; bay++) {
    // Clear of the arches, and of the end wall at the front.
    const z1 = edges[bay] - (bay === 0 ? 0.2 : 0.45)
    const z0 = edges[bay + 1] + 0.45
    const zm = (z0 + z1) / 2
    const long = z1 - z0
    for (const kind of KINDS) {
      let a0: number
      let a1: number
      if (kind === 'right') [a0, a1] = [0, THIRD - GAP]
      else if (kind === 'top') [a0, a1] = [THIRD + GAP, 2 * THIRD - GAP]
      else if (kind === 'left') [a0, a1] = [2 * THIRD + GAP, Math.PI]
      else if (kind === 'floorL') [a0, a1] = [-(VAULT - 0.3), -0.03]
      else [a0, a1] = [0.03, VAULT - 0.3]
      const floor = kind === 'floorL' || kind === 'floorR'
      const across = floor ? a1 - a0 : PANE_R * (a1 - a0)
      const am = (a0 + a1) / 2
      const point = (a: number, z: number): [number, number, number] => (floor ? [a, -0.05, z] : [PANE_R * Math.cos(a), PANE_R * Math.sin(a), z])
      const at = point(am, zm)
      const spots: [number, number, number][] = []
      for (const i of [0.12, 0.5, 0.88]) for (const j of [0.15, 0.5, 0.85]) spots.push(point(a0 + (a1 - a0) * i, z0 + long * j))
      // Walls are seen with the hall running across them; the ceiling and floor with it running up them.
      const size: [number, number] = tallPane(kind) ? [long, across] : [across, long]
      out.push({ key: `${bay}:${kind}`, kind, bay, z0, z1, a0, a1, ratio: size[0] / size[1], size, at, spots })
    }
  }
  return out
}

/** Every film in the lobby, once each. */
export const poolOf = (sections: Section[]) => [...new Map(sections.flatMap((s) => s.films).map((m) => [m.id, m])).values()]

const tallVideo = (m: Movie) => Boolean(m.clipUrl)
const wideVideo = (m: Movie) => Boolean(m.screenClip)

/**
 * Which film is behind each pane. Films with a video of their own go nearest the visitor and the
 * main screen, where they are seen most; the rest fill the hall further off. No film is behind two
 * panes of the same bay or of the bay beside it, so the same picture never shows twice side by side.
 */
export function fillPanes(panes: Pane[], pool: Movie[]): Map<string, Movie> {
  const out = new Map<string, Movie>()
  if (!pool.length) return out
  const byTalk = [...pool].sort((a, b) => b.popularity - a.popularity)
  const tall = [...byTalk.filter(tallVideo), ...byTalk.filter((m) => !tallVideo(m))]
  const wide = [...byTalk.filter(wideVideo), ...byTalk.filter((m) => !wideVideo(m))]
  // The visitor stands in bay 2, with bay 1 behind them; the main screen is past the last bay.
  const bays = [...new Set(panes.map((p) => p.bay))].sort((a, b) => Math.abs(a - 2) - Math.abs(b - 2) || b - a)
  const usedIn = new Map<number, Set<string>>()
  const next = { tall: 0, wide: 0 }
  for (const bay of bays) {
    const near = new Set([...(usedIn.get(bay - 1) ?? []), ...(usedIn.get(bay + 1) ?? [])])
    const here = new Set<string>()
    usedIn.set(bay, here)
    for (const p of panes.filter((x) => x.bay === bay)) {
      const list = tallPane(p.kind) ? tall : wide
      const which = tallPane(p.kind) ? 'tall' : 'wide'
      let pick = list[next[which] % list.length]
      for (let i = 0; i < list.length; i++) {
        const m = list[(next[which] + i) % list.length]
        if (!here.has(m.id) && !near.has(m.id)) {
          pick = m
          next[which] += i
          break
        }
      }
      next[which]++
      here.add(pick.id)
      out.set(p.key, pick)
    }
  }
  return out
}

/** The section a film from the walls opens in: the first that has it. */
export function lookFor(m: Movie, sections: Section[]): Look {
  const has = (look: Look) => sections.some((s) => s.id === look && s.films.some((x) => x.id === m.id))
  return (['trending', 'now', 'soon', 'featured'] as Look[]).find(has) ?? 'trending'
}

/** Films with a wide video, to take turns on the main screen. */
export const featureList = (sections: Section[]) => poolOf(sections).filter((m) => m.screenClip).sort((a, b) => b.popularity - a.popularity)

/**
 * How much each pane's video matters right now (see runClips), worked out by the aquarium and read by
 * every pane and the main screen; and the pane last chosen, whose film the panel shows.
 */
export const wallPlay = { ranks: new Map<string, number>(), focus: null as string | null }
