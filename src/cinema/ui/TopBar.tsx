import { ArrowLeft, Box, Check, EllipsisVertical, LayoutList, Store } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import AuraMark from '../../components/AuraMark'
import { auraStore, leaveForOverview, useAura } from '../../store/useAuraStore'
import { hall, useHall } from '../lobby/hall'
import { useBack } from '../nav'
import { writeSaved } from '../saved'
import { useStage } from '../world/stage'

const STEPS = ['Cinema', 'City', 'Movie', 'Theatre', 'Seats', 'Pay']

function currentStep(pathname: string) {
  if (pathname.endsWith('/seats')) return 4
  if (pathname.endsWith('/theatres')) return 3
  if (pathname.includes('/movie')) return 2
  if (pathname.startsWith('/cinema/city')) return 1
  return 0
}

const tool =
  'flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full border border-lav-2 bg-paper px-3 text-[15px] font-medium text-navy transition hover:border-grape hover:text-link'

/** Back, logo and how far through booking you are. On every cinema screen. */
export default function TopBar({ overlay = false }: { overlay?: boolean }) {
  const { pathname } = useLocation()
  const back = useBack()
  const at = currentStep(pathname)
  const has3D = useAura((s) => s.has3D)
  const simple = useAura((s) => s.simple)
  // The 3D lobby keeps the film in the middle of attention: the rest waits in its menu.
  const quiet = has3D && !simple && pathname.replace(/\/$/, '') === '/cinema'
  const ready = useHall((s) => s.open)
  const watching = useStage((s) => s.watching)
  const menu = useHall((s) => s.menu)
  const setSimple = (on: boolean) => {
    auraStore.set({ simple: on, curtain: false })
    writeSaved('simple', on)
  }

  return (
    <header className={`${overlay ? 'absolute inset-x-0 top-0 *:*:pointer-events-auto' : 'pointer-events-auto sticky top-0 border-b border-lav-2 bg-paper/90 backdrop-blur-md'} z-30 transition-opacity duration-300 ${watching ? 'opacity-0' : ''}`}>
      <div className="mx-auto flex max-w-[84rem] items-center gap-2 px-3 py-3 min-[400px]:gap-3 min-[400px]:px-4 sm:gap-5 sm:px-8">
        <button
          type="button"
          onClick={back}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-lav-2 bg-paper pl-3.5 pr-5 text-[15px] font-semibold text-navy shadow-soft transition hover:border-grape hover:text-link max-[400px]:pr-3.5"
        >
          <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="max-[400px]:sr-only">Back</span>
        </button>
        {/* The way back to the city, on every screen and at every size: Back only steps up one. */}
        <Link to="/" onClick={leaveForOverview} aria-label="Back to the city" title="Back to the city" className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-paper/90 px-3 text-navy">
          <AuraMark className="h-8 w-8 text-accent" />
          <span className="font-sora text-xl font-extrabold tracking-wide max-sm:sr-only">AURA</span>
        </Link>

        {quiet && ready && (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={menu}
            title="Films, filters, trailers and settings (M)"
            onClick={() => hall.set({ menu: true })}
            className="ml-auto flex h-11 animate-rise items-center gap-1.5 rounded-full border border-lav-2 bg-paper pl-3 pr-5 text-[15px] font-semibold text-navy shadow-soft transition hover:border-grape hover:text-link"
          >
            <EllipsisVertical className="h-5 w-5 text-accent" aria-hidden="true" />
            Menu
          </button>
        )}

        {!quiet && <>
        <Link to="/" aria-label="Back to city" className={`${tool} max-sm:px-0`}>
          <Store className="h-[18px] w-[18px] text-accent" aria-hidden="true" />
          <span className="max-xl:sr-only">Back to city</span>
        </Link>
        {has3D && (
          <button type="button" onClick={() => setSimple(!simple)} aria-label={simple ? 'Switch to 3D view' : 'Switch to simple view'} className={`${tool} max-sm:px-0`}>
            {simple ? <Box className="h-[18px] w-[18px] text-accent" aria-hidden="true" /> : <LayoutList className="h-[18px] w-[18px] text-accent" aria-hidden="true" />}
            <span className="max-xl:sr-only">{simple ? '3D view' : 'Simple view'}</span>
          </button>
        )}

        <nav aria-label="Booking progress" className="ml-auto">
          <p className="whitespace-nowrap rounded-full bg-sun px-2.5 py-2 min-[400px]:px-3 text-sm font-semibold text-night sm:px-4 lg:hidden">
            <span className="max-sm:sr-only">Step </span>{at + 1} of {STEPS.length}<span className="max-sm:sr-only">: {STEPS[at]}</span>
          </p>
          <ol className="hidden items-center gap-1.5 lg:flex">
            {STEPS.map((label, i) => {
              const done = i < at
              const now = i === at
              return (
                <li
                  key={label}
                  aria-current={now ? 'step' : undefined}
                  className={`flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${
                    now ? 'border-sun bg-sun text-night' : 'border-lav-2 bg-paper text-muted'
                  }`}
                >
                  {done ? (
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-grape text-white">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                      <span className="sr-only">Done:</span>
                    </span>
                  ) : (
                    <span aria-hidden="true">{i + 1}</span>
                  )}
                  {label}
                </li>
              )
            })}
          </ol>
        </nav>
        </>}
      </div>
    </header>
  )
}
