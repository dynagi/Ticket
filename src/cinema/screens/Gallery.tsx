import gsap from 'gsap'
import { ArrowRight, ChevronLeft, ChevronRight, FastForward, Play, Star, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Movie } from '../../data/cinema/types'
import { useDeviceTier, useReducedMotion } from '../../hooks/useDeviceTier'
import { auraStore, useAura } from '../../store/useAuraStore'
import { colourOf } from '../colour'
import { FLY, gallery, galleryPlace, GAP, useGallery, type Phase } from '../lobby/gallery'
import { mood } from '../lobby/GrandHall'
import { hall, type Look } from '../lobby/hall'
import { cinemaSound } from '../lobby/sound'
import type { LobbyState } from '../lobby/useLobby'
import { featureList, lookFor, mapScreens, ZONES, type Visit } from '../lobby/zones'
import * as THREE from 'three'
import { listen, useStage } from '../world/stage'
import Trending from './Trending'

// The page over the 3D poster gallery: the welcome, the counter while the posters fly in, and the
// film in focus with its way in. The posters themselves are in ../lobby/Launch.tsx.

const SETS: { look: Look; label: string }[] = [
  { look: 'trending', label: 'Trending' },
  { look: 'now', label: 'Now showing' },
  { look: 'soon', label: 'Coming soon' },
]
const two = (n: number) => String(n).padStart(2, '0')
const hours = (min: number) => (min ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : '')
const round =
  'pointer-events-auto grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10 text-white transition hover:border-sun hover:bg-sun hover:text-navy'
const SLOW = 'aura-gallery-slow'
const WORDS = ['Welcome', 'to', 'the', 'world', 'of', 'cinema']

/** Watches the frame rate once the posters start flying; a machine that can't keep up gets the flat page instead. */
function useTooSlow(watch: boolean) {
  const [slow, setSlow] = useState(() => sessionStorage.getItem(SLOW) === '1')
  useEffect(() => {
    if (!watch || slow) return
    let raf = 0
    let last = performance.now()
    let busy = 0
    let frames = 0
    let poor = 0
    const begin = last + 1500
    const tick = (now: number) => {
      const dt = now - last
      last = now
      // A single long frame is the graphics card getting a shader ready, not a slow machine.
      if (now > begin && !document.hidden && dt < 250) {
        busy += dt
        frames++
        if (busy > 2000) {
          poor = frames / (busy / 1000) < 24 ? poor + 1 : 0
          busy = frames = 0
          if (poor >= 2) {
            sessionStorage.setItem(SLOW, '1')
            setSlow(true)
            return
          }
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [watch, slow])
  return slow
}

/** The poster gallery's page. Choosing a film opens the hall's one-poster view on it. */
export default function Gallery({ lobby, onPick, onTrailer }: { lobby: LobbyState; onPick: (m: Movie, look: Look) => void; onTrailer: (m: Movie) => void }) {
  const calm = useReducedMotion()
  const [look, setLook] = useState<Look>(galleryPlace.look)
  const films = useMemo(() => lobby.sections.find((s) => s.id === look)?.films ?? [], [lobby.sections, look])
  const key = films.length ? `${look}:${films.map((m) => m.id).join()}` : ''
  const phase = useGallery((s) => s.phase)
  const landed = useGallery((s) => s.landed)
  const sel = useGallery((s) => s.sel)
  const picked = useGallery((s) => s.picked)
  const zone = useGallery((s) => s.zone)
  const wall = useGallery((s) => s.wall)
  const feature = useGallery((s) => s.feature)
  const screens = useGallery((s) => s.screens)
  const few = useDeviceTier() === 'mobile'
  const audioOn = useAura((s) => s.audioOn)
  const slow = useTooSlow(!calm && phase === 'launch')
  const explore = useRef<HTMLButtonElement>(null)
  const label = SETS.find((s) => s.look === look)?.label ?? 'Trending'
  const at = Math.max(0, films.findIndex((m) => m.id === sel))
  const movie = films[at] as Movie | undefined

  // The gallery is in the hall while this page is up.
  useEffect(() => {
    gallery.set({ on: true, picked: null, over: null })
    Object.assign(mood, { dim: 0, tint: null })
    return () => {
      gallery.set({ on: false, picked: null, over: null, zone: null, wall: null, feature: null })
      hall.set({ over: null })
    }
  }, [])
  useEffect(() => void (slow && gallery.set({ on: false })), [slow])

  // What each trailer wall shows, and the films that take turns on the main wall.
  useEffect(() => void gallery.set({ screens: mapScreens(lobby.sections, 3) }), [lobby.sections])
  const features = useMemo(() => featureList(lobby.sections), [lobby.sections])
  useEffect(() => {
    // It starts on a film other than the poster in front, which plays its own preview.
    const front = galleryPlace.sel ?? lobby.sections.find((x) => x.id === galleryPlace.look)?.films[0]?.id
    let i = Math.max(0, features.findIndex((m) => m.id !== front))
    gallery.set({ feature: features[i] ?? null })
    if (calm || features.length < 2) return
    const t = window.setInterval(() => {
      const g = gallery.get()
      if (g.picked || document.hidden) return
      i = (i + 1) % features.length
      if (features[i].id === g.sel) i = (i + 1) % features.length
      // The panel follows the main wall if it was showing its film.
      gallery.set({ feature: features[i], ...(g.wall && g.wall.id === g.feature?.id && (!g.zone || g.zone === 'main') ? { wall: features[i] } : {}) })
    }, 28000)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [features, calm])

  useEffect(() => {
    cinemaSound.room(audioOn)
    return () => cinemaSound.room(false)
  }, [audioOn])

  // A new set of films: in it comes, with the welcome and countdown on the first visit only.
  useEffect(() => {
    if (!key) return
    const flown = galleryPlace.flown.has(key) || calm
    const keep = films.find((m) => m.id === galleryPlace.sel)?.id ?? films[0].id
    gallery.set({ films, look, key, phase: flown ? 'done' : 'intro', welcome: !flown && !hall.introDone, quick: flown, landed: 0, sel: keep, over: null, picked: null })
    hall.set({ key: `gallery:${key}`, films, look, at: films.findIndex((m) => m.id === keep), over: null, picked: null, open: false, menu: false })
    // `key` stands for the films.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, calm])

  // The show starts once the hall is drawn, but never waits for ever.
  const ready = useStage((s) => s.ready)
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (ready) return
    const t = window.setTimeout(() => setLate(true), 9000)
    return () => window.clearTimeout(t)
  }, [ready])
  useEffect(() => {
    const g = gallery.get()
    if (!(ready || late) || !key || g.key !== key || g.phase !== 'intro') return
    if (!g.welcome) {
      cinemaSound.sweep()
      return void gallery.set({ phase: 'launch' })
    }
    // Each step only follows the one before it: a skip in between ends the show for good.
    const step = (from: Phase, to: Phase) => () => void (gallery.get().phase === from && gallery.get().key === key && gallery.set({ phase: to }))
    const timers = [window.setTimeout(step('intro', 'count'), 3200), window.setTimeout(step('count', 'launch'), 3200 + 2900)]
    return () => timers.forEach(window.clearTimeout)
  }, [ready, late, key])

  // All in: remember it, and never wait for ever on a poster that won't come.
  useEffect(() => {
    if (!key || gallery.get().key !== key) return
    if (phase === 'done') {
      galleryPlace.flown.add(key)
      hall.introDone = true
      return
    }
    if (phase !== 'launch') return
    hall.introDone = true
    const t = window.setTimeout(() => gallery.set({ phase: 'done', quick: true }), (films.length * GAP + FLY + 8) * 1000)
    return () => window.clearTimeout(t)
  }, [phase, key, films.length])

  const skip = () => {
    const g = gallery.get()
    if (g.phase !== 'done') gallery.set({ phase: 'done', quick: true })
  }

  // The film in focus lights the big screen and tints the hall.
  useEffect(() => {
    if (!movie || phase !== 'done') return
    galleryPlace.sel = movie.id
    hall.set({ at })
    let live = true
    colourOf(movie.posterUrl, (c) => void (live && (mood.tint = c && new THREE.Vector3(...c))))
    return () => {
      live = false
    }
  }, [movie, at, phase])

  // Back from a film: the way in is where the visitor left it.
  useEffect(() => {
    if (phase !== 'done' || !galleryPlace.back) return
    galleryPlace.back = false
    // Back to the wall the film was chosen from, if it was.
    const z = galleryPlace.zone
    const back = features.find((m) => m.id === galleryPlace.wall)
    if (z === 'main' && back) gallery.set({ feature: back })
    const list = z ? onWall(z) : []
    if (z && list.length) gallery.set({ zone: z, wall: list.find((m) => m.id === galleryPlace.wall) ?? list[0] })
    galleryPlace.zone = null
    explore.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const choose = (next: Look) => {
    if (next === look || gallery.get().picked) return
    galleryPlace.look = next
    galleryPlace.sel = null
    setLook(next)
  }
  /** The films on a wall that is actually showing them. */
  const onWall = (z: Visit) => {
    const g = gallery.get()
    return z === 'main' ? (g.feature ? [g.feature] : []) : g.screens[z].slice(0, few ? 1 : 3)
  }
  const visit = (z: Visit | null) => {
    const g = gallery.get()
    if (g.phase !== 'done' || g.picked || z === g.zone) return
    gallery.set({ zone: z, wall: z ? (onWall(z)[0] ?? null) : null, over: null })
    cinemaSound.sweep()
  }
  const move = (by: number) => {
    const g = gallery.get()
    if (g.phase !== 'done' || g.picked || !films.length) return
    if (g.zone === 'main') {
      // At the main screen the arrows change its film.
      const j = features.findIndex((m) => m.id === g.feature?.id)
      const next = features[(j + by + features.length) % features.length]
      if (next) gallery.set({ feature: next, wall: next })
      return void cinemaSound.tick()
    }
    if (g.zone) {
      const list = onWall(g.zone)
      const j = Math.max(0, list.findIndex((m) => m.id === g.wall?.id))
      if (list.length) gallery.set({ wall: list[(j + by + list.length) % list.length] })
      return void cinemaSound.tick()
    }
    if (g.wall) return void gallery.set({ wall: null })
    const i = Math.max(0, films.findIndex((m) => m.id === g.sel))
    gallery.set({ sel: films[(i + by + films.length) % films.length].id, over: null })
    cinemaSound.tick()
  }
  const open = (m: Movie) => {
    const g = gallery.get()
    if (g.phase !== 'done' || g.picked) return
    gallery.set({ picked: m.id, sel: m.id })
    hall.set({ picked: m.id })
    galleryPlace.sel = m.id
    galleryPlace.back = true
    cinemaSound.choose()
    if (calm) return onPick(m, look)
    gsap.to(mood, { dim: 0.7, duration: 0.8, ease: 'sine.in' })
    window.setTimeout(() => onPick(m, look), 950)
  }

  // A film from a trailer wall: back to the middle of the hall first, then into the film.
  const openWall = (m: Movie) => {
    const g = gallery.get()
    if (g.phase !== 'done' || g.picked) return
    const z = ZONES.find((x) => x.id === g.zone) ?? null
    const look = lookFor(m, z, lobby.sections)
    Object.assign(galleryPlace, { zone: g.zone, wall: m.id, back: true })
    gallery.set({ picked: m.id, wall: m, zone: null })
    hall.set({ picked: m.id })
    cinemaSound.choose()
    if (calm) return onPick(m, look)
    gsap.to(mood, { dim: 0.7, duration: 0.8, ease: 'sine.in' })
    window.setTimeout(() => onPick(m, look), z ? 1500 : 950)
  }

  // What the scene asks for. A first tap on a poster or a screen on a touch screen only brings it into focus.
  const latest = useRef({ open, openWall, visit, choose, move, films })
  latest.current = { open, openWall, visit, choose, move, films }
  useEffect(() => {
    let down = { type: 'mouse', sel: null as string | null, wall: null as string | null, phase: 'done' as Phase }
    const press = (e: PointerEvent) => void (down = { type: e.pointerType, sel: gallery.get().sel, wall: gallery.get().wall?.id ?? null, phase: gallery.get().phase })
    window.addEventListener('pointerdown', press, true)
    gallery.acts.open = (id) => {
      const m = latest.current.films.find((x) => x.id === id)
      if (!m || down.phase !== 'done') return
      if (down.type === 'touch' && down.sel !== id) return void gallery.set({ sel: id })
      latest.current.open(m)
    }
    gallery.acts.openWall = (m) => {
      if (down.phase !== 'done') return
      if (down.type === 'touch' && down.wall !== m.id) return void gallery.set({ wall: m })
      latest.current.openWall(m)
    }
    gallery.acts.visit = (z) => latest.current.visit(z)
    const off = listen({ turn: (by) => latest.current.move(by) })
    return () => {
      window.removeEventListener('pointerdown', press, true)
      gallery.acts.open = () => {}
      gallery.acts.openWall = () => {}
      gallery.acts.visit = () => {}
      off()
    }
  }, [])

  // Keys: any key skips the show; then left and right move between films, up and down between sets, Enter opens.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      const el = e.target as HTMLElement
      if (el.closest?.('input, select, textarea')) return
      const g = gallery.get()
      if (g.phase !== 'done') {
        if (['Tab', 'Shift', 'Escape'].includes(e.key)) return
        e.preventDefault()
        return skip()
      }
      const l = latest.current
      const i = SETS.findIndex((s) => s.look === g.look)
      if (e.key === 'ArrowRight') l.move(1)
      else if (e.key === 'ArrowLeft') l.move(-1)
      else if (e.key === 'ArrowDown') l.choose(SETS[(i + 1) % SETS.length].look)
      else if (e.key === 'ArrowUp') l.choose(SETS[(i + SETS.length - 1) % SETS.length].look)
      else if (e.key === 'Enter' && !el.closest?.('button, a')) {
        const m = l.films.find((x) => x.id === g.sel)
        if (g.wall) l.openWall(g.wall)
        else if (m) l.open(m)
      } else return
      e.preventDefault()
    }
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest?.('[data-keep]')) return
      skip()
    }
    // Esc leaves a wall before it leaves the cinema.
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !gallery.get().zone || document.querySelector('dialog[open]')) return
      e.preventDefault()
      e.stopPropagation()
      latest.current.visit(null)
    }
    window.addEventListener('keydown', onEsc, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onEsc, true)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [])

  if (slow) return <Trending films={films} onPick={(m) => onPick(m, look)} onTrailer={onTrailer} />

  const welcome = gallery.get().welcome
  const showing = welcome && (phase === 'intro' || phase === 'count')
  const done = phase === 'done'
  const leaving = Boolean(picked)
  const count = done ? at + 1 : landed
  const shown = wall ?? movie
  const wallOf = (m: Movie) => ZONES.find((z) => screens[z.id].some((x) => x.id === m.id))
  const place = !wall ? `No. ${at + 1} in ${label}` : (!zone || zone === 'main') && wall.id === feature?.id ? 'On the main screen' : `On the ${(wallOf(wall) ?? ZONES[0]).label} wall`
  return (
    <main className="pointer-events-none absolute inset-0 flex flex-col px-3 pb-3 pt-18 text-white sm:px-8 sm:pb-5 sm:pt-21">
      <h1 className="sr-only">Welcome to the world of cinema</h1>

      {/* The welcome, while the visitor comes in and the screen counts down. */}
      <div aria-hidden="true" className={`absolute inset-x-0 top-[14%] grid justify-items-center px-6 text-center transition duration-700 short:top-[10%] ${showing ? 'opacity-100' : '-translate-y-6 opacity-0'}`}>
        <p className="max-w-5xl font-sora text-[2.1rem] font-extrabold uppercase leading-[1.05] tracking-[0.06em] [text-shadow:0_4px_44px_rgba(10,4,32,0.95)] sm:text-5xl lg:text-6xl short:text-3xl">
          {WORDS.map((w, i) => (
            <span key={w + i} className={`inline-block ${calm ? '' : 'animate-letter'}`} style={{ animationDelay: `${300 + i * 130}ms` }}>
              {w}
              {i < WORDS.length - 1 && ' '}
            </span>
          ))}
        </p>
        <span className={`mt-5 block h-[2px] w-40 origin-center bg-gradient-to-r from-transparent via-sun to-transparent ${calm ? '' : 'animate-draw'}`} style={{ animationDelay: '1200ms' }} />
        <p className={`mt-5 font-sora text-lg font-medium text-white/85 [text-shadow:0_2px_20px_rgba(10,4,32,0.95)] sm:text-2xl ${calm ? '' : 'animate-rise'}`} style={{ animationDelay: '1500ms', animationFillMode: 'both' }}>
          Every story begins with an experience.
        </p>
      </div>

      {/* Top row: which films, how many are in, and sound. */}
      <div className={`flex flex-wrap items-start justify-between gap-2 transition-opacity duration-500 sm:flex-nowrap sm:gap-3 ${leaving ? 'opacity-0' : ''}`}>
        <nav aria-label="Film sets" data-keep className={`pointer-events-auto flex gap-1 max-sm:min-w-0 max-sm:flex-1 max-sm:justify-between rounded-full border border-white/15 bg-[#120a33]/60 p-1 backdrop-blur-xl transition-opacity duration-500 ${done ? '' : 'pointer-events-none opacity-0'}`}>
          {SETS.map((s) => (
            <button
              key={s.look}
              type="button"
              aria-pressed={s.look === look}
              onClick={() => choose(s.look)}
              className={`min-h-10 whitespace-nowrap rounded-full px-2.5 text-[14px] font-semibold transition sm:px-4 sm:text-[15px] ${s.look === look ? 'bg-white text-navy' : 'text-white/80 hover:text-sun'}`}
            >
              {s.label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2 max-sm:ml-auto" data-keep>
          {!showing && (
            <div className={`pointer-events-none rounded-full ${done ? 'max-sm:hidden' : ''} border border-white/15 bg-[#120a33]/60 px-4 py-2 backdrop-blur-xl`} aria-hidden={!done}>
              <p className="font-sora text-[15px] font-semibold tabular-nums text-white/85">
                <span className="sr-only">{done ? 'Film ' : 'Arrived: '}</span>
                <span className="text-lg text-white">{two(count)}</span>
                <span aria-hidden="true"> / </span>
                <span className="sr-only"> of </span>
                {two(films.length)}
              </p>
              <span aria-hidden="true" className="mt-1.5 flex gap-[3px]">
                {films.map((m, i) => (
                  <span key={m.id} className={`h-[3px] flex-1 rounded-full transition-colors duration-300 ${(done ? i === at : i < landed) ? 'bg-sun' : 'bg-white/20'}`} />
                ))}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => auraStore.set({ audioOn: !audioOn })}
            aria-pressed={audioOn}
            aria-label="Cinema sound"
            className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-[#120a33]/60 text-white backdrop-blur-xl transition hover:border-sun hover:text-sun"
          >
            {audioOn ? <Volume2 className="h-5 w-5" aria-hidden="true" /> : <VolumeX className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* While the posters come in. */}
      {!done && (
        <button type="button" data-keep onClick={skip} className="pointer-events-auto mt-auto ml-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-[#120a33]/60 px-4 text-[15px] font-semibold backdrop-blur-xl transition hover:border-sun hover:text-sun">
          {welcome ? 'Skip intro' : 'Skip'}
          <FastForward className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      {/* The trailer walls, and the film in focus with the way in. */}
      {done && (
        <nav aria-label="Trailer walls" data-keep className={`pointer-events-auto mx-auto mt-auto mb-2 flex max-w-full gap-1 overflow-x-auto rounded-full border border-white/15 bg-[#120a33]/60 p-1 backdrop-blur-xl transition-opacity duration-300 [scrollbar-width:none] ${leaving ? 'opacity-0' : ''}`}>
          <button type="button" aria-pressed={!zone} onClick={() => visit(null)} className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition sm:text-[14px] ${!zone ? 'bg-white text-navy' : 'text-white/80 hover:text-sun'}`}>
            {zone ? 'Back to the hall' : 'Whole hall'}
          </button>
          {feature && (
            <button type="button" aria-pressed={zone === 'main'} onClick={() => visit('main')} className={`inline-flex min-h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition sm:text-[14px] ${zone === 'main' ? 'bg-white text-navy' : 'text-white/80 hover:text-sun'}`}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sun" />
              Main screen
            </button>
          )}
          {ZONES.filter((z) => screens[z.id].length).map((z) => (
            <button key={z.id} type="button" aria-pressed={zone === z.id} onClick={() => visit(z.id)} className={`inline-flex min-h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition sm:text-[14px] ${zone === z.id ? 'bg-white text-navy' : 'text-white/80 hover:text-sun'}`}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: z.frame }} />
              {z.label}
            </button>
          ))}
        </nav>
      )}
      {done && shown && (
        <section
          aria-label="Film in focus"
          data-keep
          className={`pointer-events-auto mx-auto flex w-full max-w-5xl animate-rise items-center gap-3 rounded-[28px] border border-white/15 bg-[#120a33]/72 p-3 backdrop-blur-xl transition-opacity duration-300 max-sm:items-start sm:gap-5 sm:px-5 short:items-center short:py-1.5 ${leaving ? 'opacity-0' : ''}`}
        >
          <button type="button" onClick={() => move(-1)} aria-label="Previous film" className={round}>
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-3 lg:flex-row lg:gap-6 short:flex-row">
            <div key={shown.id} className="w-full min-w-0 flex-1 animate-rise max-lg:text-center short:text-left">
              <p className="text-[13px] font-semibold text-sun">{place}</p>
              <h2 className="line-clamp-2 font-sora text-xl font-extrabold leading-tight sm:truncate sm:text-2xl short:truncate">{shown.title}</h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[14px] text-white/80 max-lg:justify-center short:justify-start">
                {shown.rating > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 fill-sun text-sun" aria-hidden="true" />
                    {shown.rating.toFixed(1)}
                  </span>
                )}
                {shown.genres.length > 0 && <span>{shown.genres.slice(0, 2).join(', ')}</span>}
                {shown.durationMin > 0 && <span>{hours(shown.durationMin)}</span>}
              </p>
            </div>
            <div className="flex shrink-0 items-center justify-center gap-2 whitespace-nowrap sm:gap-3">
              {shown.trailers.length > 0 && (
                <button type="button" onClick={() => onTrailer(shown)} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/30 px-4 font-semibold transition hover:border-sun hover:text-sun">
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Trailer
                </button>
              )}
              <button ref={explore} type="button" onClick={() => (wall ? openWall(wall) : movie && open(movie))} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-sun px-5 font-bold text-navy transition hover:bg-white sm:px-6">
                Explore movie
                <ArrowRight className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden="true" />
              </button>
            </div>
          </div>
          <button type="button" onClick={() => move(1)} aria-label="Next film" className={round}>
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* For screen readers: every film on the walls. */}
      {done && (
        <ul className="sr-only" aria-label="Films on the trailer walls">
          {ZONES.flatMap((z) =>
            onWall(z.id).map((m) => (
              <li key={`${z.id}:${m.id}`}>
                <button type="button" onFocus={() => gallery.set({ wall: m })} onClick={() => openWall(m)}>
                  {`${z.label} wall: ${m.title}. Explore movie`}
                </button>
              </li>
            )),
          )}
        </ul>
      )}
      {/* For screen readers: every film, in order. */}
      {done && (
        <ul className="sr-only" aria-label={`${label} films`}>
          {films.map((m, i) => (
            <li key={m.id}>
              <button type="button" onFocus={() => gallery.set({ sel: m.id, wall: null })} onClick={() => open(m)}>
                {`No. ${i + 1}: ${m.title}. Explore movie`}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="sr-only">
        {done && movie ? `${label}, film ${at + 1} of ${films.length}: ${movie.title}` : phase === 'launch' ? `${landed} of ${films.length} films in` : ''}
      </p>
    </main>
  )
}
