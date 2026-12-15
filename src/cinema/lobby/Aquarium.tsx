import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { attachVideo, savesData, type Clip, type VideoUniforms } from '../clips'
import { useOwn } from '../world/parts'
import { stage } from '../world/stage'
import { gallery, useGallery } from './gallery'
import { hall } from './hall'
import { glass, HALL, HALL_LIGHT, light, worldVertex } from './GrandHall'
import { fillPanes, makePanes, PANE_R, tallPane, wallPlay, type Pane } from './walls'

// The hall as a tunnel through an aquarium. Every pane of the vault, and the floor under the
// visitor's feet, is glass with a film behind it; turn the head any way, or look down, and a film is
// playing there, the way fish swim past a tunnel under the sea. Only the few panes looked at most
// squarely play their video at once; the rest show the film's still picture, swaying in the water.

const fragmentShader = /* glsl */ `
  varying vec3 vP;
  varying vec2 vUv;
  ${HALL_LIGHT}
  uniform sampler2D uMap, uVideo, uHeld;
  uniform vec2 uFit, uSize;
  uniform vec4 uCrop;
  uniform float uAlive, uHold, uReel, uShow, uHot, uSeed, uFloor, uReady, uLevel;
  // Sunlight through moving water: thin bright lines where two wavy patterns cross zero.
  float caustic(vec2 p, float t) {
    vec2 q = p + vec2(sin(p.y * 1.7 + t * 0.6), cos(p.x * 1.3 - t * 0.5)) * 0.6;
    float a = sin(q.x * 2.1 + t * 0.8) * sin(q.y * 1.9 - t * 0.7);
    vec2 r = p * 1.7 + vec2(cos(p.y * 1.1 - t * 0.4), sin(p.x * 1.5 + t * 0.45)) * 0.7;
    float b = sin(r.x * 2.3 - t * 0.6) * sin(r.y * 2.0 + t * 0.9);
    return pow(clamp(1.0 - abs(a + b) * 0.9, 0.0, 1.0), 6.0);
  }
  void main() {
    // Before the pane lights up, the vault shows as it always did.
    vec3 under = uFloor > 0.5 ? vec3(0.0) : hallAt(vP, 0.0);
    float t = uTime;
    vec2 m = vUv * uSize;
    // The water bends the picture a little, and the still picture drifts slowly.
    vec2 wob = vec2(sin(m.y * 1.3 + t * 0.9 + uSeed), cos(m.x * 1.1 - t * 0.8 + uSeed)) * 0.0035;
    vec2 drift = vec2(sin(t * 0.045 + uSeed), cos(t * 0.037 + uSeed * 1.7)) * 0.025;
    vec3 pic = texture2D(uMap, clamp((vUv - 0.5 + wob) * uFit * 0.93 + 0.5 + drift * uFit, 0.0, 1.0)).rgb * uReady;
    if (uAlive > 0.0) {
      vec2 v = clamp(vUv + wob, 0.0, 1.0);
      vec3 now = mix(texture2D(uVideo, v * uCrop.xy + uCrop.zw).rgb, texture2D(uHeld, v).rgb, uHold);
      pic = mix(pic, now, smoothstep(0.0, 1.0, uAlive));
    }
    pic = pow(clamp(pic, 0.0, 1.0), vec3(2.2));
    // Deep water at the edges of the pane, tinted by the hall's colour.
    vec3 deep = mix(vec3(0.004, 0.03, 0.05), pow(max(uGlow, 0.0), vec3(2.2)) * 0.12, 0.4);
    float edge = min(min(m.x, uSize.x - m.x), min(m.y, uSize.y - m.y));
    float clear = smoothstep(0.0, 1.8, edge);
    float lit = uLevel * mix(0.5, 0.95, max(uAlive, uHot));
    vec3 c = mix(deep, pic * lit, 0.35 + 0.65 * clear);
    // Light from above: a moving net of caustics and a few slanting rays.
    float k = caustic(m * 0.42 + uSeed * 3.0, t * 0.55);
    c += vec3(0.45, 0.8, 1.0) * k * 0.05 * (1.0 - 0.6 * uAlive);
    float ray = pow(max(0.0, sin(m.x * 0.55 + m.y * 0.32 - t * 0.25 + uSeed)), 18.0);
    c += vec3(0.5, 0.85, 1.0) * ray * 0.025 * (1.0 - uFloor);
    // The glass edge catches the light, brighter when pointed at.
    float rim = smoothstep(0.09, 0.0, edge);
    c += pow(max(uAccent, 0.0), vec3(2.2)) * rim * (0.18 + 1.1 * uHot);
    gl_FragColor = vec4(mix(under, c * uLamp, uShow), 1.0);
    #include <colorspace_fragment>
  }`

/** A pane's curved glass, with its picture the right way up for someone standing in the hall. */
function paneGeometry(p: Pane) {
  if (p.kind === 'floorL' || p.kind === 'floorR') {
    const g = new THREE.PlaneGeometry(p.size[0], p.size[1])
    g.rotateX(-Math.PI / 2)
    g.translate(p.at[0], p.at[1], p.at[2])
    return g
  }
  const na = 18
  const nz = 4
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let i = 0; i <= na; i++) {
    const s = i / na
    const a = p.a0 + (p.a1 - p.a0) * s
    for (let j = 0; j <= nz; j++) {
      const r = j / nz
      position.push(PANE_R * Math.cos(a), PANE_R * Math.sin(a), p.z0 + (p.z1 - p.z0) * r)
      // Right wall: across with the hall, up the wall. Ceiling: across the hall, up towards the visitor. Left wall: mirrored.
      if (p.kind === 'right') uv.push(r, s)
      else if (p.kind === 'top') uv.push(1 - s, r)
      else uv.push(1 - r, 1 - s)
      if (i < na && j < nz) {
        const k = i * (nz + 1) + j
        index.push(k, k + nz + 1, k + 1, k + 1, k + nz + 1, k + nz + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}

/** Pictures are shared between panes showing the same film, and sized to the device. */
function useTextures(tier: DeviceTier) {
  const store = useMemo(() => new Map<string, { tex: THREE.Texture | null; wait: ((t: THREE.Texture) => void)[] }>(), [])
  useEffect(
    () => () => {
      store.forEach((e) => e.tex?.dispose())
      store.clear()
    },
    [store],
  )
  return useMemo(() => {
    const size = (url: string, tall: boolean) => url.replace(/\/t\/p\/(w\d+|original)\//, `/t/p/${tall ? (tier === 'mobile' ? 'w342' : 'w500') : tier === 'mobile' ? 'w300' : 'w780'}/`)
    return (raw: string, tall: boolean, done: (t: THREE.Texture) => void) => {
      const url = size(raw, tall)
      let e = store.get(url)
      if (e?.tex) return done(e.tex)
      if (e) return void e.wait.push(done)
      e = { tex: null, wait: [done] }
      store.set(url, e)
      const entry = e
      new THREE.TextureLoader().setCrossOrigin('anonymous').load(url, (t) => {
        if (store.get(url) !== entry) return t.dispose()
        t.colorSpace = THREE.NoColorSpace
        t.anisotropy = 4
        entry.tex = t
        entry.wait.splice(0).forEach((f) => f(t))
      })
    }
  }, [store, tier])
}

/** What the playback picker knows of every pane showing now. */
interface Live {
  movie: Movie
  video: boolean
  spots: THREE.Vector3[]
  hover: boolean
}
const live = new Map<string, Live>()
/** When the panes started to light up, on the clock of the scene. */
const reveal = { start: null as number | null }
const MAIN = new THREE.Vector3(0, 4.6, HALL.back + 2)

/**
 * The tunnel serves both the poster gallery and the one-poster view. Whether its films can be
 * pointed at and played now, and whether the visitor is on the way out.
 */
const open = () => {
  const g = gallery.get()
  if (reveal.start === null) return false
  return g.on ? g.phase === 'done' && !g.picked : !hall.get().picked && !stage.get().leaving
}
const going = () => (gallery.get().on ? Boolean(gallery.get().picked) : Boolean(hall.get().picked) || stage.get().leaving)
/** The film on the poster in front, which plays its own preview. */
const front = () => {
  const g = gallery.get()
  if (g.on) return g.over ?? g.sel
  const h = hall.get()
  return h.films[h.at]?.id ?? null
}
const ahead = new THREE.Vector3()
const toward = new THREE.Vector3()

/** Picks which videos run: the pane pointed at or chosen first, then the ones looked at most squarely, nearest first. A film never plays twice at once. */
function usePlayback(tier: DeviceTier) {
  const camera = useThree((s) => s.camera)
  const clock = useRef(0)
  useFrame((_, dt) => {
    clock.current += dt
    if (clock.current < 0.25) return
    clock.current = 0
    const g = gallery.get()
    const most = tier === 'desktop' ? 3 : tier === 'tablet' ? 2 : 1
    camera.getWorldDirection(ahead)
    const scored: { key: string; id: string; score: number }[] = []
    if (open()) {
      for (const [key, s] of live) {
        if (!s.video) continue
        const chosen = wallPlay.focus === key && g.wall?.id === s.movie.id
        // The point of the pane looked at most squarely, and how far it is.
        let square = -1
        let far = 0
        for (const p of s.spots) {
          toward.subVectors(p, camera.position)
          const d = toward.length()
          const k = toward.dot(ahead) / d
          if (k > square) [square, far] = [k, d]
        }
        if (!s.hover && !chosen && square < 0.45) continue
        scored.push({ key, id: s.movie.id, score: s.hover || chosen ? -1 : 1 - square + far / 150 })
      }
    }
    scored.sort((a, b) => a.score - b.score)
    // The poster in focus plays its own preview.
    const playing = new Set([front()])
    wallPlay.ranks.clear()
    for (const s of scored) {
      if (wallPlay.ranks.size >= most || playing.has(s.id)) continue
      playing.add(s.id)
      wallPlay.ranks.set(s.key, s.score)
    }
  })
}

const SEEDS = new Map<string, number>()
const seedOf = (key: string) => {
  if (!SEEDS.has(key)) SEEDS.set(key, SEEDS.size * 2.399 + 0.7)
  return SEEDS.get(key)!
}

/** One pane of glass with its film behind it. */
function PaneView({ pane, movie, still, texture }: { pane: Pane; movie: Movie; still: boolean; texture: ReturnType<typeof useTextures> }) {
  const tall = tallPane(pane.kind)
  const floor = !tall && pane.kind !== 'top'
  const geometry = useMemo(() => paneGeometry(pane), [pane])
  useEffect(() => () => geometry.dispose(), [geometry])
  const { mat } = useOwn(() => ({
    mat: new THREE.ShaderMaterial({
      vertexShader: worldVertex,
      fragmentShader,
      side: THREE.DoubleSide,
      uniforms: {
        ...light,
        uMap: { value: null as THREE.Texture | null },
        uFit: { value: new THREE.Vector2(1, 1) },
        uSize: { value: new THREE.Vector2(...pane.size) },
        uVideo: { value: null as THREE.Texture | null },
        uHeld: { value: null as THREE.Texture | null },
        uCrop: { value: new THREE.Vector4(1, 1, 0, 0) },
        uAlive: { value: 0 },
        uHold: { value: 0 },
        uReel: { value: 0 },
        uShow: { value: 0 },
        uHot: { value: 0 },
        uSeed: { value: seedOf(pane.key) },
        uFloor: { value: floor ? 1 : 0 },
        uReady: { value: 0 },
        uLevel: { value: 1 },
      },
    }),
  }))

  // The still picture: the poster on the upright walls, the wide picture on the ceiling and floor.
  useEffect(() => {
    const u = mat.uniforms
    u.uReady.value = 0
    let on = true
    texture(tall ? movie.posterUrl : movie.backdropUrl || movie.posterUrl, tall, (t) => {
      if (!on) return
      const img = t.image as { width: number; height: number }
      const r = img.width / img.height / pane.ratio
      u.uFit.value.set(Math.min(1, 1 / r), Math.min(1, r))
      u.uMap.value = t
      u.uReady.value = 1
    })
    return () => {
      on = false
    }
  }, [movie, tall, pane.ratio, mat, texture])

  // The video, when the film has one of the right shape.
  const clip = tall ? (movie.clipUrl ? { url: movie.clipUrl, parts: movie.clipParts, frame: movie.clipFrame, focus: movie.clipFocus } : null) : (movie.screenClip ?? null)
  const [broken, setBroken] = useState<string | null>(null)
  const film = clip && clip.url !== broken && !still && !savesData() ? clip.url : null
  const playing = useRef<Clip | null>(null)
  useEffect(() => {
    if (!film || !clip) return
    const v = attachVideo(film, pane.ratio, mat.uniforms as unknown as VideoUniforms, { parts: clip.parts, frame: clip.frame, focus: clip.focus, sharp: 720, onFail: () => setBroken(film) })
    playing.current = v.clip
    return () => {
      playing.current = null
      v.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film, mat, pane.ratio])

  useEffect(() => {
    live.set(pane.key, { movie, video: Boolean(film), spots: pane.spots.map((p) => new THREE.Vector3(...p)), hover: false })
    return () => {
      live.delete(pane.key)
      wallPlay.ranks.delete(pane.key)
    }
  }, [pane, movie, film])

  const away = useRef(0)
  useFrame(({ clock }, dt) => {
    const u = mat.uniforms
    const g = gallery.get()
    const s = live.get(pane.key)
    const chosen = wallPlay.focus === pane.key && g.wall?.id === movie.id
    // Lights up in a wave from where the visitor stands, outwards.
    const from = reveal.start
    u.uShow.value = still ? (from === null ? 0 : 1) : from === null ? 0 : THREE.MathUtils.clamp((clock.elapsedTime - from - Math.abs(pane.bay - 2) * 0.16 - (floor ? 0.25 : 0)) / 0.9, 0, 1)
    u.uHot.value += ((s?.hover || chosen ? 1 : 0) - u.uHot.value) * Math.min(1, dt * 6)
    away.current += ((going() ? 1 : 0) - away.current) * Math.min(1, dt * 3)
    u.uLevel.value = 1 - 0.55 * away.current
    if (playing.current) playing.current.rank = wallPlay.ranks.get(pane.key) ?? Infinity
  })

  const point = (e: ThreeEvent<PointerEvent>, on: boolean) => {
    const s = live.get(pane.key)
    if (!s) return
    if (on && !open()) return
    if (on) e.stopPropagation()
    s.hover = on
    document.body.style.cursor = on ? 'pointer' : ''
  }
  return (
    <mesh
      geometry={geometry}
      material={mat}
      renderOrder={-12}
      onPointerOver={(e) => point(e, true)}
      onPointerOut={(e) => point(e, false)}
      onClick={(e) => {
        if (e.delta > 6 || !open()) return
        e.stopPropagation()
        document.body.style.cursor = ''
        // In the gallery a first click brings the film into the panel; in the one-poster view it comes onto the stage.
        if (!gallery.get().on) return gallery.acts.show(movie)
        wallPlay.focus = pane.key
        gallery.acts.openWall(movie)
      }}
    />
  )
}

/** The main screen's film can be chosen by clicking the screen. Its picture is drawn by the hall itself. */
function MainPick() {
  const feature = useGallery((s) => s.feature)
  const own = useOwn(() => ({ hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }) }))
  useEffect(() => {
    if (!feature) return
    live.set('main', { movie: feature, video: Boolean(feature.screenClip), spots: [MAIN.clone()], hover: false })
    return () => {
      live.delete('main')
      wallPlay.ranks.delete('main')
    }
  }, [feature])
  if (!feature) return null
  return (
    <mesh
      position={[0, MAIN.y, MAIN.z + 1.7]}
      material={own.hit}
      onPointerOver={(e) => {
        const m = live.get('main')
        if (gallery.get().phase !== 'done' || !m) return
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
        m.hover = true
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
        const m = live.get('main')
        if (m) m.hover = false
      }}
      onClick={(e) => {
        if (e.delta > 6 || gallery.get().phase !== 'done') return
        e.stopPropagation()
        wallPlay.focus = 'main'
        gallery.acts.openWall(feature)
      }}
    >
      <planeGeometry args={[14, 6.8]} />
    </mesh>
  )
}

/** The whole tunnel: every pane, the main screen's click, and the picker of what plays. */
export default function Aquarium({ tier, still }: { tier: DeviceTier; still: boolean }) {
  const pool = useGallery((s) => s.pool)
  const panes = useMemo(makePanes, [])
  const films = useMemo(() => fillPanes(panes, pool), [panes, pool])
  const texture = useTextures(tier)
  usePlayback(tier)
  useEffect(
    () => () => {
      reveal.start = null
      glass.uSee.value = 0
      document.body.style.cursor = ''
    },
    [],
  )
  useFrame(({ clock }) => {
    const g = gallery.get()
    // The tunnel lights up once the posters are in (or, in the one-poster view, once the visitor is in), and the floor clears with it.
    const h = hall.get()
    if (reveal.start === null && pool.length && (g.on ? g.phase === 'done' && g.films.length > 0 : h.films.length > 0 && hall.introDone)) reveal.start = clock.elapsedTime
    const from = reveal.start
    glass.uSee.value = from === null ? 0 : still ? 1 : THREE.MathUtils.clamp((clock.elapsedTime - from - 0.2) / 1.4, 0, 1)
  })
  return (
    <>
      <MainPick />
      {panes.map((p) => {
        const m = films.get(p.key)
        return m ? <PaneView key={`${p.key}:${m.id}`} pane={p} movie={m} still={still} texture={texture} /> : null
      })}
    </>
  )
}
