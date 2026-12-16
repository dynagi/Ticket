import * as THREE from 'three'
import type { CitySummary, Movie } from '../../../data/cinema/types'
import { makeText } from '../parts'
import { Kit, series } from './kit'

// What rides on the walls of the tube between cities: the films showing in the city ahead, its
// name in its own script, and a few things from its streets and skies.

/** The city's name as its people write it. */
const SCRIPT: Record<string, string> = {
  mumbai: 'मुंबई',
  delhi: 'दिल्ली',
  bengaluru: 'ಬೆಂಗಳೂರು',
  hyderabad: 'హైదరాబాద్',
  chennai: 'சென்னை',
  kolkata: 'কলকাতা',
  pune: 'पुणे',
  ahmedabad: 'અમદાવાદ',
  jaipur: 'जयपुर',
  kochi: 'കൊച്ചി',
}
/** The languages its cinemas show most, first to last. */
const SPEAKS: Record<string, string[]> = {
  mumbai: ['Hindi', 'Marathi'],
  delhi: ['Hindi', 'Punjabi'],
  bengaluru: ['Kannada', 'Tamil', 'Telugu'],
  hyderabad: ['Telugu', 'Hindi'],
  chennai: ['Tamil', 'Telugu'],
  kolkata: ['Bengali', 'Hindi'],
  pune: ['Marathi', 'Hindi'],
  ahmedabad: ['Gujarati', 'Hindi'],
  jaipur: ['Hindi', 'Punjabi'],
  kochi: ['Malayalam', 'Tamil'],
}
type Thing = 'taxi' | 'yellowTaxi' | 'auto' | 'kite' | 'houseboat' | 'reel'
/** Something from its streets, skies or water. */
const THINGS: Record<string, Thing[]> = {
  mumbai: ['taxi', 'auto'],
  delhi: ['kite', 'auto'],
  bengaluru: ['auto', 'kite'],
  hyderabad: ['auto', 'kite'],
  chennai: ['auto', 'kite'],
  kolkata: ['yellowTaxi', 'kite'],
  pune: ['auto', 'kite'],
  ahmedabad: ['kite', 'kite'],
  jaipur: ['kite', 'auto'],
  kochi: ['houseboat', 'auto'],
}

/** Films for the city ahead: its own languages first, then the most talked about. */
export function filmsFor(city: string, films: Movie[]) {
  const speaks = SPEAKS[city] ?? ['Hindi']
  const rank = (m: Movie) => {
    const i = speaks.findIndex((l) => m.languages.includes(l))
    return i < 0 ? speaks.length : i
  }
  return [...films].sort((a, b) => rank(a) - rank(b) || b.popularity - a.popularity)
}
const small = (url: string) => url.replace(/\/t\/p\/(w\d+|original)\//, '/t/p/w185/')

const things = new Map<Thing, THREE.BufferGeometry>()
export function thing(kind: Thing) {
  let g = things.get(kind)
  if (g) return g
  const k = new Kit().at(1)
  const wheel = (x: number, z: number, r = 0.07) => k.paint('#1d1b24').put(new THREE.CylinderGeometry(r, r, 0.05, 12), [x, r, z], [Math.PI / 2, 0, 0])
  if (kind === 'taxi' || kind === 'yellowTaxi') {
    // Mumbai's black-and-yellow Padmini; Kolkata's yellow Ambassador.
    const low = kind === 'taxi' ? '#1f1d26' : '#f3c21b'
    k.paint(low).block(0.8, 0.18, 0.36, 0, 0.07, 0)
    k.paint('#f3c21b').block(0.46, 0.17, 0.33, -0.04, 0.25, 0)
    k.paint('#9fc6e8').block(0.47, 0.1, 0.3, -0.04, 0.28, 0)
    k.paint('#ffe7a0', 1.6).block(0.02, 0.04, 0.26, 0.4, 0.14, 0)
    for (const x of [-0.26, 0.26]) for (const z of [-0.17, 0.17]) wheel(x, z)
  } else if (kind === 'auto') {
    // An auto-rickshaw: green body, yellow canopy, one wheel in front and two behind.
    k.paint('#2f8f4e').block(0.56, 0.2, 0.38, 0, 0.08, 0)
    k.paint('#2f8f4e').block(0.12, 0.3, 0.3, 0.24, 0.12, 0)
    k.paint('#f2c230').block(0.6, 0.05, 0.42, -0.02, 0.5, 0)
    k.paint('#f2c230').block(0.04, 0.24, 0.04, 0.26, 0.27, 0.17)
    k.paint('#f2c230').block(0.04, 0.24, 0.04, 0.26, 0.27, -0.17)
    k.paint('#1d1b24').block(0.04, 0.3, 0.38, -0.29, 0.22, 0)
    k.paint('#ffe7a0', 1.6).block(0.02, 0.05, 0.05, 0.31, 0.32, 0)
    wheel(0.3, 0, 0.06)
    for (const z of [-0.18, 0.18]) wheel(-0.18, z, 0.065)
  } else if (kind === 'kite') {
    // A paper kite, two colours, with its tail.
    const colours = ['#ff4f7b', '#ffc83d']
    for (const [i, s] of [1, -1].entries()) {
      const shape = new THREE.Shape()
      shape.moveTo(0, 0.42)
      shape.lineTo(s * 0.3, 0.05)
      shape.lineTo(0, -0.32)
      shape.lineTo(0, 0.42)
      k.paint(colours[i]).put(new THREE.ShapeGeometry(shape), [0, 0, 0])
    }
    k.paint('#7a3b2a').beam([0, 0.42, 0.01], [0, -0.32, 0.01], 0.012)
    k.beam([-0.3, 0.05, 0.01], [0.3, 0.05, 0.01], 0.01)
    k.paint('#ff8a3d')
    for (let i = 0; i < 4; i++) k.beam([Math.sin(i) * 0.04, -0.32 - i * 0.12, 0], [Math.sin(i + 1) * 0.04, -0.44 - i * 0.12, 0], 0.012)
  } else if (kind === 'houseboat') {
    // A Kerala houseboat: a long wooden hull under a thatched barrel roof.
    k.paint('#6e4423').put(new THREE.CylinderGeometry(0.16, 0.16, 1.0, 14, 1, false, Math.PI / 2, Math.PI), [0, 0.16, 0], [0, 0, Math.PI / 2], [1, 0.7, 1.2])
    k.paint('#c9a35a').put(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 14, 1, false, -Math.PI / 2, Math.PI), [0, 0.2, 0], [0, 0, Math.PI / 2], [1, 1.1, 1])
    k.paint('#ffd88a', 1.4).block(0.5, 0.06, 0.02, 0, 0.21, 0.2)
  } else {
    // A film reel.
    k.paint('#f2c14e', 0.3).put(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 32), [0, 0, 0], [Math.PI / 2, 0, 0])
    k.paint('#3a2a52')
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      k.put(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 14), [Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0], [Math.PI / 2, 0, 0])
    }
    k.put(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 12), [0, 0, 0], [Math.PI / 2, 0, 0])
  }
  g = k.done()
  g.center()
  things.set(kind, g)
  return g
}

/** One thing on the tube wall: how far along (0 to 1), where round the wall, how far off the middle. */
export interface Rider {
  key: string
  kind: 'poster' | 'sign' | Thing
  film?: Movie
  u: number
  angle: number
  off: number
  size: number
  spin: number
  /** The camera pauses in front of it. */
  stop: boolean
}

/**
 * What rides along on the way to a city. The camera pauses at the stops, spread evenly through the
 * tube; a few more films and things pass by between them.
 */
export function ridersFor(city: string, films: Movie[], few: boolean, seed: number): Rider[] {
  const r = series(seed * 97 + 13)
  const posters = filmsFor(city, films).slice(0, few ? 3 : 6)
  const items = [...(THINGS[city] ?? ['auto']), 'reel' as Thing].slice(0, few ? 1 : 3)
  type Base = Omit<Rider, 'u' | 'angle' | 'stop'>
  const P = (i: number): Base | null => (posters[i] ? { key: `p${i}`, kind: 'poster', film: posters[i], off: 2.05, size: 1.1, spin: 0 } : null)
  const T = (i: number): Base | null => {
    const t = items[i]
    return t ? { key: `t${i}`, kind: t, off: t === 'kite' ? 1.9 : 2.1, size: t === 'houseboat' ? 1.3 : 1, spin: t === 'kite' ? 0 : 0.7 } : null
  }
  const S: Base = { key: 'sign', kind: 'sign', off: 1.7, size: few ? 0.9 : 1.05, spin: 0 }
  const stops = (few ? [P(0), S, P(1), T(0), P(2)] : [P(0), P(1), S, T(0), P(2), P(3)]).filter((x): x is Base => !!x)
  const extras = (few ? [] : [P(4), T(1), P(5), T(2)]).filter((x): x is Base => !!x)
  const out: Rider[] = stops.map((x, i) => ({ ...x, stop: true, u: 0.1 + (i / Math.max(1, stops.length - 1)) * 0.8, angle: i * 2.5 + r() * 0.4 }))
  if (out.length > 1)
    extras.forEach((x, i) => {
      const j = i % (out.length - 1)
      out.push({ ...x, stop: false, u: (out[j].u + out[j + 1].u) / 2, angle: (out[j].angle + out[j + 1].angle) / 2 + Math.PI })
    })
  return out
}

const posterTextures = new Map<string, THREE.Texture>()
export function posterTexture(url: string) {
  const key = small(url)
  let t = posterTextures.get(key)
  if (!t) {
    t = new THREE.TextureLoader().setCrossOrigin('anonymous').load(key)
    t.colorSpace = THREE.SRGBColorSpace
    posterTextures.set(key, t)
  }
  return t
}

export function signTexture(city: CitySummary) {
  const local = SCRIPT[city.id] ?? city.name
  return makeText(1024, 384, (c, w, h) => {
    c.fillStyle = 'rgba(255,255,255,0.82)'
    c.strokeStyle = 'rgba(255,200,61,0.95)'
    c.lineWidth = 8
    c.beginPath()
    c.roundRect(8, 8, w - 16, h - 16, 60)
    c.fill()
    c.stroke()
    c.fillStyle = '#4b22d6'
    c.font = '700 150px "Nirmala UI", "Noto Sans Devanagari", "Noto Sans", system-ui, sans-serif'
    c.fillText(local, w / 2, h * 0.43, w - 80)
    c.fillStyle = '#151a3d'
    c.font = '800 64px Sora, system-ui, sans-serif'
    c.fillText(`Next stop: ${city.name}`, w / 2, h * 0.8, w - 80)
  })
}

