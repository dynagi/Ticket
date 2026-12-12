import { useSyncExternalStore } from 'react'
import type { CategoryId } from '../data/categories'
import { navigateTo } from '../app/navigator'

/** overview – aerial view with the hero UI;  walk – street level, drag to look around. */
export type Mode = 'overview' | 'walk'

/**
 * loading – 3D assets are loading behind the loading screen
 * intro   – camera sweeps in over the city
 * idle    – free to explore
 * moving  – camera is flying or walking somewhere
 * focused – standing inside a shop with its panel open
 */
export type Phase = 'loading' | 'intro' | 'idle' | 'moving' | 'focused'

export type NavCommand =
  | { type: 'goto'; node: string }
  | { type: 'enter'; id: CategoryId }
  | { type: 'exit' }
  /** Through the cinema doorway, then on to /cinema. */
  | { type: 'enterCinema' }
  /** Stand at the cinema door at once, with no walk. */
  | { type: 'atCinemaDoor' }
  | { type: 'overview' }
  | { type: 'turn'; delta: number }
  | { type: 'step'; dir: 1 | -1 }

export interface AuraState {
  mode: Mode
  phase: Phase
  hovered: CategoryId | null
  selected: CategoryId | null
  atNode: string | null
  command: { seq: number; cmd: NavCommand } | null
  audioOn: boolean
  progress: number
  has3D: boolean
  /** The visitor prefers plain pages to 3D scenes inside the cinema. */
  simple: boolean
  /** False while the visitor is in the cinema and the city is hidden. */
  inCity: boolean
  /** Close enough to the cinema to go in. */
  nearCinema: boolean
  /** Bright cover while changing between city and lobby. */
  curtain: boolean
  /** Start at the cinema door rather than with the aerial intro (coming back from the cinema). */
  startAtCinema: boolean
}

let state: AuraState = {
  mode: 'overview',
  phase: 'loading',
  hovered: null,
  selected: null,
  atNode: null,
  command: null,
  audioOn: false,
  progress: 0,
  has3D: true,
  simple: false,
  inCity: true,
  nearCinema: false,
  curtain: false,
  startAtCinema: false,
}

const listeners = new Set<() => void>()

export const auraStore = {
  get: () => state,
  set(partial: Partial<AuraState>) {
    state = { ...state, ...partial }
    listeners.forEach((l) => l())
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

export function useAura<T>(selector: (s: AuraState) => T): T {
  return useSyncExternalStore(auraStore.subscribe, () => selector(auraStore.get()))
}

let seq = 0
function send(cmd: NavCommand) {
  auraStore.set({ command: { seq: ++seq, cmd } })
}

const ready = () => state.phase !== 'loading'

/** Walk (or fly down and walk) to a shop and step inside; its panel opens on arrival. The cinema stops at its door. */
export function selectCategory(id: CategoryId) {
  if (!ready()) return
  if (id === 'movies') {
    if (!state.has3D) navigateTo('/cinema')
    else if (state.nearCinema && state.phase === 'idle') enterCinema()
    else {
      auraStore.set({ selected: null, hovered: null })
      send({ type: 'enter', id })
    }
    return
  }
  if (!state.has3D) {
    auraStore.set({ selected: id, phase: 'focused' })
    return
  }
  if (state.selected === id && state.phase === 'focused') return
  auraStore.set({ selected: id, hovered: null })
  send({ type: 'enter', id })
}

/** Step back out of the shop onto the street. */
export function closeCategory() {
  if (!state.selected) return
  if (!state.has3D) {
    auraStore.set({ selected: null, phase: 'idle' })
    return
  }
  send({ type: 'exit' })
}

/** From the pavement through the glowing doorway. */
export function enterCinema() {
  if (ready() && state.nearCinema && state.phase === 'idle') send({ type: 'enterCinema' })
}

/** Called on entering /cinema: the way back leads to the cinema door. */
export function waitAtCinemaDoor() {
  if (!state.has3D) return
  if (ready()) send({ type: 'atCinemaDoor' })
  else auraStore.set({ startAtCinema: true })
}

/** The AURA logo leads to the view from above instead. */
export function leaveForOverview() {
  auraStore.set({ startAtCinema: false })
  if (ready() && state.has3D) send({ type: 'overview' })
}

export function enterWalk() {
  if (ready() && state.has3D) send({ type: 'goto', node: 'C_S' })
}

export function walkTo(node: string) {
  if (ready()) send({ type: 'goto', node })
}

export function backToOverview() {
  if (ready()) send({ type: 'overview' })
}

export function turn(delta: number) {
  if (state.mode === 'walk' && state.phase === 'idle') send({ type: 'turn', delta })
}

export function step(dir: 1 | -1) {
  if (state.mode === 'walk' && state.phase === 'idle') send({ type: 'step', dir })
}

export function setHovered(id: CategoryId | null) {
  if (state.hovered !== id) auraStore.set({ hovered: id })
}
