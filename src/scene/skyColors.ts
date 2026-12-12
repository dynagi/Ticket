// The palette of the sky through the day. Environment, fog, reflections and the skyline all read
// the same live colours, so nothing can drift out of step.

import * as THREE from 'three'
import { dayLive } from '../store/useDayNight'

const c = (hex: string) => new THREE.Color(hex)

const NIGHT = { zenith: c('#05080F'), horizon: c('#121B38'), silhouette: c('#080d1c'), hemiSky: c('#6479b8'), hemiGround: c('#1c2238') }
const DAY = { zenith: c('#2f74c8'), horizon: c('#b9d3e8'), silhouette: c('#8fb0cc'), hemiSky: c('#cfe4ff'), hemiGround: c('#8d8377') }
const GOLDEN = { zenith: c('#3a4f8f'), horizon: c('#f0955a'), silhouette: c('#5d4468'), hemiSky: c('#ffc9a0'), hemiGround: c('#5f4a52') }

export const skyLive = {
  zenith: new THREE.Color(),
  horizon: new THREE.Color(),
  silhouette: new THREE.Color(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
}
/** 0 on the street, 1 once the camera is inside a shop. Set by InteriorLight, read by Environment. */
export const interiorLive = { inside: 0 }

const KEYS = Object.keys(skyLive) as (keyof typeof skyLive)[]

/** Night to day, with sunrise and sunset colours laid over the crossing. */
export function updateSkyColors() {
  for (const k of KEYS) skyLive[k].copy(NIGHT[k]).lerp(DAY[k], dayLive.dayFactor).lerp(GOLDEN[k], dayLive.golden * 0.8)
}
updateSkyColors()
