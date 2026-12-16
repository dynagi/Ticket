import * as THREE from 'three'
import { Kit, series } from './kit'

// What lies round a city's island, out to the horizon: the rest of the city as a skyline, a couple
// of its other landmarks standing out against the sky, and the sea, river or land it is built on.

export type Shore = 'sea' | 'river' | 'land'
export type Far = 'victoria' | 'minar' | 'qutub' | 'sealink' | 'clock' | 'lotus' | 'twin' | 'tomb' | 'lighthouse' | 'temple' | 'fort'

export interface Look {
  /** Most buildings stand between `low` and `mid` high; a share (`towers`) rise to about `tall`. */
  low: number
  mid: number
  tall: number
  towers: number
  /** Colours of the walls, picked at random. */
  walls: string[]
  /** Share of windows lit. */
  lit: number
  shore: Shore
  water: string
  ground: string
  /** Other landmarks, at an angle round the horizon. */
  far: { kind: Far; angle: number; at?: number }[]
  /** Kites flying over it; boats on its water. */
  kites: boolean
  boats: boolean
}

const COOL = ['#a99be6', '#b5a8ee', '#9f93d9', '#c0b4f2', '#aab4ea']
const WARM = ['#c9a7c8', '#bfa3d6', '#d1b0c4', '#b4a2dc', '#c7b0e0']

export const LOOKS: Record<string, Look> = {
  mumbai: { low: 5, mid: 14, tall: 32, towers: 0.22, walls: COOL, lit: 0.42, shore: 'sea', water: '#6f86c9', ground: '#cfc3f2', far: [{ kind: 'sealink', angle: 2.3 }, { kind: 'clock', angle: 4.6, at: 82 }], kites: false, boats: true },
  delhi: { low: 3, mid: 9, tall: 18, towers: 0.06, walls: WARM, lit: 0.34, shore: 'land', water: '#7c8fc6', ground: '#d8c9e9', far: [{ kind: 'qutub', angle: 2.1 }, { kind: 'lotus', angle: 4.4 }], kites: true, boats: false },
  bengaluru: { low: 4, mid: 13, tall: 26, towers: 0.14, walls: COOL, lit: 0.46, shore: 'land', water: '#7c8fc6', ground: '#c9d9d6', far: [{ kind: 'twin', angle: 2.2 }, { kind: 'temple', angle: 4.5 }], kites: false, boats: false },
  hyderabad: { low: 4, mid: 12, tall: 24, towers: 0.12, walls: WARM, lit: 0.4, shore: 'land', water: '#7c8fc6', ground: '#e2c9e0', far: [{ kind: 'tomb', angle: 2.2 }, { kind: 'twin', angle: 4.5 }], kites: false, boats: false },
  chennai: { low: 3, mid: 10, tall: 20, towers: 0.08, walls: COOL, lit: 0.36, shore: 'sea', water: '#6a8fcf', ground: '#c6d6ee', far: [{ kind: 'lighthouse', angle: 2.0 }, { kind: 'clock', angle: 4.4, at: 82 }], kites: false, boats: true },
  kolkata: { low: 3, mid: 8, tall: 20, towers: 0.07, walls: WARM, lit: 0.38, shore: 'river', water: '#8a92b8', ground: '#e3d6c6', far: [{ kind: 'victoria', angle: 2.3 }, { kind: 'minar', angle: 5.1 }], kites: false, boats: true },
  pune: { low: 3, mid: 10, tall: 20, towers: 0.08, walls: WARM, lit: 0.36, shore: 'land', water: '#7c8fc6', ground: '#d7cbec', far: [{ kind: 'temple', angle: 2.1 }, { kind: 'fort', angle: 4.4 }], kites: false, boats: false },
  ahmedabad: { low: 3, mid: 10, tall: 18, towers: 0.07, walls: WARM, lit: 0.36, shore: 'land', water: '#7c8fc6', ground: '#ead3c6', far: [{ kind: 'minar', angle: 2.1 }, { kind: 'tomb', angle: 4.5 }], kites: true, boats: false },
  jaipur: { low: 2.5, mid: 7, tall: 12, towers: 0.04, walls: ['#e4a6a8', '#dc9aa3', '#eab4ae', '#d8a0b4', '#e9b3a0'], lit: 0.34, shore: 'land', water: '#7c8fc6', ground: '#efcfc8', far: [{ kind: 'fort', angle: 2.2 }, { kind: 'minar', angle: 4.4 }], kites: true, boats: false },
  kochi: { low: 3, mid: 8, tall: 16, towers: 0.06, walls: COOL, lit: 0.34, shore: 'sea', water: '#5f97b8', ground: '#c4e2da', far: [{ kind: 'lighthouse', angle: 2.2 }, { kind: 'temple', angle: 4.5, at: 82 }], kites: false, boats: true },
}
export const PLAIN_LOOK: Look = LOOKS.pune

/** Where the skyline stands: a ring this far out. */
export const RING: [number, number] = [84, 108]
/** How far out the far landmarks stand. */
export const FAR_AT = 68
/** Far landmarks are drawn this much smaller than they are built, so they stay low behind the heading. */
export const FAR_SCALE = 0.55
/** Water and land run out this far, just inside the sky. */
export const EDGE = 118

/** The river runs this way across the city (radians), this wide either side of its middle. */
export const RIVER = { angle: 0.65, half: 12 }
/** How far off the river's middle a point is: it bends gently as it goes. */
export function offRiver(x: number, z: number) {
  const c = Math.cos(RIVER.angle)
  const s = Math.sin(RIVER.angle)
  const along = x * c + z * s
  return { along, off: -x * s + z * c - Math.sin(along * 0.035) * 7 }
}
/** A point on the river's middle, `along` from the centre of the city. */
export function riverPoint(along: number, lane: number, out: THREE.Vector3) {
  const c = Math.cos(RIVER.angle)
  const s = Math.sin(RIVER.angle)
  const off = Math.sin(along * 0.035) * 7 + lane
  return out.set(along * c - off * s, 0, along * s + off * c)
}

export interface Building {
  matrix: THREE.Matrix4
  colour: THREE.Color
  height: number
  top: THREE.Vector3
}

/** The skyline: boxes round the horizon, the tall ones further back, gaps where the river runs out. */
export function skyline(city: string, look: Look, count: number): Building[] {
  const r = series(Array.from(city).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 2147483647, 7) + 1)
  const out: Building[] = []
  const [r0, r1] = RING
  let tries = 0
  while (out.length < count && tries++ < count * 4) {
    const a = r() * Math.PI * 2
    const depth = Math.pow(r(), 0.8)
    const d = r0 + depth * (r1 - r0)
    const x = Math.sin(a) * d
    const z = Math.cos(a) * d
    if (look.shore === 'river' && Math.abs(offRiver(x, z).off) < RIVER.half + 2) continue
    // Not in front of a far landmark.
    if (look.far.some((f) => Math.abs(Math.atan2(Math.sin(a - f.angle), Math.cos(a - f.angle))) < 0.05) && depth < 0.4) continue
    const tower = r() < look.towers
    let h = tower ? look.tall * (0.7 + r() * 0.35) : look.low + (look.mid - look.low) * Math.pow(r(), 1.6)
    // Kept low: the skyline is a band along the horizon, under the page's heading.
    h *= (0.85 + depth * 0.35) * 0.5
    const w = tower ? 3 + r() * 2.5 : 3 + r() * 5
    const deep = w * (0.7 + r() * 0.6)
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a + (r() - 0.5) * 0.3), new THREE.Vector3(w, h, deep))
    out.push({ matrix, colour: new THREE.Color(look.walls[Math.floor(r() * look.walls.length)]), height: h, top: new THREE.Vector3(x, h + 0.6, z) })
  }
  return out
}

const LAMP = '#ffe2a0'
type Build = (k: Kit) => void
const FARS: Record<Far, Build> = {
  // Victoria Memorial, Kolkata: a long white marble hall under its great dome, with domed corners.
  victoria: (k) => {
    const marble = '#f4f0e8'
    k.paint('#d9d2c4').block(34, 1.6, 14, 0, 0, 0)
    k.paint(marble).block(28, 6.5, 10, 0, 1.6, 0)
    k.paint(LAMP, 1.1).block(22, 0.6, 0.2, 0, 4, 5.05)
    for (const x of [-11.5, 11.5]) {
      k.paint(marble).block(5, 8.2, 11, x, 1.6, 0)
      k.cyl(1.7, 1.7, 1.6, x, 9.8, 0, 14).dome(1.9, x, 11.4, 0, 14, 1.15)
    }
    k.paint(marble).cyl(5, 5.4, 3.2, 0, 8.1, 0, 20)
    k.dome(5.2, 0, 11.3, 0, 24, 1.25)
    k.cyl(0.7, 0.9, 2.2, 0, 17.6, 0, 10)
    k.paint('#3c3448').cone(0.6, 2.4, 0, 19.8, 0, 8)
  },
  // Shaheed Minar, Kolkata, and towers like it: a slim column with two balconies and a small dome.
  minar: (k) => {
    const stone = '#efe2c8'
    k.paint('#d2c2a6').block(5, 3.2, 5, 0, 0, 0)
    k.paint(stone).cyl(0.95, 1.5, 24, 0, 3.2, 0, 14)
    for (const y of [18, 23.5]) k.paint('#cdb896').cyl(1.8, 1.4, 0.5, 0, y, 0, 14).paint(LAMP, 1).cyl(1.5, 1.5, 0.3, 0, y + 0.5, 0, 14)
    k.paint(stone).cyl(1.1, 1.1, 2, 0, 27.2, 0, 10).dome(1.3, 0, 29.2, 0, 12, 1.4)
    k.paint('#c9a447').cone(0.25, 1.4, 0, 31, 0, 6)
  },
  // Qutub Minar, Delhi: fluted red sandstone, narrowing storey by storey, ringed with balconies.
  qutub: (k) => {
    let y = 0
    let r = 2.8
    ;[7, 6, 5, 4, 3.4].forEach((h, i) => {
      k.paint(i < 3 ? '#b8664a' : '#e3cdb2').cyl(r * 0.82, r, h, 0, y, 0, 16)
      y += h
      r *= 0.8
      k.paint('#8f4c37').cyl(r * 1.35, r * 1.1, 0.5, 0, y, 0, 16)
      k.paint(LAMP, 0.9).cyl(r * 1.36, r * 1.36, 0.12, 0, y + 0.5, 0, 16)
      y += 0.6
    })
    k.paint('#e3cdb2').dome(r * 0.9, 0, y, 0, 12, 1.2)
  },
  // Bandra–Worli Sea Link, Mumbai: the deck on a tall pylon, with fans of cables.
  sealink: (k) => {
    k.paint('#e6e8f0').block(84, 0.9, 3, 0, 5, 0)
    k.paint(LAMP, 1.2)
    for (let x = -40; x <= 40; x += 5) k.block(0.3, 0.3, 0.3, x, 5.9, 1.4)
    k.paint('#c9ccd8')
    for (let x = -40; x <= 40; x += 10) if (Math.abs(x) > 4) k.block(1.4, 5, 1.4, x, 0, 0)
    k.paint('#eef0f6')
    k.beam([-2.2, 0, 0], [0, 26, 0], 1.2)
    k.beam([2.2, 0, 0], [0, 26, 0], 1.2)
    k.paint('#ffffff')
    for (let i = 1; i <= 8; i++) for (const s of [-1, 1]) k.beam([0, 25 - i * 0.9, 0], [s * (4 + i * 4.2), 5.9, 0], 0.12)
    k.paint('#ff5a5a', 1.6).block(0.5, 0.5, 0.5, 0, 26, 0)
  },
  // A Gothic clock tower, like Mumbai's Rajabai Tower or Chennai Central.
  clock: (k) => {
    const stone = '#d9c6a6'
    k.paint('#c7b08c').block(12, 6, 7, 0, 0, 0)
    k.paint(stone).block(5.5, 16, 5.5, 0, 0, 0)
    k.block(4.6, 5, 4.6, 0, 16, 0)
    k.paint('#fff3cc', 1.3)
    for (const [x, z, t] of [[0, 2.32, 0], [0, -2.32, 0], [2.32, 0, Math.PI / 2], [-2.32, 0, Math.PI / 2]] as const) k.block(2.4, 2.4, 0.1, x, 17.2, z, t)
    k.paint('#b9a17c')
    for (const x of [-2.1, 2.1]) for (const z of [-2.1, 2.1]) k.cone(0.4, 3, x, 21, z, 6)
    k.paint(stone).cone(2.6, 9, 0, 21, 0, 4)
  },
  // The Lotus Temple, Delhi: white petals opening round a pool.
  lotus: (k) => {
    k.paint('#c4d8ee').cyl(15, 15.5, 0.6, 0, 0, 0, 28)
    k.paint('#e4e8ef').cyl(10, 10.5, 1.6, 0, 0.6, 0, 24)
    for (const [ring, n, tilt, h] of [[5.2, 9, 0.6, 9], [2.6, 9, 0.28, 11]] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring
        k.paint('#f7f5f0').put(new THREE.ConeGeometry(2.6, h, 6).translate(0, h / 2, 0), [Math.sin(a) * ring, 2.2, Math.cos(a) * ring], [Math.cos(a) * tilt, 0, -Math.sin(a) * tilt], [1, 1, 0.45])
      }
    k.paint(LAMP, 0.8).cyl(9.8, 9.8, 0.2, 0, 2.2, 0, 24)
  },
  // Glass towers with lit crowns, as in the newer business districts.
  twin: (k) => {
    for (const [x, h] of [[-4.5, 30], [4.5, 26]] as const) {
      k.paint('#8fa3dc').block(6, h, 6, x, 0, 0)
      k.paint('#bfe0ff', 1.1).block(6.2, 0.7, 6.2, x, h - 2, 0)
      k.paint('#a6b8e8').block(3, 3, 3, x, h, 0)
      k.paint('#ff5a5a', 1.6).block(0.4, 0.4, 0.4, x, h + 3, 0)
    }
  },
  // A tomb or mosque: a great onion dome on a square hall, with four minarets.
  tomb: (k) => {
    const stone = '#ddc7a3'
    k.paint('#c9b08a').block(16, 1.4, 16, 0, 0, 0)
    k.paint(stone).block(12, 9, 12, 0, 1.4, 0)
    k.paint(LAMP, 0.9).block(8, 3.5, 0.2, 0, 3, 6.05)
    k.paint(stone).cyl(4.6, 4.6, 2.4, 0, 10.4, 0, 18)
    k.onion(5.2, 9, 0, 12.8, 0, 18)
    for (const x of [-6.8, 6.8]) for (const z of [-6.8, 6.8]) k.cyl(0.6, 0.75, 15, x, 1.4, z, 10).onion(0.9, 1.8, x, 16.4, z, 10)
  },
  // A lighthouse: red and white bands up to its lamp.
  lighthouse: (k) => {
    k.paint('#d6d0c4').block(6, 1.5, 6, 0, 0, 0)
    for (let i = 0; i < 8; i++) {
      const r0 = 2.2 - i * 0.12
      k.paint(i % 2 ? '#f6f2ea' : '#d84b4b').cyl(r0 - 0.12, r0, 2.5, 0, 1.5 + i * 2.5, 0, 16)
    }
    k.paint('#3b3547').cyl(1.6, 1.6, 0.4, 0, 21.5, 0, 16)
    k.paint('#fff2b8', 2.2).cyl(1.05, 1.05, 1.8, 0, 21.9, 0, 12)
    k.paint('#3b3547').cone(1.4, 1.6, 0, 23.7, 0, 12)
  },
  // A temple tower: storeys stepping in to a crown and its golden finial.
  temple: (k) => {
    const colours = ['#e6b47a', '#ecc08a', '#e0a870']
    let w = 13
    for (let i = 0; i < 8; i++) {
      k.paint(colours[i % 3]).block(w, 2.3, w * 0.62, 0, i * 2.3, 0)
      if (i % 2) k.paint(LAMP, 0.8).block(w * 0.7, 0.25, 0.15, 0, i * 2.3 + 1, w * 0.31 + 0.05)
      w *= 0.86
    }
    k.paint('#d79a5e').put(new THREE.CylinderGeometry(1.8, 1.8, w * 1.2, 12, 1, false, 0, Math.PI), [0, 18.4, 0], [0, 0, Math.PI / 2])
    k.paint('#f2c14e', 0.6).cone(0.5, 2.4, 0, 20, 0, 8)
  },
  // A hill fort: walls and turrets along a ridge.
  fort: (k) => {
    k.paint('#b99a8c').put(new THREE.SphereGeometry(22, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), [0, 0, 0], [0, 0, 0], [1.3, 0.42, 0.6])
    k.paint('#e0b08e').block(34, 3.2, 1.2, 0, 8.4, 0)
    for (const x of [-16, -8, 0, 8, 16]) {
      const y = 9.2 - Math.abs(x) * 0.12
      k.paint('#e6ba98').cyl(1.6, 1.8, 4.6, x, y - 1, 0, 10)
      k.cyl(1.9, 1.9, 0.3, x, y + 3.6, 0, 10).dome(1.4, x, y + 3.9, 0, 10, 1.1)
    }
    k.paint(LAMP, 1)
    for (let x = -15; x <= 15; x += 3) k.block(0.35, 0.35, 0.2, x, 10, 0.65)
  },
}

const fars = new Map<Far, THREE.BufferGeometry>()
/** A far landmark, built once. It stands on y = 0 and faces +z. */
export function farLandmark(kind: Far) {
  let g = fars.get(kind)
  if (!g) {
    const k = new Kit().at(1)
    FARS[kind](k)
    g = k.done()
    fars.set(kind, g)
  }
  return g
}

/** A long flat strip that follows a curve, `width` across, for the film strips; uv.x counts its frames. */
export function ribbon(curve: THREE.Curve<THREE.Vector3>, width: number, segments: number) {
  const pos: number[] = []
  const uv: number[] = []
  const along = new THREE.Vector3()
  const side = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const p = new THREE.Vector3()
  const long = curve.getLength()
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    curve.getPointAt(t, p)
    curve.getTangentAt(t, along)
    // A slow twist along its length, so it catches the light differently as it goes.
    side.crossVectors(along, up).normalize().applyAxisAngle(along, Math.sin(t * Math.PI * 2) * 0.5)
    const lift = side.clone().cross(along).normalize()
    pos.push(...p.clone().addScaledVector(lift, width / 2).toArray(), ...p.clone().addScaledVector(lift, -width / 2).toArray())
    uv.push((t * long) / (width * 1.25), 1, (t * long) / (width * 1.25), 0)
  }
  const index: number[] = []
  for (let i = 0; i < segments; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  // How far along, 0 to 1, so its ends can fade.
  g.setAttribute('aT', new THREE.Float32BufferAttribute(Array.from({ length: (segments + 1) * 2 }, (_, i) => Math.floor(i / 2) / segments), 1))
  g.setIndex(index)
  return g
}
