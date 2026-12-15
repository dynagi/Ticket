/**
 * The cinema's sound, made on the spot with Web Audio: a soft hall, doors, a rush of air between
 * scenes and quiet chimes. Silent unless the visitor has switched sound on.
 */
import { auraStore } from '../../store/useAuraStore'

const CHIMES = [523.25, 587.33, 659.25, 783.99, 880]

class LobbySound {
  private ctx = new AudioContext()
  private out = this.ctx.createGain()
  private room = this.ctx.createGain()
  private noise: AudioBuffer
  private rest: number | undefined
  private chime = 0
  private lastChime = 0

  constructor() {
    const squeeze = this.ctx.createDynamicsCompressor()
    this.out.gain.value = 0.8
    this.out.connect(squeeze).connect(this.ctx.destination)
    // A soft echo, so everything sounds as if it is in a large hall.
    const delay = this.ctx.createDelay(1)
    delay.delayTime.value = 0.31
    const back = this.ctx.createGain()
    back.gain.value = 0.36
    const wet = this.ctx.createGain()
    wet.gain.value = 0.4
    this.out.connect(delay).connect(back).connect(delay)
    back.connect(wet).connect(squeeze)

    const n = this.ctx.sampleRate * 3
    this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1

    this.room.gain.value = 0
    this.room.connect(this.out)
    const warm = this.ctx.createBiquadFilter()
    warm.type = 'lowpass'
    warm.frequency.value = 520
    warm.connect(this.room)
    // A chord that never quite settles: each note swells and fades at its own pace.
    ;[73.42, 110, 146.83, 220, 277.18].forEach((f, i) => {
      const osc = this.ctx.createOscillator()
      osc.type = i < 2 ? 'sine' : 'triangle'
      osc.frequency.value = f
      const g = this.ctx.createGain()
      g.gain.value = 0.05
      const swell = this.ctx.createOscillator()
      swell.frequency.value = 0.04 + i * 0.017
      const depth = this.ctx.createGain()
      depth.gain.value = 0.035
      swell.connect(depth).connect(g.gain)
      osc.connect(g).connect(warm)
      osc.start()
      swell.start()
    })
    const air = this.ctx.createBufferSource()
    air.buffer = this.noise
    air.loop = true
    const breath = this.ctx.createGain()
    breath.gain.value = 0.035
    air.connect(this.low(380)).connect(breath).connect(this.room)
    air.start()
  }

  private low(f: number) {
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = f
    return filter
  }

  async enter() {
    window.clearTimeout(this.rest)
    await this.ctx.resume()
    this.fade(0.5, 2.5)
  }
  leave() {
    this.fade(0, 0.6)
    window.clearTimeout(this.rest)
    this.rest = window.setTimeout(() => void this.ctx.suspend(), 2500)
  }
  private fade(to: number, seconds: number) {
    const t = this.ctx.currentTime
    this.room.gain.cancelScheduledValues(t)
    this.room.gain.setValueAtTime(this.room.gain.value, t)
    this.room.gain.linearRampToValueAtTime(to, t + seconds)
  }

  /** Air rushing past, from one pitch to another. */
  rush(from: number, to: number, seconds: number, loud: number) {
    void this.ctx.resume()
    const t = this.ctx.currentTime
    const s = this.ctx.createBufferSource()
    s.buffer = this.noise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.9
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(loud, t + seconds * 0.45)
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    s.connect(filter).connect(g).connect(this.out)
    s.start(t, Math.random())
    s.stop(t + seconds)
  }
  note(f: number, loud: number, long: number, wait = 0) {
    void this.ctx.resume()
    const t = this.ctx.currentTime + wait
    for (const [ratio, share] of [[1, 1], [2.01, 0.3]]) {
      const osc = this.ctx.createOscillator()
      osc.frequency.value = f * ratio
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(loud * share, t + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, t + long)
      osc.connect(g).connect(this.out)
      osc.start(t)
      osc.stop(t + long)
    }
  }
  /** A quiet chime, a different one each time and never in a hurry. */
  tick() {
    if (this.ctx.currentTime - this.lastChime < 0.22) return
    this.lastChime = this.ctx.currentTime
    this.note(CHIMES[(this.chime += 2) % CHIMES.length], 0.03, 0.9)
  }
}

let engine: LobbySound | null = null
/** Only ever made after the visitor has switched sound on, which is also what browsers insist on. */
const on = () => (auraStore.get().audioOn ? (engine ??= new LobbySound()) : null)

export const cinemaSound = {
  /** Follows the visitor in and out of the lobby. */
  room(inside: boolean) {
    if (inside) void on()?.enter()
    else engine?.leave()
  },
  /** Doors opening, with a warm chord. */
  doors() {
    const s = on()
    s?.rush(180, 620, 2.2, 0.22)
    ;[146.83, 220, 293.66, 369.99].forEach((f, i) => s?.note(f, 0.07, 3.2, 0.25 + i * 0.13))
  },
  /** A new group of posters sweeps in. */
  sweep: () => on()?.rush(300, 1500, 1.1, 0.1),
  /** The next poster comes to the front. */
  tick: () => on()?.tick(),
  /** A poster shoots out of the screen. */
  launch: () => on()?.rush(260, 2600, 0.75, 0.11),
  /** It lands in its place: a soft thud, deeper and fuller for number one. */
  land(first = false) {
    const s = on()
    s?.note(first ? 55 : 68, first ? 0.16 : 0.1, first ? 0.9 : 0.45)
    s?.rush(1800, 380, 0.3, 0.04)
    if (first) [293.66, 369.99, 440, 587.33].forEach((f, i) => s?.note(f, 0.045, 2.4, 0.08 + i * 0.09))
  },
  /** A film is chosen. */
  choose() {
    const s = on()
    s?.rush(500, 2400, 1, 0.14)
    ;[293.66, 440, 587.33].forEach((f, i) => s?.note(f, 0.06, 1.8, i * 0.08))
  },
}
