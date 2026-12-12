// The one place that knows what time it is. Works out where the sun is for the visitor's
// local time and blends the whole city between night and day. Free of three.js, so the HTML UI
// can use it without loading the 3D chunk.

import { useSyncExternalStore } from 'react'
import { getPosition } from 'suncalc'

export type TimeMode = 'auto' | 'day' | 'sunset' | 'night'
export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk'

/**
 * Live values, changed in place every frame. 3D components read these inside useFrame.
 * Directions are unit vectors: x east, y up, z south.
 */
export const dayLive = {
  /** 0 = night, 1 = full day. */
  dayFactor: 0,
  /** How strongly the city's own lights are on: 1 at night, 0 by day. */
  glow: 1,
  /** 1 while the sun is near the horizon (sunrise and sunset colours). */
  golden: 0,
  /** Sun height above the horizon, in degrees. */
  altitude: -90,
  sunDir: { x: 0, y: -1, z: 0 },
}

export interface DayNightState {
  /** Rounded copy of the live value, for React. */
  dayFactor: number
  sunDir: { x: number; y: number; z: number }
  phase: DayPhase
  mode: TimeMode
  setMode: (mode: TimeMode) => void
}

// ------------------------------------------------------------------ Where the sun is

/** Delhi: used unless the visitor has already allowed this site to see their location. */
const DELHI = { lat: 28.61, lng: 77.21, utcOffsetHours: 5.5 }
let location: { lat: number; lng: number } | null = null

/** Pleasant fixed skies for the Day and Night buttons: sun from the south-west, or well below the horizon. */
const DAY_SKY = { altitude: 46, azimuth: 218 }
/** Low over the west end of the promenade, where the last light runs along the streets. */
const SUNSET_SKY = { altitude: 0.8, azimuth: 292 }
const NIGHT_SKY = { altitude: -42, azimuth: 330 }

/** ?time=debug shows a slider that sets the hour by hand. */
export const TIME_DEBUG = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('time') === 'debug'
let debugHour: number | null = null

function sunAt(now: Date, hour: number | null) {
  const h = hour ?? now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600
  if (location) {
    const at = new Date(now)
    if (hour !== null) at.setHours(0, Math.round(h * 60), 0, 0)
    return getPosition(at, location.lat, location.lng)
  }
  // Read the visitor's own clock as if it were on a wall in Delhi, so their noon is always daytime.
  const at = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) + (h - DELHI.utcOffsetHours) * 3600_000
  return getPosition(new Date(at), DELHI.lat, DELHI.lng)
}

// ------------------------------------------------------------------ Blending

const STORAGE_KEY = 'aura-time-mode'
const TRANSITION = 3.2

function savedMode(): TimeMode {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY)
    if (v === 'auto' || v === 'day' || v === 'sunset' || v === 'night') return v
  } catch {
    // Storage can be blocked; fall back to Auto.
  }
  return 'auto'
}

let mode: TimeMode = savedMode()
const target = { altitude: 0, azimuth: 0 }
const current = { altitude: 0, azimuth: 0 }
const tween = { on: false, t: 0, altitude: 0, azimuth: 0 }
/** True while the 3D scene is running and calling tickDayNight. */
let ticking = false

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const turn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180

function phaseNow(): DayPhase {
  if (current.altitude < -6) return 'night'
  if (current.altitude > 6) return 'day'
  return current.azimuth < 180 ? 'dawn' : 'dusk'
}

let state: DayNightState = { dayFactor: 0, sunDir: { x: 0, y: -1, z: 0 }, phase: 'night', mode, setMode }
const listeners = new Set<() => void>()

/** Updates the live values from the current sun position, and tells React when it matters. */
function apply() {
  const alt = (current.altitude * Math.PI) / 180
  const az = (current.azimuth * Math.PI) / 180
  dayLive.altitude = current.altitude
  dayLive.sunDir.x = Math.cos(alt) * Math.sin(az)
  dayLive.sunDir.y = Math.sin(alt)
  dayLive.sunDir.z = -Math.cos(alt) * Math.cos(az)
  dayLive.dayFactor = smooth(-6, 6, current.altitude)
  dayLive.glow = 1 - smooth(0.35, 1, dayLive.dayFactor)
  dayLive.golden = smooth(-5, 1.5, current.altitude) * (1 - smooth(3, 20, current.altitude))

  const phase = phaseNow()
  if (phase !== state.phase || mode !== state.mode || Math.abs(dayLive.dayFactor - state.dayFactor) > 0.04) {
    state = { dayFactor: Math.round(dayLive.dayFactor * 100) / 100, sunDir: { ...dayLive.sunDir }, phase, mode, setMode }
    listeners.forEach((l) => l())
  }
}

/** The welcome film keeps the city at night without touching the visitor's own choice. */
let held = false
export function holdNight(on: boolean) {
  if (held === on) return
  held = on
  retarget()
  if (on) snap()
  else beginTween()
}

function retarget() {
  const sky = held ? NIGHT_SKY : debugHour !== null ? sunAt(new Date(), debugHour) : mode === 'day' ? DAY_SKY : mode === 'sunset' ? SUNSET_SKY : mode === 'night' ? NIGHT_SKY : sunAt(new Date(), null)
  target.altitude = sky.altitude
  target.azimuth = sky.azimuth
}

function snap() {
  tween.on = false
  current.altitude = target.altitude
  current.azimuth = target.azimuth
  apply()
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Moves from the sky showing now to the target over TRANSITION seconds. */
function beginTween() {
  if (!ticking || reducedMotion()) {
    snap()
    return
  }
  tween.on = true
  tween.t = 0
  tween.altitude = current.altitude
  tween.azimuth = current.azimuth
}

export function setMode(next: TimeMode) {
  mode = next
  debugHour = null
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Not remembered, but still applied.
  }
  retarget()
  beginTween()
  apply()
}

/** Debug slider: show the sky at this hour (0–24) today. */
export function setDebugHour(hour: number) {
  debugHour = hour
  retarget()
  snap()
}

/** Called once per frame by the 3D scene, before anything reads dayLive. */
export function tickDayNight(dt: number) {
  if (tween.on) {
    tween.t = Math.min(1, tween.t + dt / TRANSITION)
    const e = tween.t * tween.t * (3 - 2 * tween.t)
    current.altitude = tween.altitude + (target.altitude - tween.altitude) * e
    current.azimuth = (tween.azimuth + turn(tween.azimuth, target.azimuth) * e + 360) % 360
    if (tween.t >= 1) tween.on = false
    apply()
    return
  }
  // Each minute's small step is eased in, so Auto never visibly jumps.
  const da = target.altitude - current.altitude
  const dz = turn(current.azimuth, target.azimuth)
  if (Math.abs(da) < 0.0005 && Math.abs(dz) < 0.0005) return
  const k = 1 - Math.exp(-dt * 0.8)
  current.altitude += da * k
  current.azimuth = (current.azimuth + dz * k + 360) % 360
  apply()
}

/** The 3D scene registers itself here; without it (no WebGL) changes apply at once. */
export function runDayNight() {
  ticking = true
  return () => {
    ticking = false
  }
}

/** Starts the clock: recalculates the sun every minute. Returns a stop function. */
export function startDayNight() {
  const update = () => {
    retarget()
    if (!ticking) snap()
  }
  const timer = window.setInterval(update, 60_000)
  // Timers sleep in background tabs; catch up on return.
  const onVisible = () => {
    if (document.visibilityState === 'visible') update()
  }
  document.addEventListener('visibilitychange', onVisible)

  // Never ask for permission: only use a location the visitor has already allowed.
  let stopped = false
  void navigator.permissions
    ?.query({ name: 'geolocation' })
    .then((p) => {
      if (stopped || p.state !== 'granted') return
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (stopped) return
          location = { lat: coords.latitude, lng: coords.longitude }
          retarget()
          if (mode === 'auto' && debugHour === null) beginTween()
        },
        () => {},
        { maximumAge: 3600_000, timeout: 10_000 },
      )
    })
    .catch(() => {})

  return () => {
    stopped = true
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

// Right from the first paint, before the 3D scene has loaded.
retarget()
snap()

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Time of day for React components. Inside useFrame read `dayLive` instead. */
export function useDayNight(): DayNightState {
  return useSyncExternalStore(subscribe, () => state)
}

/** Whether the HTML UI should wear its light or dark glass. */
export function useTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, () => (state.dayFactor > 0.62 ? 'light' : 'dark'))
}
