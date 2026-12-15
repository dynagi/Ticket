import { useRef, type MouseEvent } from 'react'
import { CITY } from '../city/plan'
import { CATEGORIES, isBookable, type CategoryId } from '../data/categories'
import { navLive } from '../navigation/graph'
import { openPanel, selectCategory, useAura, walkToPoint } from '../store/useAuraStore'
import CategoryIcon from './CategoryIcon'
import { CityPlan, ShopPin, YouAreHere } from './MiniMap'
import Sheet from './Sheet'

/** The whole city from the palace to the gardens, and a list of its shops. */
export default function CityMap() {
  return (
    <Sheet name="map" title="City map" className="w-[min(76rem,calc(100vw-1.5rem))]">
      <Contents />
    </Sheet>
  )
}

const VIEW = { x: CITY.minX - 4, y: CITY.minZ - 20, w: 488, h: CITY.maxZ - CITY.minZ + 28 }

function Contents() {
  const svg = useRef<SVGSVGElement>(null)
  const walking = useAura((s) => s.mode === 'walk')
  const go = (id: CategoryId) => {
    openPanel(null)
    selectCategory(id)
  }
  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const ctm = svg.current?.getScreenCTM()
    if (!ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    openPanel(null)
    walkToPoint(p.x, p.y)
  }
  return (
    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-3 pb-4 sm:px-7 sm:pb-7 lg:grid lg:grid-cols-[1fr_17rem]">
      {/* Pointer shortcut; the list beside it does the same for everyone. Below lg the two stack in a
          column, so the map keeps its full height and the list scrolls under it. */}
      <svg
        ref={svg}
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
        onClick={onClick}
        aria-hidden="true"
        // Sized by its own shape, so on a short screen the list below never slides up over it.
        style={{ aspectRatio: `${VIEW.w} / ${VIEW.h}` }}
        className="h-auto max-h-[74dvh] w-full shrink-0 cursor-pointer rounded-2xl bg-[var(--map-ground)]"
      >
        <CityPlan full />
        {CATEGORIES.map((c) => (
          <g
            key={c.id}
            onClick={(e) => {
              e.stopPropagation()
              go(c.id)
            }}
          >
            <ShopPin id={c.id} x={c.at[0]} z={c.at[1]} size={9} color={c.glow} />
            <text
              x={c.at[0]}
              y={c.at[1] + 18}
              fontSize="7.5"
              fontWeight="700"
              textAnchor="middle"
              fill="var(--color-ivory)"
              fontFamily="Inter, system-ui, sans-serif"
              style={{ stroke: 'var(--map-ground)', strokeWidth: 3.4, strokeLinejoin: 'round', paintOrder: 'stroke' }}
            >
              {c.short}
            </text>
          </g>
        ))}
        {walking && (
          <g transform={`translate(${navLive.x} ${navLive.z}) rotate(${(-navLive.yaw * 180) / Math.PI}) scale(1.5)`}>
            <YouAreHere />
          </g>
        )}
      </svg>
      <div>
        <p className="text-[15px] text-ivory/85">Choose a shop, or any street on the map, to walk there.</p>
        <ul className="mt-3 grid gap-2 max-lg:sm:grid-cols-2">
          {CATEGORIES.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => go(c.id)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-ivory/15 px-3 text-left transition hover:border-gold">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#0b1226]" style={{ background: c.glow }}>
                  <CategoryIcon id={c.id} className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold leading-tight">{c.shopName}</span>
                  <span className="text-[13px] text-ivory/75">
                    {c.short}, {isBookable(c.id) ? 'open now' : 'coming soon'}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
