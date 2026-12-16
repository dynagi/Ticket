// Runs the visit: the camera's moves (lobby, walk in, overview, fly, seated), the house
// lights, which seat is under the pointer, and what the buttons do. Everything that changes
// every frame lives here in plain fields, read by the 3D parts in their own frame callbacks;
// the store only hears about real changes of step, so React never re-renders per frame.

import * as THREE from 'three'
import { FULL, type Rect } from '../lib/screenFit'
import type { ProceduralTrailer } from '../trailer/ProceduralTrailer'
import { tierPrice, type FormatConfig, type Prices } from '../config/formats'
import type { Hall, Seat } from '../lib/buildLayout'
import { bestSeat, eyeOf } from '../lib/seatMetrics'
import type { TheatreAudio } from '../audio/theatreAudio'
import type { TheatreStore } from '../store/theatreStore'

/** What booking a seat hands back to the page. */
export interface ChosenSeat {
  id: string
  row: string
  number: number
  tier: string
  tierName: string
  price: number
  /** The format of the hall the seat is in. */
  format: string
}

interface Orbit {
  yaw: number
  p: number
  r: number
  tx: number
  ty: number
  tz: number
}

/** Where the camera goes to show each tier, or the whole hall (IMAX looks up at its screen). */
function focusPoints(hall: Hall): Record<string, Orbit> {
  const out: Record<string, Orbit> = {}
  for (const t of hall.cfg.tiers) {
    const rs = hall.rows.filter((r) => r.tier === t.key)
    const m = rs[Math.floor(rs.length / 2)]
    out[t.key] = { tx: 0, ty: m.y + 0.4, tz: m.z, r: Math.min(9.5, 4 + rs.length * 1.1 + t.blocks[Math.floor(t.blocks.length / 2)] * t.width * 0.25), p: 0.6, yaw: 0 }
  }
  const m = hall.rows[Math.floor(hall.rows.length * 0.4)]
  out.all = hall.cfg.curve ? { tx: 0, ty: 5.5, tz: -2, r: 11, p: 0.25, yaw: 0 } : { tx: 0, ty: Math.max(1, m.y - 0.6), tz: m.z - 2.4, r: Math.min(11.8, hall.cfg.backZ - m.z + 6), p: 0.6, yaw: 0 }
  return out
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const OVERVIEW_HINT = 'Drag to look around · scroll or pinch to zoom · tap a free seat'
/** House lights when the film is on: almost off. */
export const DIM = 0.025

interface Fly {
  p0: THREE.Vector3
  q0: THREE.Quaternion
  p1: THREE.Vector3
  q1: THREE.Quaternion
  mid: THREE.Vector3
  t: number
  dur: number
  done: () => void
}

export interface DirectorOptions {
  hall: Hall
  prices: Prices
  store: TheatreStore
  audio: TheatreAudio
  reducedMotion: boolean
  onSeatConfirm: (seat: ChosenSeat) => void
}

export class Director {
  readonly cfg: FormatConfig
  readonly hall: Hall
  readonly prices: Prices
  readonly store: TheatreStore
  readonly audio: TheatreAudio
  readonly reduced: boolean
  private onSeatConfirm: (seat: ChosenSeat) => void

  /** House lights now and where they are heading, 0 (dark) to 1 (full). */
  H = 0.55
  Ht = 0.55
  /** Lights turned up by hand while seated; null follows the film. */
  private manual: number | null = null
  /** Average colour and brightness of the screen picture, for its glow on the room. */
  readonly screenColour = new THREE.Color(1, 1, 1)
  screenLum = 0.3
  /** How far the entry doors stand open, 0 to 1. */
  doorOpen = 0
  /** Seats painted as real velvet and leather, once you sit down. */
  real = false
  /** Seconds into the trailer loop, and its lightning flash: set by the screen each frame. */
  trailerTime = 0
  flash = 0
  /** A real video is on screen, so the made-up score and room effects stay quiet. */
  videoPlaying = false
  /** The video on the front screen while it plays, and where its picture is inside the frame (0 to 1). */
  frontVideo: HTMLVideoElement | null = null
  pictureArea: Rect = FULL
  /** The trailer drawn in code, for the side walls to draw their part of each scene. */
  trailer: ProceduralTrailer | null = null
  /** 4DX Screen: how strongly the side walls are showing, 0 to 1. */
  sideLevel = 0
  /** 4DX seat motion this frame, set by the effects: metres up, and radians of roll and pitch. */
  readonly motion = { heave: 0, roll: 0, pitch: 0 }
  /** Atmos: where the moving sound is this frame, when it is shown; set by the sound object. */
  soundObject: [number, number, number] | null = null
  /** 4DX: extra fog density from the fog machines this frame. */
  fogExtra = 0
  /** 4DX: the effects HUD, lit up by the effects directly (no React updates per frame). */
  fxHud: HTMLElement | null = null
  /** 4DX: sprays water drops over the view; set by the water overlay. */
  onSpray: (() => void) | null = null
  /** Counts changes to seat colours, so the seats repaint only when needed. */
  paintVersion = 0
  hovered = -1

  /** Meshes the pointer can hit; set by the seats. */
  pickables: THREE.Object3D[] = []
  /** Tooltip element, set by the overlay. */
  tip: HTMLElement | null = null
  canvas: HTMLCanvasElement | null = null

  private mode: 'lobby' | 'walk' | 'fly' | 'overview' | 'seated' = 'lobby'
  private orb: Orbit = { yaw: 0, p: 0.42, r: 12, tx: 0, ty: 2, tz: -1 }
  private orbT: Orbit = { ...this.orb }
  private readonly FOCUS: Record<string, Orbit>
  private fly: Fly | null = null
  private look = { yaw: 0, p: 0, y0: 0, p0: 0, home: false }
  private spin = 0
  private walk: { curve: THREE.CatmullRomCurve3; t: number; dur: number; target: THREE.Vector3 } | null = null
  private viewShift = 0
  private viewShiftY = 0
  private timers: number[] = []
  private camera: THREE.PerspectiveCamera | null = null
  private ray = new THREE.Raycaster()
  private mouse = new THREE.Vector2()
  private mouseIn = false
  private client = { x: 0, y: 0 }
  private pointers = new Map<number, { x: number; y: number }>()
  private drag: { moved: number } | null = null
  private pinch = 0
  private tmpV = new THREE.Vector3()
  private tmpQ = new THREE.Quaternion()
  private fwd = new THREE.Vector3()
  private up = new THREE.Vector3()

  constructor(o: DirectorOptions) {
    this.hall = o.hall
    this.cfg = o.hall.cfg
    this.FOCUS = focusPoints(o.hall)
    this.prices = o.prices
    this.store = o.store
    this.audio = o.audio
    this.reduced = o.reducedMotion
    this.onSeatConfirm = o.onSeatConfirm
  }

  setConfirm(fn: (seat: ChosenSeat) => void) {
    this.onSeatConfirm = fn
  }

  get seated() {
    return this.mode === 'seated'
  }

  // ------------------------------------------------------------------ helpers

  private later(ms: number, fn: () => void) {
    this.timers.push(window.setTimeout(fn, ms))
  }

  private setMode(mode: Director['mode']) {
    this.mode = mode
    this.store.set({ mode })
  }

  private hint(text: string | null) {
    this.store.set({ hint: text })
  }

  private repaint() {
    this.paintVersion++
  }

  private orbitPos(o: Orbit, out = new THREE.Vector3()) {
    out.set(o.tx + o.r * Math.cos(o.p) * Math.sin(o.yaw), o.ty + o.r * Math.sin(o.p), o.tz + o.r * Math.cos(o.p) * Math.cos(o.yaw))
    const lim = this.cfg.roomX - 0.8
    out.x = Math.max(-lim, Math.min(lim, out.x))
    out.z = Math.min(this.cfg.backZ - 0.4, out.z)
    out.y = Math.min(this.cfg.roomHeight - 0.6, out.y)
    return out
  }

  private lookingAt(from: THREE.Vector3, at: THREE.Vector3) {
    const m = new THREE.Matrix4().lookAt(from, at, new THREE.Vector3(0, 1, 0))
    return new THREE.Quaternion().setFromRotationMatrix(m)
  }

  /** Eye position and the yaw and pitch that face the screen from a seat. */
  private facing(s: Seat) {
    const [x, y, z] = eyeOf(s)
    const scr = this.cfg.screen
    const e = new THREE.Vector3(x, y, z)
    return { e, y0: Math.atan2(e.x, e.z - scr.z), p0: Math.atan2(scr.centreY - e.y, Math.hypot(e.x, e.z - scr.z)) }
  }

  private startFly(to: THREE.Vector3, q: THREE.Quaternion, dur: number, done: () => void) {
    const cam = this.camera
    if (!cam) return done()
    const p0 = cam.position.clone()
    this.fly = { p0, q0: cam.quaternion.clone(), p1: to, q1: q, t: 0, dur: this.reduced ? 0.35 : dur, done, mid: p0.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 1.6, 0)) }
  }

  seatPrice(s: Seat) {
    return tierPrice(this.cfg, this.prices, s.tier)
  }

  chosen(s: Seat): ChosenSeat {
    const t = this.hall.tiers[s.tier]
    return { id: s.id, row: this.hall.rows[s.row].letter, number: s.number, tier: s.tier, tierName: t.name, price: this.seatPrice(s), format: this.cfg.key }
  }

  // ------------------------------------------------------------------ commands

  /** Into the theatre: walking in through the doors, or straight to the seat map. */
  startWalk(skip: boolean) {
    this.store.set({ intro: false })
    this.audio.init()
    Object.assign(this.orbT, this.FOCUS.all)
    Object.assign(this.orb, this.orbT)
    const end = this.orbitPos(this.orb)
    const target = new THREE.Vector3(this.orb.tx, this.orb.ty, this.orb.tz)
    if (skip || this.reduced) {
      if (this.camera) {
        this.camera.position.set(0, this.cfg.roomHeight - 1.5, this.cfg.backZ - 0.6)
        this.camera.lookAt(target)
      }
      this.Ht = 1
      this.setMode('fly')
      this.startFly(end, this.lookingAt(end, target), 1.8, () => {
        this.setMode('overview')
        this.hint(OVERVIEW_HINT)
      })
      return
    }
    const y = this.hall.topY + 1.65
    const X = this.cfg.roomX
    const dz = (this.hall.door.z0 + this.hall.door.z1) / 2
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-X - 4.4, y, dz),
      new THREE.Vector3(-X - 1.6, y, dz),
      new THREE.Vector3(-X + 1, y + 0.02, dz),
      new THREE.Vector3(-X + 4.5, y + 0.1, dz + 0.1),
      new THREE.Vector3(-3.2, y + 0.7, Math.min(dz + 0.3, this.cfg.backZ - 0.5)),
      end,
    ])
    this.walk = { curve, t: 0, dur: 9, target }
    this.Ht = 0.55
    this.setMode('walk')
    this.hint(`Walking into ${this.store.get().hallName}…`)
  }

  /** Fly to a seat and sit in it. */
  goSeat(i: number) {
    const s = this.hall.seats[i]
    if (!s) return
    if (s.booked) {
      this.store.toast(`${s.id} is already booked`)
      return
    }
    this.audio.init()
    const was = this.mode
    this.hovered = -1
    this.real = false
    this.store.set({ selected: i, speakerView: false })
    this.repaint()
    this.setMode('fly')
    if (this.tip) this.tip.hidden = true
    const f = this.facing(s)
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(f.p0, f.y0, 0, 'YXZ'))
    this.hint(`Taking you to ${s.id}…`)
    this.startFly(f.e, q, was === 'seated' ? 2.0 : 2.6, () => {
      this.look = { yaw: 0, p: 0, y0: f.y0, p0: f.p0, home: false }
      this.real = true
      this.repaint()
      this.setMode('seated')
      this.hint(`You are in ${s.id}. Drag to look around you. Lights going down…`)
      if (this.cfg.glasses && was !== 'seated' && this.store.get().glassesOn) this.store.toast('3D glasses on')
      this.later(900, () => {
        if (this.mode === 'seated' && this.manual === null) this.Ht = DIM
        this.later(4200, () => {
          if (this.mode === 'seated') this.hint(null)
        })
      })
    })
  }

  /** Back up out of the seat to the seat map. */
  backToMap() {
    if (this.mode !== 'seated') return
    this.spin = 0
    this.Ht = 1
    this.manual = null
    this.real = false
    this.repaint()
    this.store.set({ spinning: false, lightsUp: false, speakerView: false })
    this.setMode('fly')
    Object.assign(this.orbT, this.FOCUS[this.store.get().focusTier ?? 'all'])
    const p = this.orbitPos(this.orbT)
    this.startFly(p, this.lookingAt(p, new THREE.Vector3(this.orbT.tx, this.orbT.ty, this.orbT.tz)), 2.2, () => {
      Object.assign(this.orb, this.orbT)
      this.setMode('overview')
      this.hint(OVERVIEW_HINT)
    })
  }

  /** Shows one tier, or the whole hall. */
  focus(tier: string | null) {
    this.store.set({ focusTier: tier })
    Object.assign(this.orbT, this.FOCUS[tier ?? 'all'])
    this.repaint()
  }

  best() {
    const i = bestSeat(this.hall, this.store.get().focusTier, this.store.get().selected)
    if (i >= 0) this.goSeat(i)
    else this.store.toast('Every seat here is booked')
  }

  toggleSpin() {
    if (this.spin) {
      this.spin = 0
      this.store.set({ spinning: false })
      return
    }
    if (this.reduced) return
    this.spin = 1e-4
    this.look.home = false
    this.look.yaw = ((this.look.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
    this.store.set({ spinning: true })
    this.hint('Turning a full circle. Look at the people, the projector beam and the exits.')
  }

  faceScreen() {
    this.spin = 0
    this.store.set({ spinning: false })
    this.look.home = true
  }

  toggleLights() {
    const up = this.Ht < 0.5
    this.Ht = up ? 1 : DIM
    this.manual = up ? 1 : null
    this.store.set({ lightsUp: up })
  }

  toggleSound() {
    const muted = !this.store.get().muted
    this.audio.init()
    this.store.set({ muted })
  }

  toggleSpeakers() {
    this.store.set({ speakerView: !this.store.get().speakerView })
  }

  toggleGlasses() {
    this.store.set({ glassesOn: !this.store.get().glassesOn })
  }

  toggleWater() {
    const waterOn = !this.store.get().waterOn
    this.store.set({ waterOn })
    this.store.toast(waterOn ? 'Water effect on for your seat' : 'Water effect off. Like the real armrest switch.')
  }

  toggleFlashes() {
    this.store.set({ flashesOn: !this.store.get().flashesOn })
  }

  toggleSoundObject() {
    const on = !this.store.get().showSoundObject
    this.store.set({ showSoundObject: on })
    if (on) this.store.toast('The yellow dot is a sound object. Speakers near it light up.')
  }

  openBook() {
    if (this.store.get().selected < 0) return
    this.store.set({ bookOpen: true })
  }

  closeBook() {
    this.store.set({ bookOpen: false })
  }

  /** Holds the seat and hands it to the page, which takes the booking on from here. */
  hold() {
    const i = this.store.get().selected
    const s = this.hall.seats[i]
    if (!s) return
    this.store.set({ held: i })
    this.repaint()
    this.onSeatConfirm(this.chosen(s))
  }

  /** Esc: close the booking box, or stand up from the seat. */
  escape() {
    if (this.store.get().bookOpen) this.closeBook()
    else this.backToMap()
  }

  /** Arrow keys look around while seated. */
  key(k: string): boolean {
    if (this.mode !== 'seated') return false
    const L = this.look
    L.home = false
    if (k === 'ArrowLeft') L.yaw += 0.12
    else if (k === 'ArrowRight') L.yaw -= 0.12
    else if (k === 'ArrowUp') L.p = Math.min(0.9, L.p + 0.08)
    else if (k === 'ArrowDown') L.p = Math.max(-1, L.p - 0.08)
    else return false
    return true
  }

  // ------------------------------------------------------------------ pointer

  private ndc(x: number, y: number) {
    const r = this.canvas?.getBoundingClientRect()
    if (!r) return
    this.mouse.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
  }

  pointerDown(e: PointerEvent) {
    this.canvas?.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.drag = { moved: 0 }
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y)
    }
    if (this.mode === 'seated' && this.spin) {
      this.spin = 0
      this.store.set({ spinning: false })
    }
  }

  pointerMove(e: PointerEvent) {
    this.client = { x: e.clientX, y: e.clientY }
    this.ndc(e.clientX, e.clientY)
    this.mouseIn = true
    const p = this.pointers.get(e.pointerId)
    if (!p || !this.drag) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
    this.drag.moved += Math.abs(dx) + Math.abs(dy)
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (this.mode === 'overview' && this.pinch) this.orbT.r = Math.max(3.5, Math.min(14, (this.orbT.r * this.pinch) / d))
      this.pinch = d
      return
    }
    if (this.mode === 'overview') {
      this.orbT.yaw = Math.max(-1.25, Math.min(1.25, this.orbT.yaw - dx * 0.005))
      this.orbT.p = Math.max(0.12, Math.min(1.3, this.orbT.p + dy * 0.004))
    } else if (this.mode === 'seated') {
      this.look.home = false
      this.look.yaw += dx * 0.0045
      this.look.p = Math.max(-1.0, Math.min(0.9, this.look.p + dy * 0.0035))
    }
  }

  pointerUp(e: PointerEvent) {
    this.pointers.delete(e.pointerId)
    if (this.drag && this.drag.moved < 7 && this.pointers.size === 0) this.click(e)
    if (!this.pointers.size) this.drag = null
  }

  pointerCancel(e: PointerEvent) {
    this.pointers.delete(e.pointerId)
    this.drag = null
  }

  pointerLeave() {
    this.mouseIn = false
  }

  wheel(e: WheelEvent) {
    if (this.mode === 'overview') this.orbT.r = Math.max(3.5, Math.min(14, this.orbT.r * (1 + e.deltaY * 0.0012)))
  }

  private pick(): number {
    if (!this.camera || !this.pickables.length) return -1
    this.ray.setFromCamera(this.mouse, this.camera)
    const hit = this.ray.intersectObjects(this.pickables, false)[0]
    return hit?.instanceId ?? -1
  }

  private click(e: PointerEvent) {
    this.ndc(e.clientX, e.clientY)
    if (this.mode !== 'overview') return
    const i = this.pick()
    if (i < 0) return
    const ft = this.store.get().focusTier
    if (ft && this.hall.seats[i].tier !== ft) this.focus(null)
    this.goSeat(i)
  }

  /** The seat under a resting pointer, with its tooltip. Runs every frame: the camera moves under a still pointer too. */
  private hover() {
    const cv = this.canvas
    if (this.mode !== 'overview' || !this.mouseIn || this.drag) {
      if (this.hovered >= 0) {
        this.hovered = -1
        this.repaint()
      }
      if (this.tip) this.tip.hidden = true
      if (cv) cv.style.cursor = this.mode === 'overview' || this.mode === 'seated' ? 'grab' : 'default'
      return
    }
    const i = this.pick()
    if (i !== this.hovered) {
      this.hovered = i
      this.repaint()
      this.fillTip(i)
    }
    if (i < 0) {
      if (this.tip) this.tip.hidden = true
      if (cv) cv.style.cursor = 'grab'
      return
    }
    if (this.tip) {
      this.tip.style.left = `${this.client.x}px`
      this.tip.style.top = `${this.client.y}px`
      this.tip.hidden = false
    }
    if (cv) cv.style.cursor = this.hall.seats[i].booked ? 'not-allowed' : 'pointer'
  }

  private fillTip(i: number) {
    const tip = this.tip
    const s = this.hall.seats[i]
    if (!tip || !s) return
    const t = this.hall.tiers[s.tier]
    const b = document.createElement('b')
    b.textContent = s.id
    tip.replaceChildren(b, ` · ${t.name} · ₹${this.seatPrice(s)}`, document.createElement('br'), s.booked ? 'Already booked' : 'Free · tap to sit here')
  }

  // ------------------------------------------------------------------ every frame

  frame(camera: THREE.PerspectiveCamera, dt: number, now: number, size: { width: number; height: number }) {
    this.camera = camera
    this.H += (this.Ht - this.H) * Math.min(1, dt * (this.Ht < this.H ? 0.6 : 1.4))
    const cam = camera

    if (this.mode === 'lobby') {
      const a = now * 0.05
      const c = this.cfg
      cam.position.set(Math.sin(a) * 5, Math.min(c.roomHeight - 2, this.hall.topY + 3.4), c.backZ - 2.5)
      cam.lookAt(0, c.screen.centreY - 1, c.screen.z + 4)
    } else if (this.mode === 'walk' && this.walk) {
      const w = this.walk
      w.t += dt / w.dur
      const u = Math.min(1, w.t)
      const e = ease(u)
      cam.position.copy(w.curve.getPointAt(e))
      // A light footstep bob that settles as you arrive.
      cam.position.y += Math.sin(e * 40) * 0.018 * (1 - e)
      const ahead = w.curve.getPointAt(Math.min(1, e + 0.04))
      const k = Math.min(1, Math.max(0, (e - 0.18) / 0.55))
      this.tmpV.copy(ahead).setY(ahead.y - 0.1).lerp(w.target, k * k * (3 - 2 * k))
      cam.lookAt(this.tmpV)
      this.doorOpen = Math.min(1, w.t * 3) * (w.t < 0.5 ? 1 : Math.max(0, 1 - (w.t - 0.5) * 3))
      if (w.t > 0.12) this.Ht = 1
      if (u >= 1) {
        this.walk = null
        this.setMode('overview')
        this.hint(OVERVIEW_HINT)
      }
    } else if (this.mode === 'fly' && this.fly) {
      const f = this.fly
      f.t += dt / f.dur
      const u = Math.min(1, f.t)
      const e = ease(u)
      const a = f.p0
      const b = f.p1
      const m = f.mid
      const i = 1 - e
      cam.position.set(i * i * a.x + 2 * i * e * m.x + e * e * b.x, i * i * a.y + 2 * i * e * m.y + e * e * b.y, i * i * a.z + 2 * i * e * m.z + e * e * b.z)
      this.tmpQ.copy(f.q0).slerp(f.q1, Math.min(1, e * 1.15))
      cam.quaternion.copy(this.tmpQ)
      if (u >= 1) {
        this.fly = null
        f.done()
      }
    } else if (this.mode === 'overview') {
      const k = Math.min(1, dt * 5)
      const o = this.orb
      const t = this.orbT
      o.yaw += (t.yaw - o.yaw) * k
      o.p += (t.p - o.p) * k
      o.r += (t.r - o.r) * k
      o.tx += (t.tx - o.tx) * k
      o.ty += (t.ty - o.ty) * k
      o.tz += (t.tz - o.tz) * k
      this.orbitPos(o, cam.position)
      cam.lookAt(o.tx, o.ty, o.tz)
    } else if (this.mode === 'seated') {
      const L = this.look
      if (this.spin) {
        const step = (dt * Math.PI * 2) / 18
        L.yaw -= step
        this.spin += step
        if (this.spin >= Math.PI * 2) {
          this.spin = 0
          this.store.set({ spinning: false })
          L.home = true
          this.hint(null)
        }
      }
      if (L.home) {
        const yw = Math.atan2(Math.sin(L.yaw), Math.cos(L.yaw))
        L.yaw = yw + (0 - yw) * Math.min(1, dt * 4)
        L.p += (0 - L.p) * Math.min(1, dt * 4)
        if (Math.abs(L.yaw) < 0.002 && Math.abs(L.p) < 0.002) L.home = false
      }
      const mo = this.motion
      cam.rotation.set(L.p0 + L.p + mo.pitch, L.y0 + L.yaw, mo.roll, 'YXZ')
      // Turned round past about 60°, rise a little to look over your own seat back.
      const yw = Math.abs(Math.atan2(Math.sin(L.yaw), Math.cos(L.yaw)))
      const bt = Math.min(1, Math.max(0, (yw - 1.0) / 0.9))
      const s = this.hall.seats[this.store.get().selected]
      if (s) {
        const [x, y, z] = eyeOf(s)
        cam.position.set(x, y + 0.42 * bt + mo.heave + (this.reduced ? 0 : Math.sin(now * 1.3) * 0.004), z - 0.22 * bt)
      }
    }

    // The seat panel covers part of the view: the right on a wide screen, the bottom on a phone.
    // Shift the picture so the screen centres in what is left.
    const seated = this.mode === 'seated'
    const wide = size.width > 820
    const want = seated && wide ? 198 : 0
    const wantY = seated && !wide ? size.height * 0.2 : 0
    this.viewShift += (want - this.viewShift) * Math.min(1, dt * 3)
    this.viewShiftY += (wantY - this.viewShiftY) * Math.min(1, dt * 3)
    if (this.viewShift > 0.5 || this.viewShiftY > 0.5) cam.setViewOffset(size.width, size.height, this.viewShift, this.viewShiftY, size.width, size.height)
    else if (cam.view?.enabled) cam.clearViewOffset()

    this.hover()

    // The ears go where the camera is.
    cam.getWorldDirection(this.fwd)
    this.up.set(0, 1, 0).applyQuaternion(cam.quaternion)
    const muted = this.store.get().muted
    this.audio.listen(cam.position, this.fwd, this.up, muted ? 0 : this.mode === 'seated' ? 0.95 : 0.4)
  }

  dispose() {
    this.timers.forEach(window.clearTimeout)
    this.timers = []
    this.pickables = []
    this.tip = null
    this.canvas = null
    this.camera = null
  }
}
