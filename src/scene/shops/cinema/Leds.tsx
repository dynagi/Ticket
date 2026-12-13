import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Movie } from '../../../data/cinema/types'
import type { Vec3 } from '../../../data/categories'
import { dayLive } from '../../../store/useDayNight'
import { useFrame } from '../../cityFrame'
import { useDisposeOnUnmount } from '../../utils'

/** Seconds each film stays up. */
const HOLD = 7
const picture = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })

const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long' })
const when = (m: Movie) => (m.status === 'upcoming' ? `In cinemas ${date.format(new Date(`${m.releaseDate}T12:00`))}` : 'Now showing')

/** One film's advert: its scene with title and date on wide screens, its poster on tall ones. */
async function paint(canvas: HTMLCanvasElement, film: Movie, wide: boolean) {
  const img = await picture(wide ? film.backdropUrl : film.posterUrl)
  const c = canvas.getContext('2d')!
  const { width: w, height: h } = canvas
  const k = Math.max(w / img.width, h / img.height)
  c.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k)
  if (!wide) return
  const g = c.createLinearGradient(0, h * 0.4, 0, h)
  g.addColorStop(0, 'rgba(10,4,32,0)')
  g.addColorStop(1, 'rgba(10,4,32,0.92)')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  c.textBaseline = 'alphabetic'
  c.fillStyle = '#fff'
  c.font = '800 76px Sora, system-ui, sans-serif'
  c.fillText(film.title, 48, h - 96, w - 96)
  c.fillStyle = '#ffc83d'
  c.font = '700 40px Sora, system-ui, sans-serif'
  c.fillText(when(film), 48, h - 40, w - 96)
}

/** A wall of LEDs showing the cinema's films, one after another. `late` keeps neighbours out of step. */
export function FilmScreen({ films, at, size, late }: { films: Movie[]; at: Vec3; size: [number, number]; late: number }) {
  const [w, h] = size
  const wide = w > h
  const own = useMemo(() => {
    const make = () => {
      const canvas = document.createElement('canvas')
      canvas.width = wide ? 1024 : 512
      canvas.height = Math.round((canvas.width * h) / w)
      const t = new THREE.CanvasTexture(canvas)
      t.colorSpace = THREE.SRGBColorSpace
      t.generateMipmaps = false
      t.minFilter = THREE.LinearFilter
      return t
    }
    const a = make()
    const b = make()
    return {
      a,
      b,
      plane: new THREE.PlaneGeometry(w, h),
      box: new THREE.BoxGeometry(w + 0.5, h + 0.5, 0.4),
      frame: new THREE.MeshStandardMaterial({ color: '#14092e', roughness: 0.4, metalness: 0.6 }),
      screen: new THREE.ShaderMaterial({
        uniforms: { uA: { value: a }, uB: { value: b }, uMix: { value: 1 }, uPower: { value: 1 }, uTime: { value: 0 }, uOn: { value: 0 }, uSize: { value: new THREE.Vector2(w, h) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform sampler2D uA, uB; uniform float uMix, uPower, uTime, uOn; uniform vec2 uSize; varying vec2 vUv;
          void main() {
            // The next film wipes in behind a slanted bar of light.
            float edge = uMix * 1.5 - 0.25;
            float s = vUv.x + (vUv.y - 0.5) * 0.35;
            vec3 c = mix(texture2D(uA, vUv).rgb, texture2D(uB, vUv).rgb, smoothstep(edge + 0.02, edge - 0.02, s));
            c += vec3(1.0, 0.75, 0.35) * smoothstep(0.05, 0.0, abs(s - edge)) * 1.4 * step(0.001, uMix) * step(uMix, 0.999);
            // Up close you can see the lamps.
            vec2 q = vUv * uSize * 14.0;
            vec2 f = abs(fract(q) - 0.5);
            float near = smoothstep(0.6, 0.15, max(fwidth(q.x), fwidth(q.y)));
            c *= 1.0 - near * 0.5 * smoothstep(0.22, 0.5, max(f.x, f.y));
            c *= 0.96 + 0.04 * sin(vUv.y * 6.0 - uTime * 2.4);
            gl_FragColor = vec4(mix(vec3(0.02, 0.01, 0.06), c, uOn) * uPower, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    }
  }, [w, h, wide])
  useDisposeOnUnmount(own)

  useEffect(() => {
    if (!films.length) return
    let on = true
    let i = late
    const u = own.screen.uniforms
    const next = async () => {
      const film = films[i++ % films.length]
      const front = u.uA.value === own.a ? own.b : own.a
      try {
        await paint(front.image as HTMLCanvasElement, film, wide)
      } catch {
        return // No picture for this one: the film before it stays up.
      }
      if (!on) return
      front.needsUpdate = true
      if (u.uOn.value === 0) u.uOn.value = 0.001
      u.uB.value = front
      u.uMix.value = 0
    }
    void document.fonts.load('800 64px Sora').finally(() => on && void next())
    let timer = 0
    const first = window.setTimeout(() => {
      void next()
      timer = window.setInterval(() => !document.hidden && void next(), HOLD * 1000)
    }, HOLD * 1000 + late * 900)
    return () => {
      on = false
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [films, own, late, wide])

  useFrame(({ clock }, dt) => {
    const u = own.screen.uniforms
    u.uTime.value = clock.elapsedTime
    u.uPower.value = 1.05 + dayLive.glow * 0.2
    if (u.uOn.value > 0) u.uOn.value = Math.min(1, u.uOn.value + dt)
    if (u.uMix.value < 1) {
      u.uMix.value = Math.min(1, u.uMix.value + dt * 0.9)
      // Settled: what came in is now what is up.
      if (u.uMix.value === 1) u.uA.value = u.uB.value
    }
  })
  return (
    <group position={at}>
      <mesh geometry={own.box} material={own.frame} position-z={-0.12} />
      <mesh geometry={own.plane} material={own.screen} position-z={0.1} />
    </group>
  )
}

/** Running letters with the names of the films, for a strip `metres` long and `tall` high. */
export function useTicker(films: Movie[], metres: number, tall: number) {
  const own = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 4096
    canvas.height = 72
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = THREE.RepeatWrapping
    map.anisotropy = 4
    const material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uTime: { value: 0 }, uSpan: { value: (metres / tall) * (72 / 4096) }, uPower: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uTime, uSpan, uPower; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(uMap, vec2(vUv.x * uSpan + uTime * 0.016, vUv.y)).rgb;
          gl_FragColor = vec4(c * uPower + vec3(0.012, 0.004, 0.03), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { map, material }
  }, [metres, tall])
  useDisposeOnUnmount(own)
  useEffect(() => {
    let on = true
    void document.fonts.load('800 64px Sora').finally(() => {
      if (!on) return
      const canvas = own.map.image as HTMLCanvasElement
      const c = canvas.getContext('2d')!
      c.fillStyle = '#0b0420'
      c.fillRect(0, 0, canvas.width, canvas.height)
      c.font = '800 46px Sora, system-ui, sans-serif'
      c.textBaseline = 'middle'
      const words: [string, string][] = [['Welcome to Raj Mahal Talkies', '#ffffff'], ...films.flatMap((f): [string, string][] => [[f.title, '#ffc83d'], [when(f), '#c9b8ff']])]
      let x = 30
      for (const [text, color] of words) {
        const long = c.measureText(text).width
        if (x + long > canvas.width - 40) break
        c.fillStyle = color
        c.fillText(text, x, 39)
        x += long + (color === '#ffc83d' ? 26 : 90)
      }
      own.map.needsUpdate = true
    })
    return () => {
      on = false
    }
  }, [films, own])
  useFrame(({ clock }) => {
    own.material.uniforms.uTime.value = clock.elapsedTime
    own.material.uniforms.uPower.value = 1.1 + dayLive.glow * 0.9
  })
  return own.material
}
