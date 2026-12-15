import * as THREE from 'three'
import type { Landmark } from '../../../data/cinema/types'
import { Kit, series } from './kit'

// The cities' monuments, each modelled on the real building, in its own stone and colour. They
// stand on y = 0 and face +z, towards the visitor; their size is evened out where they are shown.
// The build order (`at`) runs from the ground up, so each one assembles itself course by course.

const LAMP = '#fff1c9'

/** India Gate, New Delhi: the great arch of Bharatpur sandstone on its red granite base. */
function indiaGate(k: Kit) {
  const sand = '#dcb88e'
  const trim = '#c39a6c'
  k.at(0).paint('#b49a86').block(3.2, 0.12, 1.7, 0, 0, 0)
  k.paint('#c7ad94').block(2.8, 0.1, 1.4, 0, 0.12, 0)
  k.at(0.12).paint(sand).arches(2.3, 2.2, 0.95, [{ x: 0, w: 0.95, h: 1.78 }], 0, 0.22, 0)
  // The shadow of the smaller arches through the piers, on the short sides.
  k.paint('#5d4a39')
  for (const s of [-1, 1]) k.block(0.02, 0.95, 0.42, s * 1.16, 0.32, 0)
  // Pilasters and the arch's keystone.
  k.at(0.3).paint(trim)
  for (const x of [-1.08, -0.62, 0.62, 1.08]) k.block(0.09, 1.95, 0.05, x, 0.22, 0.48)
  k.block(0.16, 0.22, 0.06, 0, 1.78, 0.48)
  k.paint('#8a6d50').block(1.0, 0.04, 0.9, 0, 1.94, 0)
  // Cornice, the attic with its inscription, and the stepped crown with its shallow bowl.
  k.at(0.5).paint(trim).block(2.55, 0.1, 1.1, 0, 2.42, 0)
  k.at(0.58).paint(sand).block(2.2, 0.56, 0.92, 0, 2.52, 0)
  k.paint('#ecd3ad').block(1.35, 0.3, 0.02, 0, 2.64, 0.47)
  k.paint('#6f5338')
  for (let i = 0; i < 5; i++) k.block(0.1, 0.12, 0.02, -0.3 + i * 0.15, 2.73, 0.48)
  k.at(0.72).paint(trim).block(2.32, 0.09, 1.02, 0, 3.08, 0)
  k.at(0.8).paint(sand).block(1.6, 0.14, 0.76, 0, 3.17, 0)
  k.block(1.12, 0.12, 0.6, 0, 3.31, 0)
  k.at(0.92).paint(trim).cyl(0.34, 0.26, 0.12, 0, 3.43, 0, 20)
  k.paint(sand).dome(0.32, 0, 3.55, 0, 20, 0.42)
  // Lamp posts along the lawns in front.
  for (const x of [-1.35, -0.75, 0.75, 1.35]) {
    k.at(0.4).paint('#3b3547').cyl(0.018, 0.024, 0.5, x, 0.22, 0.95, 6)
    k.at(0.45).paint(LAMP, 2.4).dome(0.05, x, 0.72, 0.95, 8, 1.4)
  }
  // Floodlights at the foot of the arch.
  k.at(0.2).paint('#ffe7b0', 1.6)
  for (const x of [-0.9, 0.9]) k.block(0.14, 0.05, 0.06, x, 0.22, 0.6)
}

/** Gateway of India, Mumbai: yellow basalt arch with four turrets, on the quay over the harbour. */
function gateway(k: Kit) {
  const stone = '#dcc59b'
  const trim = '#c4aa7c'
  const light = '#efdfbd'
  k.at(0).paint('#a2968a').block(3.9, 0.18, 1.9, 0, 0, -0.1)
  k.paint('#8d8376').block(1.6, 0.08, 0.35, 0, 0, 0.95)
  k.at(0.1).paint(stone).arches(1.5, 2.0, 1.0, [{ x: 0, w: 0.82, h: 1.55, point: 1 }], 0, 0.18, 0)
  k.paint('#6b5a45').block(0.8, 0.04, 0.96, 0, 1.6, 0)
  for (const s of [-1, 1]) {
    k.at(0.2).paint(stone).arches(0.95, 1.3, 0.9, [{ x: 0, w: 0.42, h: 0.85, point: 1 }], s * 1.22, 0.18, -0.05)
    // Stone lattice over the side arches, lit from inside.
    k.at(0.35).paint('#e3cc9c', 0.2).block(0.46, 0.2, 0.02, s * 1.22, 1.1, 0.41)
    k.paint(trim).block(1.0, 0.07, 0.95, s * 1.22, 1.48, -0.05)
    // Parapet of small battlements.
    k.at(0.45).paint(stone)
    for (let i = 0; i < 5; i++) k.block(0.08, 0.09, 0.9, s * (0.83 + i * 0.19), 1.55, -0.05)
    // Turrets at the outer ends.
    k.at(0.3).paint(stone).cyl(0.11, 0.13, 1.62, s * 1.74, 0.18, 0.32, 8)
    k.at(0.55).paint(trim).cyl(0.15, 0.12, 0.06, s * 1.74, 1.8, 0.32, 8)
    k.paint(light).onion(0.12, 0.26, s * 1.74, 1.86, 0.32, 10)
  }
  // The four turrets at the corners of the central arch, each with its balconies and dome.
  for (const x of [-0.7, 0.7])
    for (const z of [-0.45, 0.45]) {
      k.at(0.3).paint(stone).cyl(0.15, 0.18, 2.4, x, 0.18, z, 8)
      k.at(0.55).paint(trim).cyl(0.21, 0.17, 0.07, x, 1.62, z, 8)
      k.at(0.7).paint(trim).cyl(0.21, 0.17, 0.07, x, 2.3, z, 8)
      k.at(0.78).paint(stone).cyl(0.12, 0.13, 0.32, x, 2.37, z, 8)
      k.at(0.88).paint(light).onion(0.17, 0.4, x, 2.69, z, 12)
      k.paint('#c9a24a').cone(0.025, 0.14, x, 3.08, z, 6)
    }
  // The central attic with its lattice, and the low dome behind.
  k.at(0.6).paint(stone).block(1.42, 0.36, 1.0, 0, 2.18, 0)
  k.paint('#e3cc9c', 0.15).block(0.9, 0.18, 0.02, 0, 2.26, 0.51)
  k.at(0.72).paint(trim).block(1.48, 0.06, 1.06, 0, 2.54, 0)
  k.paint(stone)
  for (let i = 0; i < 7; i++) k.block(0.08, 0.1, 1.0, -0.54 + i * 0.18, 2.6, 0)
  k.at(0.82).paint(light).dome(0.42, 0, 2.6, -0.1, 18, 0.55)
  // Lamps along the quay.
  for (const x of [-1.6, -0.95, 0.95, 1.6]) {
    k.at(0.15).paint('#2f2b3d').cyl(0.016, 0.02, 0.42, x, 0.18, 0.72, 6)
    k.paint(LAMP, 2.4).dome(0.045, x, 0.6, 0.72, 8, 1.4)
  }
}

/** Charminar, Hyderabad: four grand arches under an arcaded gallery, with a minaret at each corner. */
function charminar(k: Kit) {
  const lime = '#e8dcc4'
  const trim = '#cdbb9b'
  const shade = '#5e5244'
  k.at(0).paint('#b9ab95').block(2.1, 0.12, 2.1, 0, 0, 0)
  k.at(0.05).paint(shade).block(1.1, 1.45, 1.1, 0, 0.12, 0)
  k.at(0.12).paint(lime)
  for (const s of [-1, 1]) {
    k.arches(1.52, 1.56, 0.22, [{ x: 0, w: 0.86, h: 1.26, point: 0.9 }], 0, 0.12, s * 0.64)
    k.arches(1.52, 1.56, 0.22, [{ x: 0, w: 0.86, h: 1.26, point: 0.9 }], s * 0.64, 0.12, 0, Math.PI / 2)
  }
  // The first floor: a cornice, then a gallery of small arches all round.
  k.at(0.35).paint(trim).block(1.62, 0.1, 1.62, 0, 1.68, 0)
  k.at(0.42).paint(shade).block(1.18, 0.46, 1.18, 0, 1.78, 0)
  const small = [-0.5, -0.25, 0, 0.25, 0.5].map((x) => ({ x, w: 0.15, h: 0.32, y: 0.06, point: 0.8 }))
  k.paint(lime)
  for (const s of [-1, 1]) {
    k.arches(1.4, 0.46, 0.14, small, 0, 1.78, s * 0.62)
    k.arches(1.4, 0.46, 0.14, small, s * 0.62, 1.78, 0, Math.PI / 2)
  }
  k.at(0.55).paint(trim).block(1.5, 0.08, 1.5, 0, 2.24, 0)
  // Lights along the cornices.
  k.paint('#ffe2a0', 1.8)
  for (let i = 0; i < 9; i++) {
    const x = -0.68 + i * 0.17
    k.block(0.035, 0.035, 0.035, x, 1.79, 0.82)
    k.block(0.035, 0.035, 0.035, x, 2.33, 0.76)
  }
  // The four minarets, each with two balconies and a small dome.
  for (const x of [-0.74, 0.74])
    for (const z of [-0.74, 0.74]) {
      k.at(0.2).paint(lime).cyl(0.15, 0.18, 2.3, x, 0.12, z, 12)
      k.at(0.5).paint(trim).cyl(0.25, 0.19, 0.08, x, 1.72, z, 12)
      k.at(0.62).paint(lime).cyl(0.13, 0.14, 0.92, x, 2.42, z, 12)
      k.at(0.72).paint(trim).cyl(0.23, 0.17, 0.08, x, 2.46, z, 12)
      k.paint(trim).cyl(0.2, 0.15, 0.07, x, 3.0, z, 12)
      k.at(0.85).paint(lime).onion(0.15, 0.32, x, 3.34, z, 12)
      k.paint('#c9a24a').cone(0.02, 0.14, x, 3.64, z, 6)
      k.at(0.75).paint('#ffe2a0', 1.6).block(0.04, 0.04, 0.04, x + Math.sign(x) * 0.18, 1.8, z + Math.sign(z) * 0.18)
    }
}

/** Hawa Mahal, Jaipur: five storeys of pink sandstone honeycomb, a little window in every cell. */
function hawaMahal(k: Kit) {
  const pink = '#e3876b'
  const light = '#f4c8a8'
  const dome = '#ec9d7e'
  const rand = series(7)
  const storeys = [
    { w: 3.6, h: 0.62 },
    { w: 3.6, h: 0.52 },
    { w: 3.0, h: 0.5 },
    { w: 2.2, h: 0.5 },
    { w: 1.25, h: 0.5 },
  ]
  let y = 0
  k.at(0).paint('#c9765c').block(3.8, 0.1, 0.9, 0, 0, 0)
  y = 0.1
  storeys.forEach((s, i) => {
    const t = i / storeys.length
    k.at(t).paint(pink).block(s.w, s.h, 0.6, 0, y, -0.05)
    k.paint(light).block(s.w + 0.05, 0.035, 0.66, 0, y + s.h - 0.035, -0.05)
    // A bay window in every cell: a little six-sided balcony with its own cupola.
    const n = Math.max(3, Math.floor(s.w / 0.29))
    const step = s.w / n
    for (let j = 0; j < n; j++) {
      const x = -s.w / 2 + step * (j + 0.5)
      const tall = s.h * 0.62
      k.at(t + 0.05).paint(dome).cyl(0.11, 0.1, tall, x, y + 0.07, 0.26, 6)
      k.paint(light).block(0.2, 0.025, 0.04, x, y + 0.07 + tall * 0.35, 0.37)
      if (rand() < 0.42) k.paint('#ffc76b', 1.3)
      else k.paint('#6d3427')
      k.block(0.07, tall * 0.42, 0.01, x, y + 0.07 + tall * 0.4, 0.365)
      k.at(t + 0.1).paint(dome).dome(0.11, x, y + 0.07 + tall, 0.26, 6, 0.75)
      k.paint(light).cone(0.015, 0.06, x, y + 0.07 + tall + 0.08, 0.26, 5)
    }
    y += s.h
  })
  // The crowning pavilions.
  for (const x of [-0.42, 0, 0.42]) {
    k.at(0.92).paint(dome).cyl(0.13, 0.13, 0.22, x, y, -0.05, 8)
    k.paint(light).dome(0.15, x, y + 0.22, -0.05, 10, 0.9)
    k.paint('#c9a24a').cone(0.02, 0.1, x, y + 0.35, -0.05, 6)
  }
}

/** Howrah Bridge, Kolkata: the steel cantilever truss over the Hooghly, its top chord dipping between the towers. */
function howrah(k: Kit) {
  const steel = '#8d99ad'
  const dark = '#5c6474'
  const deck = 0.36
  const top = (x: number) => {
    const pts: [number, number][] = [
      [-2.25, 0.85],
      [-0.95, 2.05],
      [0, 1.35],
      [0.95, 2.05],
      [2.25, 0.85],
    ]
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i]
      const [x1, y1] = pts[i + 1]
      if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
    }
    return pts[pts.length - 1][1]
  }
  // Banks and piers.
  k.at(0).paint('#9a8e7e')
  for (const s of [-1, 1]) k.block(0.7, deck, 1.2, s * 2.2, 0, 0)
  k.paint('#8a7f71')
  for (const s of [-1, 1]) k.block(0.36, deck, 0.95, s * 0.95, 0, 0)
  k.at(0.1).paint(dark).block(4.6, 0.05, 0.66, 0, deck - 0.05, 0)
  const xs: number[] = []
  for (let i = 0; i <= 15; i++) xs.push(Math.round((-2.25 + i * 0.3) * 100) / 100)
  for (const z of [-0.34, 0.34]) {
    k.at(0.2).paint(steel)
    for (let i = 0; i < xs.length - 1; i++) {
      const [a, b] = [xs[i], xs[i + 1]]
      k.beam([a, top(a), z], [b, top(b), z], 0.05)
      k.beam([a, deck, z], [b, deck, z], 0.045)
    }
    k.at(0.45).paint(steel)
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i]
      k.beam([x, deck, z], [x, top(x), z], 0.03)
      if (i < xs.length - 1) {
        const n = xs[i + 1]
        if (i % 2) k.beam([x, deck, z], [n, top(n), z], 0.02)
        else k.beam([x, top(x), z], [n, deck, z], 0.02)
      }
    }
    // The towers run down to the piers.
    k.at(0.15).paint(dark)
    for (const x of [-0.95, 0.95]) k.beam([x, 0, z], [x, top(x), z], 0.1)
  }
  // Cross bracing over the roadway.
  k.at(0.7).paint(dark)
  for (const x of xs) if (top(x) > 1.0) k.beam([x, top(x), -0.34], [x, top(x), 0.34], 0.03)
  // Lamps along both railings.
  k.at(0.8).paint('#ffd27a', 2.2)
  for (let x = -2.1; x <= 2.1; x += 0.35)
    for (const z of [-0.36, 0.36]) k.block(0.04, 0.04, 0.04, x, deck + 0.12, z)
}

/** A temple gopuram, Chennai: a tower of painted tiers crowded with figures, crowned with gold kalasams. */
function gopuram(k: Kit) {
  const granite = '#b9a68e'
  const paints = ['#e94f64', '#f7b733', '#3fb4a6', '#7b6cf6', '#f08a4b', '#4fa0e8']
  const rand = series(11)
  k.at(0).paint('#a9957c').block(2.4, 0.1, 1.45, 0, 0, 0)
  k.at(0.05).paint('#3f342b').block(0.42, 0.55, 1.3, 0, 0.1, 0)
  k.paint(granite).arches(2.2, 0.72, 1.3, [{ x: 0, w: 0.46, h: 0.56 }], 0, 0.1, 0)
  k.paint('#8f7a62')
  for (const x of [-0.9, -0.55, 0.55, 0.9]) k.block(0.07, 0.72, 0.04, x, 0.1, 0.66)
  let y = 0.82
  const tiers = 7
  for (let i = 0; i < tiers; i++) {
    const w = 2.05 - i * 0.24
    const d = 1.18 - i * 0.1
    const t = 0.15 + (i / tiers) * 0.7
    const colour = paints[i % paints.length]
    k.at(t).paint(colour).block(w, 0.24, d, 0, y, 0)
    k.paint(paints[(i + 2) % paints.length]).block(w + 0.08, 0.08, d + 0.08, 0, y + 0.24, 0)
    // Rows of painted figures along each tier.
    const n = Math.floor(w / 0.13)
    for (let j = 0; j < n; j++) {
      const x = -w / 2 + (j + 0.5) * (w / n)
      k.paint(paints[Math.floor(rand() * paints.length)]).block(0.06, 0.15 + rand() * 0.05, 0.05, x, y + 0.04, d / 2 + 0.02)
    }
    // A small niche, lit, in the middle of each tier.
    k.paint('#ffd88a', 1.2).block(0.08, 0.12, 0.01, 0, y + 0.06, d / 2 + 0.05)
    y += 0.32
  }
  // The barrel-vaulted crown, its horned ends and its row of gold kalasams.
  k.at(0.88).paint(paints[0]).put(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 14, 1, false, 0, Math.PI), [0, y, 0], [0, 0, Math.PI / 2])
  k.paint(paints[1])
  for (const s of [-1, 1]) k.cone(0.07, 0.26, s * 0.48, y, 0, 8)
  k.at(0.96).paint('#f2c14e', 0.35)
  for (let j = 0; j < 5; j++) {
    const x = -0.32 + j * 0.16
    k.dome(0.045, x, y + 0.2, 0, 8, 1.2)
    k.cone(0.02, 0.12, x, y + 0.25, 0, 6)
  }
}

/** Vidhana Soudha, Bengaluru: the granite seat of government, its colonnade and great dome. */
function vidhana(k: Kit) {
  const granite = '#ddd5c5'
  const trim = '#c8bda9'
  const dome = '#e8e0d0'
  k.at(0).paint('#b8ad9b').block(4.1, 0.2, 1.5, 0, 0, 0)
  k.at(0.1).paint(granite).block(3.9, 0.9, 1.1, 0, 0.2, -0.1)
  // Rows of windows, some lit.
  const rand = series(3)
  for (const y of [0.34, 0.66])
    for (let x = -1.8; x <= 1.81; x += 0.2) {
      if (Math.abs(x) < 0.85) continue
      const lit = rand() < 0.5
      k.paint(lit ? '#ffd98a' : '#4a4a5a', lit ? 1.1 : 0).block(0.09, 0.15, 0.01, x, y, 0.455)
    }
  k.at(0.3).paint(trim).block(3.96, 0.08, 1.16, 0, 1.1, -0.1)
  // The portico: steps and twelve columns.
  k.at(0.2).paint(trim).block(1.8, 0.1, 0.5, 0, 0.2, 0.68)
  k.paint(granite)
  for (let i = 0; i < 12; i++) k.cyl(0.04, 0.045, 0.8, -0.72 + i * 0.13, 0.3, 0.7, 10)
  k.at(0.4).paint(trim).block(1.72, 0.14, 0.42, 0, 1.1, 0.62)
  k.paint(granite).block(1.4, 0.12, 0.3, 0, 1.24, 0.58)
  // The central storey, drum, dome and the Ashoka lions on top.
  k.at(0.5).paint(granite).block(1.5, 0.48, 0.85, 0, 1.18, -0.1)
  k.at(0.62).paint(trim).cyl(0.44, 0.47, 0.42, 0, 1.66, -0.1, 24)
  k.paint(granite)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    k.cyl(0.02, 0.02, 0.36, Math.cos(a) * 0.48, 1.68, -0.1 + Math.sin(a) * 0.48, 6)
  }
  k.at(0.78).paint(dome).dome(0.46, 0, 2.08, -0.1, 24, 1.05)
  k.at(0.9).paint(trim).cyl(0.05, 0.07, 0.2, 0, 2.55, -0.1, 8)
  k.paint('#e3b64a', 0.5).cyl(0.06, 0.05, 0.12, 0, 2.75, -0.1, 8)
  k.dome(0.06, 0, 2.87, -0.1, 8, 1.2)
  // The wings' smaller domes.
  for (const x of [-1.5, 1.5, -1.85, 1.85]) {
    const r = Math.abs(x) > 1.6 ? 0.14 : 0.2
    k.at(0.7).paint(trim).cyl(r * 0.95, r, 0.16, x, 1.18, -0.1, 14)
    k.paint(dome).dome(r, x, 1.34, -0.1, 14, 1)
  }
  k.at(0.3).paint(LAMP, 2)
  for (const x of [-1.2, 1.2]) k.dome(0.05, x, 0.24, 0.6, 8, 1.4)
}

/** Shaniwar Wada, Pune: the fort's Delhi Darwaza, its spiked doors between two great bastions. */
function shaniwar(k: Kit) {
  const stone = '#9d7c5e'
  const dark = '#705743'
  const wood = '#5a3a23'
  k.at(0).paint('#86705c').block(4.0, 0.1, 1.2, 0, 0, -0.1)
  k.at(0.1).paint(stone).block(3.9, 1.0, 0.5, 0, 0.1, -0.25)
  k.at(0.35).paint(stone)
  for (let x = -1.85; x <= 1.86; x += 0.22) k.block(0.12, 0.13, 0.5, x, 1.1, -0.25)
  // The gate, its pointed arch and the iron-spiked doors.
  k.at(0.15).paint('#2c211a').block(0.5, 1.0, 0.6, 0, 0.1, 0.02)
  k.paint(stone).arches(1.0, 1.55, 0.74, [{ x: 0, w: 0.52, h: 1.02, point: 1 }], 0, 0.1, 0.05)
  k.at(0.3).paint(wood).block(0.5, 0.92, 0.04, 0, 0.1, 0.28)
  k.paint('#cfc8bb')
  for (let i = 0; i < 4; i++)
    for (const x of [-0.15, 0, 0.15]) k.put(new THREE.ConeGeometry(0.018, 0.08, 5), [x, 0.3 + i * 0.18, 0.33], [Math.PI / 2, 0, 0])
  // Two bastions on either side of the gate.
  for (const s of [-1, 1]) {
    k.at(0.2).paint(stone).cyl(0.4, 0.47, 1.45, s * 0.78, 0.1, 0.12, 8)
    k.at(0.45).paint(dark).cyl(0.44, 0.42, 0.08, s * 0.78, 1.5, 0.12, 8)
    k.paint(stone)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      k.block(0.11, 0.13, 0.11, s * 0.78 + Math.cos(a) * 0.36, 1.58, 0.12 + Math.sin(a) * 0.36)
    }
    // Torches on the walls.
    k.at(0.5).paint('#ffb85a', 2.6).block(0.04, 0.06, 0.04, s * 1.35, 0.85, 0.02)
    // Corner towers at the ends of the wall.
    k.at(0.25).paint(stone).cyl(0.28, 0.33, 1.25, s * 1.9, 0.1, -0.25, 8)
  }
  // The timber pavilion over the gate.
  k.at(0.6).paint(dark).block(1.05, 0.08, 0.66, 0, 1.65, 0.05)
  k.at(0.7).paint('#7a4f30').block(0.95, 0.36, 0.56, 0, 1.73, 0.05)
  k.paint('#ffcf7a', 1.2)
  for (const x of [-0.3, -0.1, 0.1, 0.3]) k.block(0.08, 0.16, 0.01, x, 1.82, 0.34)
  k.at(0.85).paint('#4e3322').put(new THREE.ConeGeometry(0.8, 0.36, 4).translate(0, 0.18, 0), [0, 2.09, 0.05], [0, Math.PI / 4, 0], [0.95, 1, 0.62])
}

/** Jhulta Minar, Ahmedabad: the two shaking minarets, banded with carved balconies, over their arched gate. */
function minarets(k: Kit) {
  const sand = '#d1b088'
  const trim = '#b99670'
  k.at(0).paint('#a78f74').block(2.6, 0.12, 1.1, 0, 0, 0)
  k.at(0.08).paint('#4a3a2c').block(0.6, 0.95, 0.5, 0, 0.12, 0)
  k.paint(sand).arches(1.8, 1.25, 0.7, [{ x: 0, w: 0.62, h: 0.98, point: 1 }], 0, 0.12, 0)
  // The tree-of-life lattice the city is known for, glowing above the arch.
  k.at(0.3).paint('#ffd88a', 0.9).block(0.6, 0.16, 0.02, 0, 1.13, 0.36)
  k.paint(trim).block(1.9, 0.08, 0.78, 0, 1.37, 0)
  k.paint(sand)
  for (let x = -0.8; x <= 0.81; x += 0.2) k.block(0.09, 0.1, 0.7, x, 1.45, 0)
  for (const s of [-1, 1]) {
    const x = s * 0.92
    k.at(0.15).paint(sand).cyl(0.17, 0.21, 2.95, x, 0.12, 0, 12)
    for (let i = 0; i < 5; i++) k.at(0.25 + i * 0.1).paint(trim).cyl(0.22, 0.2, 0.05, x, 0.55 + i * 0.45, 0, 12)
    for (const y of [1.6, 2.5]) k.at(0.4 + y * 0.12).paint(trim).cyl(0.29, 0.21, 0.09, x, y, 0, 12)
    k.at(0.85).paint(sand).cyl(0.11, 0.11, 0.26, x, 3.07, 0, 8)
    k.paint(trim).dome(0.14, x, 3.33, 0, 10, 0.9)
    k.paint('#ffd88a', 1.6).block(0.05, 0.1, 0.01, x, 3.12, 0.11)
  }
}

/** Fort Kochi's shore: palms and the stone landing the Chinese fishing nets work from (the nets themselves move, see Life). */
function kochi(k: Kit) {
  k.at(0).paint('#8f7c62').block(3.6, 0.16, 0.9, 0, 0, -0.75)
  k.paint('#7a6853')
  for (const x of [-1.1, 0, 1.1]) k.block(0.5, 0.2, 0.5, x, 0, -0.35)
  const rand = series(5)
  for (const [x, z, lean] of [
    [-1.6, -0.95, -0.25],
    [-0.5, -1.05, 0.15],
    [0.6, -1.0, -0.12],
    [1.65, -0.9, 0.22],
  ] as [number, number, number][]) {
    const h = 1.5 + rand() * 0.5
    const tip: [number, number, number] = [x + lean * h * 0.4, 0.16 + h, z]
    k.at(0.2).paint('#8a6a48')
    let a: [number, number, number] = [x, 0.16, z]
    for (let i = 1; i <= 4; i++) {
      const t = i / 4
      const b: [number, number, number] = [x + lean * h * 0.4 * t * t, 0.16 + h * t, z]
      k.beam(a, b, 0.07 - t * 0.02)
      a = b
    }
    k.at(0.6).paint('#3f9a5a')
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2
      const end: [number, number, number] = [tip[0] + Math.cos(ang) * 0.55, tip[1] - 0.22, tip[2] + Math.sin(ang) * 0.55]
      k.beam(tip, end, 0.05)
    }
    k.paint('#7a5a2c').dome(0.07, tip[0], tip[1] - 0.06, tip[2], 8, 1)
  }
  k.at(0.4).paint(LAMP, 2.2)
  for (const x of [-1.6, 1.6]) {
    k.paint('#2f2b3d').cyl(0.016, 0.02, 0.5, x, 0.16, -0.45, 6)
    k.paint(LAMP, 2.2).dome(0.045, x, 0.66, -0.45, 8, 1.4)
  }
}

/** Any other city: a cluster of towers with lit windows. */
function skyline(k: Kit) {
  const rand = series(9)
  for (let i = 0; i < 9; i++) {
    const x = -1.5 + i * 0.37
    const h = 0.8 + rand() * 1.8
    const z = (rand() - 0.5) * 0.5
    k.at(h / 3).paint(i % 2 ? '#b9a9f5' : '#d7cdfb').block(0.3, h, 0.4, x, 0, z)
    for (let y = 0.2; y < h - 0.1; y += 0.22) {
      const lit = rand() < 0.5
      k.paint(lit ? '#ffd98a' : '#8f82c4', lit ? 1.2 : 0).block(0.2, 0.06, 0.41, x, y, z)
    }
  }
}

const BUILD: Record<Landmark, (k: Kit) => void> = {
  indiagate: indiaGate,
  gateway,
  charminar,
  hawamahal: hawaMahal,
  bridge: howrah,
  gopuram,
  vidhana,
  wada: shaniwar,
  minarets,
  nets: kochi,
  skyline,
}

/** Monuments by kind, built once each. */
const made = new Map<Landmark, THREE.BufferGeometry>()
export function monument(kind: Landmark) {
  let g = made.get(kind)
  if (!g) {
    const k = new Kit()
    BUILD[kind](k)
    g = k.done()
    made.set(kind, g)
  }
  return g
}

/** Monuments by the water stand on a harbour, a river or a backwater. */
export const BY_WATER: Partial<Record<Landmark, string>> = { gateway: '#2f7fa8', bridge: '#4f7f8c', nets: '#2c8a86' }
