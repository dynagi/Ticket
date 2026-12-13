import { useEffect, useRef } from 'react'
import { auraStore, useAura } from '../store/useAuraStore'

/**
 * Marketplace ambience synthesised with the Web Audio API: wind, fountain water,
 * a soft murmur of voices and an occasional distant temple bell.
 * Nothing plays until the visitor turns sound on.
 */
class Ambience {
  private ctx = new AudioContext()
  private master = this.ctx.createGain()
  private bellTimer: number | undefined
  private rest: number | undefined

  constructor() {
    this.master.gain.value = 0
    this.master.connect(this.ctx.destination)
    const noise = this.noiseBuffer()

    // Wind: low rumble that slowly swells.
    const wind = this.ctx.createGain()
    wind.gain.value = 0.07
    this.source(noise).connect(this.filter('lowpass', 420)).connect(wind).connect(this.master)
    this.lfo(0.07, 0.035, wind.gain)

    // Fountain: bright splashing water.
    const water = this.ctx.createGain()
    water.gain.value = 0.04
    this.source(noise)
      .connect(this.filter('highpass', 900))
      .connect(this.filter('lowpass', 4200))
      .connect(water)
      .connect(this.master)
    this.lfo(1.3, 0.01, water.gain)

    // Murmur: band-limited noise pulsed at syllable rate, in slow phrases.
    const crowd = this.ctx.createGain()
    crowd.gain.value = 0.14
    crowd.connect(this.master)
    for (let i = 0; i < 6; i++) {
      const syllables = this.ctx.createGain()
      syllables.gain.value = 0.35
      this.lfo(3 + Math.random() * 3, 0.35, syllables.gain)
      const phrase = this.ctx.createGain()
      phrase.gain.value = 0.5
      this.lfo(0.12 + Math.random() * 0.3, 0.5, phrase.gain)
      const voice = this.filter('bandpass', 380 + Math.random() * 520)
      voice.Q.value = 5
      this.source(noise).connect(voice).connect(syllables).connect(phrase).connect(crowd)
    }

    this.scheduleBell()
  }

  private noiseBuffer() {
    const len = this.ctx.sampleRate * 3
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }

  private source(buffer: AudioBuffer) {
    const s = this.ctx.createBufferSource()
    s.buffer = buffer
    s.loop = true
    s.start(0, Math.random() * 2)
    return s
  }

  private filter(type: BiquadFilterType, frequency: number) {
    const f = this.ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = frequency
    return f
  }

  private lfo(frequency: number, depth: number, target: AudioParam) {
    const osc = this.ctx.createOscillator()
    osc.frequency.value = frequency
    const gain = this.ctx.createGain()
    gain.gain.value = depth
    osc.connect(gain).connect(target)
    osc.start()
  }

  private scheduleBell() {
    this.bellTimer = window.setTimeout(() => {
      this.bell()
      this.scheduleBell()
    }, 9000 + Math.random() * 12000)
  }

  private bell() {
    if (this.ctx.state !== 'running') return
    const t = this.ctx.currentTime
    const base = [392, 440, 523][Math.floor(Math.random() * 3)]
    ;[1, 2.76, 5.4].forEach((ratio, i) => {
      const osc = this.ctx.createOscillator()
      osc.frequency.value = base * ratio
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.05 / (i + 1), t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5)
      osc.connect(g).connect(this.master)
      osc.start(t)
      osc.stop(t + 3.6)
    })
  }

  private fadeTo(value: number, seconds: number) {
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setValueAtTime(this.master.gain.value, t)
    this.master.gain.linearRampToValueAtTime(value, t + seconds)
  }

  async play() {
    window.clearTimeout(this.rest)
    try {
      await this.ctx.resume()
    } catch {
      return // Left again before the browser allowed any sound.
    }
    this.fadeTo(0.55, 1.8)
  }

  pause() {
    this.fadeTo(0, 0.5)
    window.clearTimeout(this.rest)
    this.rest = window.setTimeout(() => {
      void this.ctx.suspend()
    }, 600)
  }

  dispose() {
    window.clearTimeout(this.rest)
    window.clearTimeout(this.bellTimer)
    void this.ctx.close()
  }
}

export default function AmbientAudioToggle() {
  const on = useAura((s) => s.audioOn)
  const engine = useRef<Ambience | null>(null)

  useEffect(
    () => () => {
      engine.current?.dispose()
      engine.current = null
    },
    [],
  )

  // Sound can also be switched on during the welcome film, which has its own score.
  const playing = useAura((s) => s.audioOn && s.phase !== 'opening' && s.phase !== 'loading')
  useEffect(() => {
    if (playing) {
      engine.current ??= new Ambience()
      void engine.current.play()
    } else engine.current?.pause()
  }, [playing])

  return (
    <button
      type="button"
      onClick={() => auraStore.set({ audioOn: !on })}
      aria-pressed={on}
      aria-label={on ? 'Turn city sound off' : 'Turn city sound on'}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ivory/20 bg-umber/70 text-ivory backdrop-blur-md transition hover:border-gold"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none" />
        {on ? (
          <>
            <path d="M15.5 9a4 4 0 0 1 0 6" strokeLinecap="round" />
            <path d="M18 6.5a7.5 7.5 0 0 1 0 11" strokeLinecap="round" />
          </>
        ) : (
          <path d="M16 9.5l5 5m0-5l-5 5" strokeLinecap="round" />
        )}
      </svg>
    </button>
  )
}
