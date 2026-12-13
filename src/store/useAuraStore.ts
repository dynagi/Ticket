import { useSyncExternalStore } from 'react'
import type { CategoryId } from '../data/categories'
import { navigateTo } from '../app/navigator'
import { START } from '../navigation/graph'
import { introSeen, rememberIntro } from '../intro/seen'

/** overview – aerial view with the hero UI;  walk – street level, drag to look around. */
export type Mode = 'overview' | 'walk'

/**
 * loading – 3D assets are loading behind the loading screen
 * opening – the cinematic welcome is playing
 * intro   – camera sweeps in over the city
 * idle    – free to explore
 * moving  – camera is flying or walking somewhere
 * focused – standing inside a shop with its panel open
 */
export type Phase = 'loading' | 'opening' | 'intro' | 'idle' | 'moving' | 'focused'

export type NavCommand =
  | { type: 'goto'; node: string }
  /** Walk to any open spot on the ground. */
  | { type: 'walkTo'; x: number; z: number }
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
  /** The other shop whose door the visitor is standing at. */
  nearShop: CategoryId | null
  /** The way being walked, from here to its end: drawn on the ground and on the maps. */
  route: [number, number][] | null
  /** Play the cinematic welcome once the city has loaded. */
  wantsIntro: boolean
  /** The city map, or another panel opened from the navigation bar. */
  panel: 'map' | 'account' | null
  /** Cover while changing between places. */
  curtain: boolean
  /** Deep violet on the way in and out of the lobby, bright between the other cinema worlds. */
  curtainDark: boolean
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
  nearShop: null,
  route: null,
  wantsIntro: !introSeen(),
  panel: null,
  curtain: false,
  curtainDark: false,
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

const ready = () => state.phase !== 'loading' && state.phase !== 'opening'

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
  // Anyone who came straight to the cinema goes back to its door, not to the welcome film.
  auraStore.set({ wantsIntro: false })
  if (ready()) send({ type: 'atCinemaDoor' })
  else auraStore.set({ startAtCinema: true })
}

/** The AURA logo leads to the view from above instead. */
export function leaveForOverview() {
  auraStore.set({ startAtCinema: false })
  if (ready() && state.has3D) send({ type: 'overview' })
}

export function enterWalk() {
  if (ready() && state.has3D) send({ type: 'goto', node: START })
}

export function walkTo(node: string) {
  if (ready()) send({ type: 'goto', node })
}

export function walkToPoint(x: number, z: number) {
  if (ready()) send({ type: 'walkTo', x, z })
}

export function backToOverview() {
  if (ready()) send({ type: 'overview' })
}

/** E at a door: the cinema opens, the other shops are walked into. */
export function enterNearby() {
  if (state.phase !== 'idle') return
  if (state.nearCinema) enterCinema()
  else if (state.nearShop) selectCategory(state.nearShop)
}

/** Plays the welcome film again, from wherever the visitor is. */
export function replayIntro() {
  if (!ready() || !state.has3D) return
  auraStore.set({ phase: 'opening', mode: 'overview', selected: null, hovered: null, route: null, atNode: null, panel: null })
}

/** The film is over, or was skipped: on to the city. */
export function finishIntro() {
  if (state.phase !== 'opening') return
  rememberIntro()
  auraStore.set({ wantsIntro: false, phase: 'intro' })
}

export function openPanel(panel: AuraState['panel']) {
  auraStore.set({ panel })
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

/** What the visitor's keys are asking for while walking freely; read by the camera every frame. */
export const walkKeys = { forward: 0, turn: 0, fast: false }
