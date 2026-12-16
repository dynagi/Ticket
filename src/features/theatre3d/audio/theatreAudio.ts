// The hall's sound, made in the browser: a sound source at each speaker position (left,
// centre, right, the side walls, the back), heard through HRTF panning by a listener that sits
// where the camera is. The made-up trailer gets a small score and hits; a real trailer's own
// sound is fed into the screen speakers. Nothing plays until a click or key starts it.

import type { TheatreLayout } from '../config/theatreLayout'
import type { Sfx } from '../trailer/ProceduralTrailer'

type Vec3 = readonly [number, number, number]

/** Music mood per trailer section: three pad notes, pad level, rain level. */
const MOOD: [number, number, number, number, number][] = [
  [0, 0, 0, 0, 0],
  [220, 261.6, 329.6, 0.05, 0.1],
  [174.6, 207.7, 261.6, 0.06, 0.16],
  [233.1, 277.2, 349.2, 0.07, 0.09],
  [220, 329.6, 440, 0.09, 0.05],
]

interface Nodes {
  master: GainNode
  L: GainNode
  C: GainNode
  R: GainNode
  SL: GainNode
  SR: GainNode
  RL: GainNode
  RR: GainNode
  sub: GainNode
  music: GainNode
  drone: GainNode
  pad: GainNode
  padOsc: OscillatorNode[]
  rain: GainNode
  white: AudioBuffer
  brown: AudioBuffer
}

type WindowWithWebkit = Window & { webkitAudioContext?: typeof AudioContext }

export class TheatreAudio {
  private ctx: AudioContext | null = null
  private n: Nodes | null = null
  private sources: AudioNode[] = []
  private videoSources = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>()
  /** A real trailer is playing, so the made-up score stays quiet. */
  private videoOn = false
  private layout: TheatreLayout

  constructor(layout: TheatreLayout) {
    this.layout = layout
  }

  get running() {
    return this.ctx?.state === 'running'
  }

  /** Wakes the sound after the tab was hidden, if it had been started. */
  resume() {
    if (this.ctx?.state === 'suspended') void this.ctx.resume()
  }

  /** Starts the sound. Only call from a click, tap or key press: browsers block it otherwise. */
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const Ctor = window.AudioContext ?? (window as WindowWithWebkit).webkitAudioContext
    if (!Ctor) return
    let ctx: AudioContext
    try {
      ctx = new Ctor()
    } catch {
      return
    }
    this.ctx = ctx
    const master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)
    const channel = (p: Vec3) => {
      const pan = ctx.createPanner()
      pan.panningModel = 'HRTF'
      pan.distanceModel = 'inverse'
      pan.refDistance = 6
      pan.rolloffFactor = 0.7
      pan.positionX.value = p[0]
      pan.positionY.value = p[1]
      pan.positionZ.value = p[2]
      const g = ctx.createGain()
      g.connect(pan)
      pan.connect(master)
      return g
    }
    const sp = this.layout.speakers
    const X = this.layout.roomX - 0.3
    const B = this.layout.backZ - 0.3
    const sub = ctx.createGain()
    sub.gain.value = 0.9
    sub.connect(master)

    const sr = ctx.sampleRate
    const white = ctx.createBuffer(1, sr * 2, sr)
    const brown = ctx.createBuffer(1, sr * 3, sr)
    const wd = white.getChannelData(0)
    const bd = brown.getChannelData(0)
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1
    let lb = 0
    for (let i = 0; i < bd.length; i++) {
      lb = (lb + 0.02 * (Math.random() * 2 - 1)) / 1.02
      bd[i] = lb * 3.5
    }

    const n: Nodes = {
      master,
      L: channel(sp[0].at),
      C: channel(sp[1].at),
      R: channel(sp[2].at),
      SL: channel([-X, 6.4, 0]),
      SR: channel([X, 6.4, 0]),
      RL: channel([-6, 6.6, B]),
      RR: channel([6, 6.6, B]),
      sub,
      music: ctx.createGain(),
      drone: ctx.createGain(),
      pad: ctx.createGain(),
      padOsc: [],
      rain: ctx.createGain(),
      white,
      brown,
    }
    this.n = n
    const fan = (node: AudioNode, list: [AudioNode, number][]) =>
      list.forEach(([dst, v]) => {
        const g = ctx.createGain()
        g.gain.value = v
        node.connect(g)
        g.connect(dst)
      })

    n.drone.gain.value = 0
    for (const f of [55, 55.4, 82.4]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.connect(n.drone)
      o.start()
      this.sources.push(o)
    }
    const dlp = ctx.createBiquadFilter()
    dlp.type = 'lowpass'
    dlp.frequency.value = 320
    n.drone.connect(dlp)
    dlp.connect(n.music)

    n.pad.gain.value = 0
    n.padOsc = [0, 1, 2].map(() => {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.value = 220
      o.connect(n.pad)
      o.start()
      this.sources.push(o)
      return o
    })
    const plp = ctx.createBiquadFilter()
    plp.type = 'lowpass'
    plp.frequency.value = 1500
    n.pad.connect(plp)
    plp.connect(n.music)
    fan(n.music, [
      [n.L, 0.7],
      [n.C, 0.5],
      [n.R, 0.7],
      [n.SL, 0.15],
      [n.SR, 0.15],
    ])

    n.rain.gain.value = 0
    const rbp = ctx.createBiquadFilter()
    rbp.type = 'bandpass'
    rbp.frequency.value = 4500
    rbp.Q.value = 0.5
    const loop = ctx.createBufferSource()
    loop.buffer = white
    loop.loop = true
    loop.start()
    this.sources.push(loop)
    loop.connect(rbp)
    rbp.connect(n.rain)
    fan(n.rain, [
      [n.L, 0.5],
      [n.R, 0.5],
      [n.SL, 0.6],
      [n.SR, 0.6],
      [n.RL, 0.6],
      [n.RR, 0.6],
    ])
  }

  /** The made-up trailer's music for one section. */
  mood(i: number) {
    const { ctx, n } = this
    if (!ctx || !n || this.videoOn) return
    const m = MOOD[i] ?? MOOD[0]
    const t = ctx.currentTime
    n.padOsc.forEach((o, k) => o.frequency.setTargetAtTime(m[k] || 220, t, 0.3))
    n.pad.gain.setTargetAtTime(m[3], t, 0.6)
    n.drone.gain.setTargetAtTime(i ? m[3] * 0.6 : 0, t, 0.8)
    n.rain.gain.setTargetAtTime(m[4], t, 0.8)
  }

  private burst(buf: AudioBuffer, len: number, freq: number, dests: AudioNode[], level: number) {
    const ctx = this.ctx!
    const s = ctx.createBufferSource()
    s.buffer = buf
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = freq
    const g = ctx.createGain()
    const t = ctx.currentTime
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.001, t + len)
    s.connect(f)
    f.connect(g)
    dests.forEach((d) => g.connect(d))
    s.start(t, Math.random())
    s.stop(t + len + 0.1)
  }

  private thump(v: number) {
    const ctx = this.ctx!
    const n = this.n!
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.setValueAtTime(80, t)
    o.frequency.exponentialRampToValueAtTime(32, t + 0.6)
    g.gain.setValueAtTime(v, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9)
    o.connect(g)
    g.connect(n.sub)
    g.connect(n.C)
    o.start(t)
    o.stop(t + 1)
  }

  sfx(k: Sfx) {
    const { ctx, n } = this
    if (!ctx || !n || this.videoOn || ctx.state !== 'running') return
    if (k === 'hit') {
      this.thump(0.9)
      this.burst(n.white, 0.5, 2500, [n.L, n.R, n.C], 0.25)
    } else if (k === 'tick') {
      this.thump(0.35)
      this.burst(n.white, 0.15, 6000, [n.C], 0.12)
    } else if (k === 'thunder') {
      this.burst(n.brown, 3, 260, [n.sub, n.SL, n.SR, n.RL, n.RR, n.L, n.R], 1.4)
      this.burst(n.white, 0.25, 3000, [n.L, n.R], 0.3)
    } else {
      this.thump(1.2)
      this.burst(n.brown, 2.5, 400, [n.sub, n.L, n.R, n.SL, n.SR], 1)
    }
  }

  /** Sends a trailer video's own sound through the left, centre and right screen speakers. */
  attachVideo(video: HTMLVideoElement): boolean {
    const { ctx, n } = this
    if (!ctx || !n) return false
    let src = this.videoSources.get(video)
    if (!src) {
      try {
        src = ctx.createMediaElementSource(video)
      } catch {
        return false
      }
      this.videoSources.set(video, src)
      for (const [d, v] of [
        [n.L, 0.6],
        [n.C, 1],
        [n.R, 0.6],
      ] as const) {
        const g = ctx.createGain()
        g.gain.value = v
        src.connect(g)
        g.connect(d)
      }
    }
    this.videoOn = true
    n.pad.gain.value = 0
    n.drone.gain.value = 0
    n.rain.gain.value = 0
    return true
  }

  /** The made-up trailer is back on screen. */
  detachVideo() {
    this.videoOn = false
  }

  /** Puts the listener's ears at the camera, and sets the overall level. */
  listen(pos: { x: number; y: number; z: number }, fwd: { x: number; y: number; z: number }, up: { x: number; y: number; z: number }, level: number) {
    const { ctx, n } = this
    if (!ctx || !n) return
    const l = ctx.listener
    if (l.positionX) {
      l.positionX.value = pos.x
      l.positionY.value = pos.y
      l.positionZ.value = pos.z
      l.forwardX.value = fwd.x
      l.forwardY.value = fwd.y
      l.forwardZ.value = fwd.z
      l.upX.value = up.x
      l.upY.value = up.y
      l.upZ.value = up.z
    } else {
      l.setPosition(pos.x, pos.y, pos.z)
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z)
    }
    n.master.gain.setTargetAtTime(level, ctx.currentTime, 0.4)
  }

  dispose() {
    for (const s of this.sources) {
      try {
        ;(s as OscillatorNode).stop()
      } catch {
        // Already stopped.
      }
    }
    this.sources = []
    void this.ctx?.close()
    this.ctx = null
    this.n = null
  }
}
