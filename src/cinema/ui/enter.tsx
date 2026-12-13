import { gsap } from 'gsap'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from '../../hooks/useDeviceTier'

/**
 * Plays a section's entrance once, when it scrolls into view. `build` fills a paused timeline that says where
 * things start from; with reduced motion it never runs, so everything is simply there.
 */
export function useEnter(ref: RefObject<HTMLElement | null>, build: (t: gsap.core.Timeline, root: HTMLElement) => void) {
  const calm = useReducedMotion()
  const latest = useRef(build)
  latest.current = build
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || calm) return
    const t = gsap.timeline({ paused: true })
    const scope = gsap.context(() => latest.current(t, root), root)
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        seen.disconnect()
        t.play()
      },
      { rootMargin: '0px 0px -18% 0px' },
    )
    seen.observe(root)
    return () => {
      seen.disconnect()
      t.kill()
      scope.revert()
    }
  }, [ref, calm])
}

/** Adds a number counting up to its value, in the element that already shows it. */
export function countUp(t: gsap.core.Timeline, el: Element | null | undefined, to: number, at: gsap.Position) {
  if (!el) return
  const n = { v: 0 }
  t.to(n, { v: to, duration: 1.1, ease: 'power3.out', onUpdate: () => void (el.textContent = n.v.toFixed(1)) }, at)
}

/** Words as separate pieces that can be moved, still read out and wrapped as one line. */
export const Words = ({ children, mask = false }: { children: string; mask?: boolean }) =>
  children.split(' ').map((w, i) => (
    <span key={i}>
      {i > 0 && ' '}
      <span className={mask ? '-mb-[0.18em] inline-block overflow-hidden pb-[0.18em] align-bottom' : 'contents'}>
        <span data-word className="inline-block">
          {w}
        </span>
      </span>
    </span>
  ))
