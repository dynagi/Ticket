import { useEffect, useRef, type ReactNode } from 'react'

/** Frosted panel that floats over a 3D scene. */
export const glass = 'rounded-[28px] border border-white bg-white/88 text-navy shadow-soft backdrop-blur-xl'

export const RoundButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="pointer-events-auto grid h-12 w-12 shrink-0 place-items-center rounded-full border border-lav-2 bg-paper text-navy shadow-soft transition hover:border-grape hover:bg-grape hover:text-white [&>svg]:h-6 [&>svg]:w-6"
  >
    {children}
  </button>
)

/** Left and right arrow keys turn the scene, unless a field or pop-up is using them. */
export function useArrowKeys(turn: (by: number) => void) {
  const latest = useRef(turn)
  latest.current = turn
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      if (document.querySelector('dialog[open]') || (e.target as HTMLElement).closest?.('input, select, textarea')) return
      latest.current(e.key === 'ArrowRight' ? 1 : -1)
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Data credit for screens without room for the footer. */
export const Credit = ({ real }: { real: boolean }) => (
  <p className="pointer-events-auto text-center text-xs text-navy">
    {real ? (
      <>
        Film data and images from{' '}
        <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" className="-mx-1 -my-2 inline-block px-1 py-2 font-semibold underline underline-offset-2">
          TMDB
        </a>
        . This product uses the TMDB API but is not endorsed or certified by TMDB.
      </>
    ) : (
      'Films, theatres and showtimes are demo data.'
    )}
  </p>
)
