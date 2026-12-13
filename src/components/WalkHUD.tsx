import { useEffect, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, RotateCcw, RotateCw } from 'lucide-react'
import { getCategory, isBookable } from '../data/categories'
import { getNode } from '../navigation/graph'
import { backToOverview, enterNearby, step, turn, useAura, walkKeys } from '../store/useAuraStore'
import CategoryIcon from './CategoryIcon'
import CategoryNav from './CategoryNav'
import MiniMap from './MiniMap'

const QUARTER = Math.PI / 4

const stopWalking = () => {
  walkKeys.forward = walkKeys.turn = 0
  walkKeys.fast = false
}

/** Moves for as long as it is held down. A keyboard press, which can't be held the same way, makes one step or turn. */
function HoldButton({ label, hold, tap, children }: { label: string; hold: () => void; tap: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        hold()
      }}
      onPointerUp={stopWalking}
      onPointerCancel={stopWalking}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0) tap()
      }}
      className="grid h-12 w-12 shrink-0 touch-none select-none place-items-center rounded-full border border-ivory/25 bg-umber/80 text-ivory backdrop-blur-md transition hover:border-gold active:bg-gold active:text-umber"
    >
      {children}
    </button>
  )
}

/** Street-level controls: a map, where you are, the six shops, walking controls, and the door you are standing at. */
export default function WalkHUD() {
  const mode = useAura((s) => s.mode)
  const phase = useAura((s) => s.phase)
  const atNode = useAura((s) => s.atNode)
  const panel = useAura((s) => s.panel)
  const nearShop = useAura((s) => s.nearShop)
  const heading = useAura((s) => (s.phase === 'moving' && s.command?.cmd.type === 'enter' ? s.command.cmd.id : null))
  // The cinema's invitation takes this place while you stand before it.
  const invited = useAura((s) => s.nearCinema && s.phase === 'idle')
  const open = mode === 'walk' && phase !== 'focused'
  const keys = open && !panel
  const place = heading ? `Walking to ${getCategory(heading).shopName}` : ((atNode && getNode(atNode).label) ?? 'AURA City')
  const door = nearShop && phase === 'idle' ? getCategory(nearShop) : null

  useEffect(() => {
    if (!keys) return
    const held = new Set<string>()
    const apply = () => {
      const on = (...k: string[]) => (k.some((x) => held.has(x)) ? 1 : 0)
      walkKeys.forward = on('w', 'arrowup') - on('s', 'arrowdown')
      walkKeys.turn = on('a', 'arrowleft') - on('d', 'arrowright')
      walkKeys.fast = held.has('shift')
    }
    const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']
    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || target.closest('input, textarea, select')) return
      const key = e.key.toLowerCase()
      if (MOVES.includes(key)) {
        held.add(key)
        apply()
        if (key !== 'shift') e.preventDefault()
      } else if (key === 'e' && !e.repeat) enterNearby()
      else if (key === 'escape') backToOverview()
    }
    const onUp = (e: KeyboardEvent) => {
      held.delete(e.key.toLowerCase())
      apply()
    }
    const release = () => {
      held.clear()
      stopWalking()
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', release)
    return () => {
      release()
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', release)
    }
  }, [keys])

  return (
    <div inert={!open} className={`pointer-events-none absolute inset-0 z-30 transition-opacity duration-500 ${open ? 'opacity-100' : 'invisible opacity-0'}`}>
      {/* Map, top right under the navbar */}
      <div className="pointer-events-auto absolute right-4 top-20 h-36 w-36 overflow-hidden rounded-2xl border border-ivory/25 bg-umber/75 p-1.5 shadow-xl backdrop-blur-md sm:top-24 sm:h-52 sm:w-52 md:right-10">
        <MiniMap />
      </div>

      {/* The door you are standing at */}
      <div aria-live="polite" className="absolute inset-x-4 bottom-64 flex justify-center lg:bottom-52">
        {door && (
          <div key={door.id} className="pointer-events-auto flex w-full max-w-[30rem] animate-rise items-center gap-4 rounded-2xl border-2 bg-umber/90 p-3.5 pr-4 shadow-2xl backdrop-blur-xl" style={{ borderColor: door.glow }}>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-[#0b1226] max-sm:hidden" style={{ background: door.glow }}>
              <CategoryIcon id={door.id} className="h-7 w-7" />
            </span>
            <p className="min-w-0">
              <span className="block font-display text-lg font-bold leading-tight">{door.shopName}</span>
              <span className="text-[15px] text-ivory/85">
                {door.name}. {isBookable(door.id) ? 'Open now' : 'Coming soon, look inside'}
              </span>
            </p>
            <button type="button" onClick={enterNearby} className="ml-auto flex min-h-11 shrink-0 items-center gap-2.5 rounded-full bg-gold py-1.5 pl-2 pr-5 font-bold text-umber transition hover:bg-gold-bright">
              <kbd className="grid h-7 w-7 place-items-center rounded-lg bg-umber/90 font-display text-sm font-extrabold text-gold-bright">E</kbd>
              Enter
            </button>
          </div>
        )}
      </div>

      {/* Where you are and the shops, bottom left */}
      <div inert={invited} className={`pointer-events-auto absolute inset-x-4 bottom-[5.5rem] rounded-2xl border border-ivory/15 bg-umber/80 px-4 py-3 backdrop-blur-md sm:right-auto md:left-10 md:max-lg:bottom-24 lg:bottom-8 transition-opacity duration-300 ${invited ? 'invisible opacity-0' : ''}`}>
        <p className="font-display text-xl font-bold leading-tight text-ivory">{place}</p>
        <p className="mt-1 text-sm text-ivory/85 max-sm:hidden">W A S D or arrows to walk, Shift to hurry. Drag to look, click a street to go there.</p>
        <div className="mt-3">
          <CategoryNav />
        </div>
      </div>

      {/* Walking, bottom right */}
      <div className="pointer-events-auto absolute inset-x-4 bottom-5 flex items-center justify-end gap-2 max-sm:justify-between sm:bottom-8 sm:left-auto md:right-10">
        <HoldButton label="Turn left" hold={() => (walkKeys.turn = 1)} tap={() => turn(QUARTER)}>
          <RotateCcw className="h-5 w-5" aria-hidden="true" />
        </HoldButton>
        <HoldButton label="Walk forward" hold={() => (walkKeys.forward = 1)} tap={() => step(1)}>
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </HoldButton>
        <HoldButton label="Walk back" hold={() => (walkKeys.forward = -1)} tap={() => step(-1)}>
          <ArrowDown className="h-5 w-5" aria-hidden="true" />
        </HoldButton>
        <HoldButton label="Turn right" hold={() => (walkKeys.turn = -1)} tap={() => turn(-QUARTER)}>
          <RotateCw className="h-5 w-5" aria-hidden="true" />
        </HoldButton>
        <button
          type="button"
          onClick={backToOverview}
          className="ml-1 min-h-12 shrink-0 whitespace-nowrap rounded-full border border-gold/60 bg-umber/80 px-4 text-[15px] font-semibold text-ivory backdrop-blur-md transition hover:border-gold"
        >
          <span className="sm:hidden">Overview</span>
          <span className="max-sm:hidden">View from above</span>
        </button>
      </div>
    </div>
  )
}
