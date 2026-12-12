import { useEffect, useRef, type MouseEvent } from 'react'
import { BUILDINGS } from '../city/buildings'
import { AVENUE_NAMES, AVENUES, carriageX, CIRCLE, CITY, CROSS, CROSS_NAMES, DISTRICTS, LANES, LINE, PALACE_Z, PLAZA, PROMENADE, ROAD_HALF } from '../city/plan'
import { CATEGORIES, type CategoryId } from '../data/categories'
import { navLive } from '../navigation/graph'
import { openPanel, selectCategory, useAura, walkToPoint } from '../store/useAuraStore'

/** One simple picture per category, drawn in a 24-unit box. */
export const ICONS: Record<CategoryId, string> = {
  flights: 'M21 15.5v-1.8l-7.6-4.7V4.3a1.4 1.4 0 0 0-2.8 0V9L3 13.7v1.8l7.6-2.3v4.3l-2 1.5v1.4l3.4-1 3.4 1V19l-2-1.5v-4.3z',
  trains: 'M6.5 3.5h11A2.5 2.5 0 0 1 20 6v9a3 3 0 0 1-3 3l1.5 2.5h-2.2L14.8 18H9.2l-1.5 2.5H5.500L7 18a3 3 0 0 1-3-3V6a2.500 2.500 0 0 1 2.500-2.500zM6.500 6.500v4h11v-4zM8 13.300a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600zm8 0a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z',
  buses: 'M5.500 3.500h13A1.500 1.500 0 0 1 20 5v12.500h-1.500v2a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-2h-7v2a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-2H4V5a1.500 1.500 0 0 1 1.500-1.500zM6 7v5h12V7zM7.500 13.800a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400zm9 0a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400z',
  hotels: 'M3 5h2v8.500h6V8h6.500A3.500 3.500 0 0 1 21 11.500V19h-2v-3H5v3H3zM8 8.300a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  movies: 'M4 5h16v14H4zM6 7v2h2V7zm0 4v2h2v-2zm0 4v2h2v-2zm10-8v2h2V7zm0 4v2h2v-2zm0 4v2h2v-2zM10 9v6l5-3z',
  events: 'M9 4l10-1.500v12.300a2.800 2.800 0 1 1-2-2.700V6.500l-6 .9v9.400a2.800 2.800 0 1 1-2-2.700z',
}

/** Both sides of AURA Avenue, from the palace green down to the gardens. */
const AVENUE_PATHS = [1, -1].map((s) => {
  const pts: string[] = []
  for (let z = CIRCLE.z + CIRCLE.r; z <= CITY.maxZ; z += 3) pts.push(`${(s * carriageX(z)).toFixed(1)} ${z}`)
  return `M${pts.join('L')}`
})
/** Every building's outline in one path, so the map stays light. */
const BLOCKS = BUILDINGS.filter((b) => !b.far)
  .map((b) => {
    const turned = Math.abs(Math.sin(b.rotY)) > 0.5
    const w = (turned ? b.d : b.w) - 0.8
    const d = (turned ? b.w : b.d) - 0.8
    return `M${(b.x - w / 2).toFixed(1)} ${(b.z - d / 2).toFixed(1)}h${w.toFixed(1)}v${d.toFixed(1)}h${(-w).toFixed(1)}z`
  })
  .join('')

/** Half the width of ground the corner map shows, in metres. */
const REACH = 74

/** Street plan, shops, landmarks and the way being walked. Shared by the corner map and the full city map. */
export function CityPlan({ full }: { full: boolean }) {
  const route = useAura((s) => s.route)
  const halo = { stroke: 'var(--map-ground)', strokeWidth: 3.4, strokeLinejoin: 'round', paintOrder: 'stroke' } as const
  const name = (size: number, extra = {}) => ({ fontSize: size, fill: 'var(--color-ivory)', fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 600, textAnchor: 'middle' as const, ...halo, ...extra })
  return (
    <>
      <rect x={CITY.minX} y={CITY.minZ - 16} width={CITY.maxX - CITY.minX + 160} height={CITY.maxZ - CITY.minZ + 16} fill="var(--map-ground)" />
      <path d={BLOCKS} fill="var(--map-lane)" opacity="0.6" />
      {/* Roads */}
      <g stroke="var(--map-road)" fill="none">
        {AVENUES.filter((x) => x !== 0).map((x) => (
          <path key={x} d={`M${x} ${CITY.minZ}V${CITY.maxZ}`} strokeWidth={ROAD_HALF * 2} />
        ))}
        {CROSS.map((z) => (
          <path key={z} d={`M${CITY.minX} ${z}H${CITY.maxX}`} strokeWidth={ROAD_HALF * 2} />
        ))}
        {AVENUE_PATHS.map((d) => (
          <path key={d.slice(0, 12)} d={d} strokeWidth="6" />
        ))}
        <circle cx="0" cy={CIRCLE.z} r={CIRCLE.r + 3} strokeWidth="6" fill="#4f7d45" />
      </g>
      {/* Streets for walking */}
      <path d={`M${CITY.minX} 0H170`} stroke="var(--map-walk)" strokeWidth={LINE * 1.5} />
      {LANES.map((l) => (
        <path key={l.name} d={`M${l.x} ${l.from}V${l.to}`} stroke="var(--map-walk)" strokeWidth="5" />
      ))}
      <ellipse rx={PLAZA.rx} ry={PLAZA.rz} fill="var(--map-walk)" />
      <circle r="5" fill="#3EE6D2" stroke="#0d6f66" strokeWidth="1.5" />
      <rect x="-30" y={PALACE_Z - 6} width="60" height="12" rx="2" fill="#d9a441" />
      {/* The landmarks' own ground */}
      {CATEGORIES.map((c) => {
        const { half, back } = c.site
        const [x, z] = c.at
        const box = c.facing === 0 ? [x - half, z - back, half * 2, back + 5.5] : [x - 5.5, z - half, back + 5.5, half * 2]
        return <rect key={c.id} x={box[0]} y={box[1]} width={box[2]} height={box[3]} rx="3" fill={c.glow} opacity="0.32" stroke={c.glow} strokeWidth="1.2" />
      })}
      {full && <path d="M290 -118V118" stroke="var(--map-road)" strokeWidth="12" />}

      {route && (
        <path d={`M${route.map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join('L')}`} fill="none" stroke="#ffb547" strokeWidth={full ? 4 : 3.4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 6.5">
          <animate attributeName="stroke-dashoffset" from="7.5" to="0" dur="0.5s" repeatCount="indefinite" />
        </path>
      )}

      {full && (
        <>
          {Object.values(DISTRICTS).map((d) => (
            <text key={d.id} x={d.at[0]} y={d.at[1]} {...name(8.5, { fill: `color-mix(in srgb, ${d.color} 45%, var(--color-ivory))`, fontWeight: 700 })}>
              {d.name}
            </text>
          ))}
          {AVENUES.map((x, i) => (
            <text key={x} x={x} y={-96} transform={`rotate(-90 ${x} -96)`} dy="2" {...name(5.6)}>
              {AVENUE_NAMES[i]}
            </text>
          ))}
          {CROSS.map((z, j) => (
            <text key={z} x={-104} y={z + 2} {...name(5.6)}>
              {CROSS_NAMES[j]}
            </text>
          ))}
          <text x="106" y="2" {...name(5.6)}>
            {PROMENADE}
          </text>
          <text x="0" y={PALACE_Z - 10} {...name(6.5)}>
            Royal Palace
          </text>
        </>
      )}
    </>
  )
}

/** A shop's marker: its picture on a disc of its colour. */
export function ShopPin({ id, x, z, size, color }: { id: CategoryId; x: number; z: number; size: number; color: string }) {
  return (
    <g transform={`translate(${x} ${z})`}>
      <circle r={size} fill={color} stroke="#fff" strokeWidth={size * 0.16} />
      <path d={ICONS[id]} fill="#0b1226" transform={`scale(${(size * 1.16) / 24}) translate(-12 -12)`} />
    </g>
  )
}

/** The arrow that says where you are and which way you face. */
export const YouAreHere = () => (
  <>
    <path d="M0 0L-11 -24A26 26 0 0 1 11 -24Z" fill="#fff" opacity="0.22" />
    <circle r="5.2" fill="#fff" />
    <path d="M0 -4.4L3.200 3.200L0 1.600L-3.200 3.200Z" fill="#4b22d6" />
  </>
)

/**
 * Corner map: the streets around the visitor, north up, following every step. Shops out of range sit
 * on its edge. Pointer-only shortcut; the category buttons, the keys and the city map cover the same moves.
 */
export default function MiniMap() {
  const svg = useRef<SVGSVGElement>(null)
  const marker = useRef<SVGGElement>(null)
  const pins = useRef<Map<CategoryId, SVGGElement>>(new Map())

  useEffect(() => {
    let raf = 0
    const tick = () => {
      const { x, z, yaw } = navLive
      svg.current?.setAttribute('viewBox', `${(x - REACH).toFixed(1)} ${(z - REACH).toFixed(1)} ${REACH * 2} ${REACH * 2}`)
      marker.current?.setAttribute('transform', `translate(${x.toFixed(1)} ${z.toFixed(1)}) rotate(${((-yaw * 180) / Math.PI).toFixed(1)})`)
      for (const c of CATEGORIES) {
        const limit = REACH - 11
        const dx = c.at[0] - x
        const dz = c.at[1] - z
        const k = Math.min(1, limit / Math.max(Math.abs(dx), Math.abs(dz), 0.01))
        pins.current.get(c.id)?.setAttribute('transform', `translate(${(x + dx * k).toFixed(1)} ${(z + dz * k).toFixed(1)})`)
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])

  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const ctm = svg.current?.getScreenCTM()
    if (!ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    walkToPoint(p.x, p.y)
  }

  return (
    <div className="relative h-full w-full">
      <svg ref={svg} viewBox="-74 -74 148 148" onClick={onClick} aria-hidden="true" className="h-full w-full cursor-pointer rounded-[inherit] bg-[var(--map-ground)]">
        <CityPlan full={false} />
        {CATEGORIES.map((c) => (
          <g
            key={c.id}
            ref={(g) => {
              if (g) pins.current.set(c.id, g)
            }}
            onClick={(e) => {
              e.stopPropagation()
              selectCategory(c.id)
            }}
          >
            <title>{c.shopName}</title>
            <ShopPin id={c.id} x={0} z={0} size={8.6} color={c.glow} />
          </g>
        ))}
        <g ref={marker}>
          <YouAreHere />
        </g>
      </svg>
      <button
        type="button"
        onClick={() => openPanel('map')}
        aria-label="Open the city map"
        title="Open the city map"
        className="absolute bottom-1.5 right-1.5 grid h-8 w-8 place-items-center rounded-lg border border-ivory/20 bg-umber/85 text-ivory transition hover:border-gold hover:text-gold-bright"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" aria-hidden="true">
          <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
        </svg>
      </button>
    </div>
  )
}
