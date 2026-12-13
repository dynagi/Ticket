/**
 * The welcome film's score, made on the spot with Web Audio: warm chords that move with the
 * pictures, a low pulse, and a rush of air on every cut. Only ever started by the visitor.
 */
const CHORDS = [
  [98, 146.83, 196, 246.94],
  [110, 164.81, 220, 261.63],
  [130.81, 196, 261.63, 329.63],
  [146.83, 220, 293.66, 369.99],
]

export class IntroSound {
  private ctx = new AudioContext()
  private master = this.ctx.createGain()
  private warm = this.ctx.createBiquadFilter()
  private noise: AudioBuffer
  private pulse: number | undefined

  constructor() {
    this.master.gain.value = 0
    const squeeze = this.ctx.createDynamicsCompressor()
    this.master.connect(squeeze).connect(this.ctx.destination)
    this.warm.type = 'lowpass'
    this.warm.frequency.value = 900
    // A long, soft echo stands in for a hall.
    const delay = this.ctx.createDelay(1)
    delay.delayTime.value = 0.42
    const back = this.ctx.createGain()
    back.gain.value = 0.42
    this.warm.connect(this.master)
    this.warm.connect(delay).connect(back).connect(delay)
    back.connect(this.master)
    const n = this.ctx.sampleRate * 2
    this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1
  }

  async start() {
    await this.ctx.resume()
    const t = this.ctx.currentTime
    this.master.gain.setValueAtTime(this.master.gain.value, t)
    this.master.gain.linearRampToValueAtTime(0.6, t + 1.2)
    if (this.pulse === undefined) this.pulse = window.setInterval(() => this.beat(), 1200)
  }

  /** A new picture: the chord moves on, with a rush of air in front of it. */
  scene(index: number, last: boolean) {
    if (this.ctx.state !== 'running') return
    const t = this.ctx.currentTime
    const chord = last ? CHORDS[2].map((f) => f * 1) : CHORDS[index % CHORDS.length]
    chord.forEach((f, i) => {
      for (const cents of [-6, 7]) {
        const osc = this.ctx.createOscillator()
        osc.type = i === 0 ? 'triangle' : 'sawtooth'
        osc.frequency.value = f
        osc.detune.value = cents
        const g = this.ctx.createGain()
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(i === 0 ? 0.11 : 0.032, t + 1)
        g.gain.linearRampToValueAtTime(0, t + (last ? 9 : 5.5))
        osc.connect(g).connect(this.warm)
        osc.start(t)
        osc.stop(t + (last ? 9.1 : 5.6))
      }
    })
    if (index > 0) this.rush(t)
    if (last) for (let k = 0; k < 9; k++) this.burst(t + 0.5 + k * 1.15 + Math.random() * 0.7)
    this.bell(chord[3] * 2, t + 0.1)
  }

  /** A firework some way off: a thud, then crackle. */
  private burst(t: number) {
    for (const [type, f, peak, long] of [['lowpass', 150, 0.5, 0.5], ['highpass', 3800, 0.022, 1.3]] as const) {
      const s = this.ctx.createBufferSource()
      s.buffer = this.noise
      const filter = this.ctx.createBiquadFilter()
      filter.type = type
      filter.frequency.value = f
      const g = this.ctx.createGain()
      const at = type === 'lowpass' ? t : t + 0.18
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(peak, at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, at + long)
      s.connect(filter).connect(g).connect(this.master)
      s.start(at)
      s.stop(at + long + 0.05)
    }
  }

  private rush(t: number) {
    const s = this.ctx.createBufferSource()
    s.buffer = this.noise
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 0.9
    f.frequency.setValueAtTime(300, t)
    f.frequency.exponentialRampToValueAtTime(3400, t + 0.32)
    f.frequency.exponentialRampToValueAtTime(400, t + 1)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
    s.connect(f).connect(g).connect(this.master)
    s.start(t)
    s.stop(t + 1.2)
  }

  private bell(f: number, t: number) {
    ;[1, 2.01, 3.02].forEach((ratio, i) => {
      const osc = this.ctx.createOscillator()
      osc.frequency.value = f * ratio
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.035 / (i + 1), t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6)
      osc.connect(g).connect(this.warm)
      osc.start(t)
      osc.stop(t + 2.7)
    })
  }

  private beat() {
    if (this.ctx.state !== 'running') return
    const t = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.frequency.setValueAtTime(92, t)
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.16)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.2, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)
    osc.connect(g).connect(this.master)
    osc.start(t)
    osc.stop(t + 0.5)
  }

  mute() {
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setValueAtTime(this.master.gain.value, t)
    this.master.gain.linearRampToValueAtTime(0, t + 0.5)
  }

  dispose() {
    window.clearInterval(this.pulse)
    this.mute()
    window.setTimeout(() => void this.ctx.close(), 700)
  }
}
