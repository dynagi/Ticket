import { useMemo } from 'react'
import * as THREE from 'three'
import { BUILDINGS, ICONS } from '../../city/buildings'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { FACADES, HERITAGE_CELLS, TOWER_CELLS } from '../cityTextures'
import { block, join, painted } from '../paint'
import { mat4, seededRandom, useDisposeOnUnmount } from '../utils'
import { NearInstances } from './NearInstances'

type V3 = [number, number, number]
class Bag {
  m: THREE.Matrix4[] = []
  c: string[] = []
}

const cyl = (r: number, h: number, at: V3, color: string, sides = 10) => painted(new THREE.CylinderGeometry(r, r, h, sides).translate(...at), color)

/** Everything that stands proud of a wall or sits on a roof, each kind one small shape drawn many times. */
function makeShapes() {
  return {
    box: painted(new THREE.BoxGeometry(1, 1, 1), '#fff'),
    /** Slab, glass front, rails and posts: 1 wide, scaled to its window. */
    balcony: join([
      block([1, 0.14, 1.15], [0, 0, 0.575], '#ffffff'),
      block([0.97, 0.72, 0.03], [0, 0.46, 1.1], '#8fb4c4'),
      block([1, 0.07, 0.07], [0, 0.96, 1.1], '#3b424c'),
      ...[-1, 1].flatMap((s) => [block([0.025, 0.07, 1.1], [s * 0.487, 0.96, 0.55], '#3b424c'), block([0.016, 0.72, 1.06], [s * 0.487, 0.46, 0.55], '#8fb4c4')]),
      ...[-0.49, 0, 0.49].map((x) => block([0.022, 0.92, 0.05], [x, 0.5, 1.1], '#3b424c')),
    ]),
    /** Pots along a balcony rail. */
    pots: join([
      ...[-0.3, 0.05, 0.36].flatMap((x, i) => [
        block([0.3, 0.26, 0.26], [x, 0.2, 0.82], '#b5623a'),
        painted(new THREE.IcosahedronGeometry(0.27 + i * 0.03, 0).translate(x, 0.52, 0.82), ['#4c7a35', '#5d8d3d', '#3f6b30'][i]),
      ]),
      block([0.42, 0.5, 0.42], [0.62, 0.3, 0.4], '#e8e1d2'),
    ]),
    /** Split air conditioner on its bracket. */
    ac: join([
      block([0.92, 0.66, 0.36], [0, 0, 0.26], '#e9ecef'),
      painted(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 14).rotateX(Math.PI / 2).translate(-0.14, 0, 0.455), '#4b535e'),
      painted(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8).rotateX(Math.PI / 2).translate(-0.14, 0, 0.46), '#c9ced6'),
      block([0.06, 0.06, 0.44], [-0.36, -0.36, 0.2], '#5a616b'),
      block([0.06, 0.06, 0.44], [0.36, -0.36, 0.2], '#5a616b'),
      block([0.05, 0.9, 0.05], [0.4, -0.7, 0.04], '#d8dce1'),
    ]),
    /** Sloping sunshade over an Indian window, on two carved brackets. */
    shade: join([
      painted(new THREE.BoxGeometry(1, 0.07, 0.62).rotateX(0.42).translate(0, 0, 0.28), '#ffffff'),
      block([0.07, 0.26, 0.24], [-0.4, -0.16, 0.12], '#d9cbb8'),
      block([0.07, 0.26, 0.24], [0.4, -0.16, 0.12], '#d9cbb8'),
    ]),
    /** The black water tanks found on every Indian roof. */
    tank: join([
      cyl(0.72, 1.25, [0, 1.2, 0], '#1d2127', 14),
      ...[0.85, 1.2, 1.55].map((y) => cyl(0.75, 0.07, [0, y, 0], '#2b3038', 14)),
      painted(new THREE.SphereGeometry(0.72, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1).translate(0, 1.82, 0), '#1d2127'),
      cyl(0.2, 0.12, [0, 2.14, 0], '#31373f'),
      block([1.5, 0.12, 1.5], [0, 0.54, 0], '#8c8f95'),
      ...[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([x, z]) => block([0.12, 0.5, 0.12], [x, 0.25, z], '#777b82')),
    ]),
    /** Rooftop chiller with three fans. */
    chiller: join([
      block([3.4, 1.15, 1.5], [0, 0.75, 0], '#b9c0c9'),
      block([3.2, 0.7, 1.54], [0, 0.72, 0], '#7c8691'),
      ...[-1.1, 0, 1.1].flatMap((x) => [cyl(0.48, 0.22, [x, 1.42, 0], '#59626d', 14), cyl(0.4, 0.02, [x, 1.54, 0], '#22272e', 14)]),
      block([3.5, 0.16, 1.2], [0, 0.1, 0], '#4d545d'),
    ]),
    duct: join([
      block([0.6, 0.6, 4], [0, 0.65, 0], '#a7afb9'),
      block([0.6, 1.1, 0.6], [0, 0.9, 2.1], '#a7afb9'),
      ...[-1.4, -0.4, 0.6].map((z) => block([0.66, 0.66, 0.08], [0, 0.65, z], '#8a939e')),
      ...[-1.5, 1.2].map((z) => block([0.7, 0.34, 0.12], [0, 0.17, z], '#4d545d')),
      cyl(0.16, 1.5, [1.2, 0.75, -1.2], '#8a939e'),
      painted(new THREE.ConeGeometry(0.28, 0.24, 10).translate(1.2, 1.64, -1.2), '#6a727c'),
    ]),
    dish: join([
      cyl(0.05, 1.1, [0, 0.55, 0], '#5d656f', 6),
      painted(new THREE.SphereGeometry(0.6, 14, 5, 0, Math.PI * 2, 0, 0.95).rotateX(1.0).translate(0, 1.0, -0.22), '#e6e9ed'),
      painted(new THREE.SphereGeometry(0.585, 14, 5, 0, Math.PI * 2, 0, 0.95).scale(-1, 1, 1).rotateX(1.0).translate(0, 1.0, -0.2), '#c2c8d0'),
      painted(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 5).rotateX(1.0).translate(0, 1.35, 0.3), '#5d656f'),
    ]),
    /** Washing on a line. */
    washing: join([
      ...[-1.8, 1.8].map((x) => cyl(0.04, 1.9, [x, 0.95, 0], '#6a727c', 6)),
      block([3.6, 0.02, 0.02], [0, 1.82, 0], '#d7dbe0'),
      ...['#d4483f', '#f0e7d6', '#2f7f86', '#e8a02c', '#8a5db3'].map((c, i) => block([0.46, 0.7 + (i % 3) * 0.16, 0.03], [-1.3 + i * 0.65, 1.46 - (i % 3) * 0.08, 0], c)),
    ]),
    /** Stair hut with a door and lamp. */
    hut: join([
      block([2.4, 2.3, 2.6], [0, 1.15, 0], '#ffffff'),
      block([2.8, 0.18, 3], [0, 2.38, 0], '#cfc8bd'),
      block([0.9, 1.9, 0.05], [0.4, 0.95, 1.32], '#5b6b7a'),
      block([0.5, 0.5, 0.05], [-0.65, 1.5, 1.32], '#2c3a48'),
    ]),
  }
}

/** Ledges, piers, balconies, sunshades, air conditioners and busy roofs for every building you can walk up to. */
export default function BuildingDetails({ tier }: { tier: DeviceTier }) {
  const own = useMemo(() => ({ ...makeShapes(), paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }) }), [])
  useDisposeOnUnmount(own)

  const bags = useMemo(() => {
    const rand = seededRandom(616)
    const b = { ledge: new Bag(), balcony: new Bag(), pots: new Bag(), ac: new Bag(), shade: new Bag(), tank: new Bag(), chiller: new Bag(), duct: new Bag(), dish: new Bag(), washing: new Bag(), hut: new Bag() }
    BUILDINGS.forEach((o) => {
      if (o.far) return
      const base = mat4([o.x, 0, o.z], o.rotY)
      const put = (bag: Bag, p: V3, color = '#ffffff', s: number | V3 = 1, turn = 0) => {
        bag.m.push(base.clone().multiply(mat4(p, turn, s)))
        bag.c.push(color)
      }
      const icon = ICONS.some((t) => t.x === o.x && t.z === o.z)
      const tall = o.style !== 'homes' && o.h > 25
      // Only up to where a stepped tower draws in; below 4.4 m is shop front.
      const top = tall ? o.h * 0.62 : o.h
      const cells = o.style === 'stone' ? HERITAGE_CELLS : o.style === 'glass' || o.style === 'round' ? TOWER_CELLS : FACADES[o.style]
      const start = o.shop ? 4.6 : 0.4
      if (o.style !== 'round') {
        const tone = { glass: '#7f92a8', fins: o.tint, brick: '#efe4d6', stone: '#f3dcb9', homes: '#f4efe6' }[o.style]
        const floors = Math.floor(top / cells.height)
        const out = o.style === 'glass' ? 0.14 : 0.3
        for (let f = 1; f <= floors; f++) {
          const y = f * cells.height
          if (y < start || y > top - 0.6 || (o.style === 'fins' && f % 4)) continue
          put(b.ledge, [0, y + (o.style === 'glass' ? -0.02 : 0.06), 0], tone, [o.w + out, o.style === 'glass' ? 0.1 : 0.16, o.d + out])
        }
        if (o.style === 'fins') {
          // Piers that really stand out between the strips of glass.
          const n = Math.max(1, Math.round(o.w / cells.width))
          for (let k = 0; k <= n; k += 2) for (const s of [1, -1]) put(b.ledge, [-o.w / 2 + (k * o.w) / n, (start + top) / 2, s * (o.d / 2 + 0.14)], o.tint, [0.24, top - start, 0.34])
        }
        // Windows with a face to the street get balconies or sunshades, and some an air conditioner.
        const n = Math.max(1, Math.round(o.w / cells.width))
        const cw = o.w / n
        for (let f = Math.ceil(start / cells.height); f < Math.min(floors, 12); f++) {
          for (let k = 0; k < n; k++) {
            const x = -o.w / 2 + cw * (k + 0.5)
            const y = f * cells.height
            for (const side of [1, -1]) {
              const z = side * (o.d / 2)
              const turn = side > 0 ? 0 : Math.PI
              if (o.style === 'homes') {
                if (icon || (k + f) % 5 === 4) continue
                put(b.balcony, [x, y + 0.2, z], '#f1ece2', [cw * 0.9, 1, 1], turn)
                if (rand() < 0.3) put(b.pots, [x, y + 0.26, z], '#ffffff', 1, turn)
              } else if (o.style === 'stone' || o.style === 'brick') {
                if (o.style === 'stone' || rand() < 0.5) put(b.shade, [x, y + cells.height * 0.9, z], o.style === 'stone' ? o.tint : '#c96f4a', [cw * 0.62, 1, 1], turn)
                if (rand() < 0.16) put(b.ac, [x, y + 0.36, z], '#ffffff', 1, turn)
              }
            }
          }
        }
        // Side walls are blank of balconies, so they carry more of the machinery.
        for (const side of [1, -1]) for (let y = start + 1.6; y < Math.min(top - 1.5, 22); y += cells.height) if (o.style !== 'glass' && rand() < 0.24) put(b.ac, [side * (o.w / 2), y, (rand() - 0.5) * (o.d - 3)], '#ffffff', 1, side * (Math.PI / 2))
      }

      // ---- Roof
      if (tall || o.roof === 'helipad') return
      const y = o.h + 0.4
      const wall = o.style === 'stone' ? '#ecd0a8' : o.style === 'brick' ? '#cdbbaa' : '#c9ced6'
      for (const s of [1, -1]) {
        put(b.ledge, [0, y + 0.36, s * (o.d / 2 + 0.08)], wall, [o.w + 0.36, 0.72, 0.18])
        put(b.ledge, [s * (o.w / 2 + 0.08), y + 0.36, 0], wall, [0.18, 0.72, o.d + 0.02])
      }
      const spot = (m = 1.6): V3 => [(rand() - 0.5) * Math.max(0.5, o.w - m * 2), y, (rand() - 0.5) * Math.max(0.5, o.d - m * 2)]
      const homely = o.style === 'stone' || o.style === 'brick' || o.style === 'homes'
      if (o.roof !== 'dome' && o.roof !== 'board') put(b.hut, [o.w * 0.22, y, -o.d * 0.24], o.style === 'brick' ? '#cdbbaa' : '#e4ded2', [1, 1, 1], rand() < 0.5 ? 0 : Math.PI)
      if (homely) {
        for (let k = rand() < 0.5 ? 1 : 2; k > 0; k--) put(b.tank, spot(1.2), '#ffffff', 0.85 + rand() * 0.3, rand() * 3)
        if (rand() < 0.55) put(b.dish, spot(), '#ffffff', 0.9 + rand() * 0.5, rand() * 6)
        if (rand() < 0.4 && o.w > 8) put(b.washing, spot(2.4), '#ffffff', 1, rand() < 0.5 ? 0 : Math.PI / 2)
      } else {
        put(b.chiller, spot(2.4), '#ffffff', 1, rand() < 0.5 ? 0 : Math.PI / 2)
        if (rand() < 0.7) put(b.duct, spot(2.6), '#ffffff', 1, rand() < 0.5 ? 0 : Math.PI / 2)
        if (rand() < 0.4) put(b.dish, spot(), '#ffffff', 1.3, rand() * 6)
      }
    })
    return b
  }, [])

  const k = tier === 'mobile' ? 0.45 : tier === 'tablet' ? 0.7 : 1
  const draw = (name: keyof typeof bags, shape: THREE.BufferGeometry, reach: number, shadows = false) => (
    <NearInstances key={name} geometry={shape} material={own.paint} matrices={bags[name].m} colors={bags[name].c} reach={reach * k} shadows={shadows && tier === 'desktop'} />
  )
  return (
    <group>
      {draw('ledge', own.box, 210)}
      {draw('balcony', own.balcony, 130, true)}
      {draw('pots', own.pots, 90)}
      {draw('shade', own.shade, 120, true)}
      {draw('ac', own.ac, 90)}
      {draw('tank', own.tank, 170)}
      {draw('chiller', own.chiller, 170)}
      {draw('duct', own.duct, 150)}
      {draw('dish', own.dish, 130)}
      {draw('washing', own.washing, 120)}
      {draw('hut', own.hut, 190)}
    </group>
  )
}
