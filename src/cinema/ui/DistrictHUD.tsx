// What you see while walking the theatre district: a minimap of the real layout with a pin for
// every cinema, a prompt when you reach a cinema's doors, and a pad for walking on a touch screen.

import { Footprints, Navigation } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Theatre } from '../../data/cinema/types'
import { SIZE } from '../../city/theatreCity'
import { stage, useStage } from '../world/stage'
import { useWalker, walker } from '../world/walker'

/** The district from above: streets, cinemas and where you are standing. */
export function MiniDistrict({ theatres, onPick }: { theatres: Theatre[]; onPick: (id: string) => void }) {
  const plan = useWalker((s) => s.plan)
  const x = useWalker((s) => s.x)
  const z = useWalker((s) => s.z)
  const angle = useWalker((s) => s.angle)
  const picked = useStage((s) => s.theatre)
  const lit = useStage((s) => s.lit)
  if (!plan) return null
  const order = new Map(theatres.map((t, i) => [t.id, i + 1]))
  const name = new Map(theatres.map((t) => [t.id, t.name]))
  const to = (v: number) => ((v + SIZE) / (SIZE * 2)) * 100

  return (
    <div className="rounded-[20px] bg-navy/90 p-2.5 shadow-soft">
      <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label="Map of the theatre district">
        <rect x="0" y="0" width="100" height="100" rx="5" fill="#2a2060" />
        <g stroke="#4b3f8f" strokeWidth="1.1">
          {plan.roads.map((r, i) =>
            r.axis === 'h' ? (
              <line key={i} x1={to(r.from)} y1={to(r.at)} x2={to(r.to)} y2={to(r.at)} />
            ) : (
              <line key={i} x1={to(r.at)} y1={to(r.from)} x2={to(r.at)} y2={to(r.to)} />
            ),
          )}
        </g>
        {plan.theatres.map((p) => {
          const n = order.get(p.id)
          if (!n) return null
          const warm = picked === p.id || lit === p.id
          return (
            <g key={p.id} className="cursor-pointer" onClick={() => onPick(p.id)} onMouseEnter={() => stage.set({ lit: p.id })} onMouseLeave={() => stage.set({ lit: null })}>
              <title>{name.get(p.id)}</title>
              <circle cx={to(p.x)} cy={to(p.z)} r="4.2" fill={warm ? '#ffc83d' : '#6c3bff'} stroke="#fff" strokeWidth="0.8" />
              <text x={to(p.x)} y={to(p.z) + 1.6} textAnchor="middle" fontSize="4.6" fontWeight="700" fill={warm ? '#151a3d' : '#fff'}>
                {n}
              </text>
            </g>
          )
        })}
        {/* Where you are, and which way you are looking. */}
        <g transform={`translate(${to(x)} ${to(z)}) rotate(${(-angle * 180) / Math.PI})`}>
          <path d="M0 -5 L3.4 3.4 L0 1.6 L-3.4 3.4 Z" fill="#3EE6D2" stroke="#083" strokeWidth="0.4" />
        </g>
      </svg>
    </div>
  )
}

/** Tells you which cinema you have reached, and takes you in. */
export function Doorstep({ theatres, onEnter }: { theatres: Theatre[]; onEnter: (id: string) => void }) {
  const near = useStage((s) => s.near)
  const theatre = theatres.find((t) => t.id === near)
  const latest = useRef(onEnter)
  latest.current = onEnter
  useEffect(() => {
    if (!near) return
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.key !== 'Enter' || e.defaultPrevented || (el && (el.tagName === 'INPUT' || el.tagName === 'BUTTON' || el.tagName === 'SELECT'))) return
      e.preventDefault()
      latest.current(near)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [near])
  if (!theatre) return null
  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-28 flex justify-center px-4 lg:bottom-10">
      <button
        type="button"
        onClick={() => onEnter(theatre.id)}
        className="flex max-w-full items-center gap-3 rounded-full bg-sun px-5 py-3 font-sora font-bold text-navy shadow-[0_14px_30px_-10px_rgba(0,0,0,0.6)]"
      >
        <Footprints className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="truncate">You’re at {theatre.name}</span>
        <span className="hidden shrink-0 rounded-full bg-navy/15 px-2 py-0.5 text-sm sm:inline">Enter ↵</span>
      </button>
    </div>
  )
}

/** A thumb pad for walking, for screens without a keyboard. */
export function WalkPad() {
  const knob = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => () => walker.set({ pad: { x: 0, y: 0 }, turn: 0 }), [])

  const move = (e: React.PointerEvent) => {
    const box = area.current?.getBoundingClientRect()
    if (!box) return
    const dx = (e.clientX - (box.left + box.width / 2)) / (box.width / 2)
    const dy = (e.clientY - (box.top + box.height / 2)) / (box.height / 2)
    const clamp = (v: number) => Math.max(-1, Math.min(1, v))
    // Sideways on the pad turns, rather than stepping sideways: easier with one thumb.
    walker.set({ pad: { x: 0, y: clamp(-dy) }, turn: clamp(dx) })
    if (knob.current) knob.current.style.transform = `translate(${clamp(dx) * 26}px, ${clamp(dy) * 26}px)`
  }
  const stop = () => {
    walker.set({ pad: { x: 0, y: 0 }, turn: 0 })
    if (knob.current) knob.current.style.transform = 'translate(0,0)'
  }

  return (
    <div
      ref={area}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
      onPointerUp={stop}
      onPointerCancel={stop}
      aria-hidden="true"
      className="pointer-events-auto grid h-28 w-28 touch-none place-items-center rounded-full border-2 border-white/40 bg-navy/40 backdrop-blur-sm lg:hidden"
    >
      <div ref={knob} className="grid h-12 w-12 place-items-center rounded-full bg-white/85 text-navy transition-transform duration-75">
        <Navigation className="h-5 w-5" aria-hidden="true" />
      </div>
    </div>
  )
}
