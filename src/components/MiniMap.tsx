import { useEffect, useRef, type MouseEvent } from 'react'
import { CATEGORIES, STREET_HALF, STREETS, shopPose, type StreetId } from '../data/categories'
import { navLive, nearestNode, RING_LANE } from '../navigation/graph'
import { selectCategory, walkTo } from '../store/useAuraStore'

const WALL = 92
const SHORT: Record<StreetId, string> = { north: 'Royal St', east: 'Travel St', south: 'Gate St', west: 'Show St' }

/**
 * Corner map of the bazaar: streets, lanes, the six ticket shops and a live "you are here" arrow.
 * Click a shop to walk into it, or anywhere on the streets to walk there.
 * Pointer-only shortcut; the category buttons and arrow keys cover the same moves for keyboards.
 */
export default function MiniMap() {
  const svg = useRef<SVGSVGElement>(null)
  const marker = useRef<SVGGElement>(null)

  useEffect(() => {
    let raf = 0
    const tick = () => {
      marker.current?.setAttribute(
        'transform',
        `translate(${navLive.x.toFixed(1)} ${navLive.z.toFixed(1)}) rotate(${((-navLive.yaw * 180) / Math.PI).toFixed(1)})`,
      )
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])

  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const el = svg.current
    const ctm = el?.getScreenCTM()
    if (!el || !ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    walkTo(nearestNode(p.x, p.y).id)
  }

  return (
    <svg
      ref={svg}
      viewBox="-100 -100 200 200"
      onClick={onClick}
      aria-hidden="true"
      className="h-full w-full cursor-pointer"
    >
      <rect x={-WALL} y={-WALL} width={WALL * 2} height={WALL * 2} rx="4" fill="var(--map-ground)" stroke="var(--color-gold)" strokeOpacity="0.5" strokeWidth="2.5" />
      {/* Ring lanes and main streets */}
      <rect x={-RING_LANE} y={-RING_LANE} width={RING_LANE * 2} height={RING_LANE * 2} fill="none" stroke="var(--map-lane)" strokeWidth="4" />
      {(Object.keys(STREETS) as StreetId[]).map((s) => {
        const { dir, length } = STREETS[s]
        return (
          <line key={s} x1="0" y1="0" x2={dir[0] * length} y2={dir[1] * length} stroke="var(--map-road)" strokeWidth={STREET_HALF * 2} strokeLinecap="round" />
        )
      })}
      <circle r="14" fill="var(--map-road)" />
      <circle r="4" fill="#3EE6D2" stroke="#0d6f66" />
      <rect x="-30" y="-91" width="60" height="13" rx="2" fill="#d9a441" opacity="0.9" />
      {(Object.keys(STREETS) as StreetId[]).map((s) => {
        const { dir } = STREETS[s]
        const vertical = dir[0] === 0
        return (
          <text
            key={s}
            x={dir[0] * 66 + (vertical ? 9 : 0)}
            y={dir[1] * 66 + (vertical ? 0 : -8)}
            fontSize="8.5"
            fill="var(--color-ivory)"
            stroke="var(--map-ground)"
            strokeWidth="3.5"
            strokeLinejoin="round"
            paintOrder="stroke"
            fontFamily="Mukta, sans-serif"
            textAnchor={vertical ? 'start' : 'middle'}
          >
            {SHORT[s]}
          </text>
        )
      })}
      {CATEGORIES.map((c) => {
        const [x, , z] = shopPose(c).position
        return (
          <circle
            key={c.id}
            cx={x}
            cy={z}
            r="6.5"
            fill={c.glow}
            stroke="var(--color-ivory)"
            strokeWidth="1.8"
            onClick={(e) => {
              e.stopPropagation()
              selectCategory(c.id)
            }}
          >
            <title>{c.shopName}</title>
          </circle>
        )
      })}
      <g ref={marker}>
        <circle r="8" fill="var(--color-ivory)" opacity="0.25" />
        <path d="M0 -8 L5.5 5 L0 2.5 L-5.5 5 Z" fill="var(--color-ivory)" stroke="var(--color-umber)" strokeWidth="1.2" />
      </g>
    </svg>
  )
}
