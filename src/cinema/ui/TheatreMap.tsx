import { Navigation } from 'lucide-react'
import { useMemo } from 'react'
import { seeded } from '../../data/cinema/random'
import type { City, Theatre } from '../../data/cinema/types'

interface Props {
  city: City
  theatres: Theatre[]
  here: { lat: number; lng: number } | null
  lit: string | null
  onLit: (id: string | null) => void
  onPick: (id: string) => void
}

const TILT = 48

/** Streets, a river and a park in a made-up pattern that is always the same for a city. */
function useStreets(id: string) {
  return useMemo(() => {
    const rand = seeded(`map:${id}`)
    const lines = Array.from({ length: 7 }, (_, i) => {
      const a = 30 + i * 57 + rand() * 18
      return { h: `M-10 ${a} Q200 ${a + (rand() - 0.5) * 70} 410 ${a + (rand() - 0.5) * 40}`, v: `M${a} -10 Q${a + (rand() - 0.5) * 70} 200 ${a + (rand() - 0.5) * 40} 410` }
    })
    const x = 40 + rand() * 90
    return { lines, river: `M${x} -20 C${x + 120} 110 ${x - 60} 230 ${x + 130} 420`, park: { x: 230 + rand() * 80, y: 60 + rand() * 200 } }
  }, [id])
}

/** Theatres on a map laid back in 3D, with numbered pins that match the list. */
export default function TheatreMap({ city, theatres, here, lit, onLit, onPick }: Props) {
  const streets = useStreets(city.id)
  const you = here ?? city
  // Fit every pin, with the city centre in the middle.
  const shrink = Math.cos((city.lat * Math.PI) / 180)
  const points = [...theatres, you].map((p) => Math.max(Math.abs(p.lat - city.lat), Math.abs(p.lng - city.lng) * shrink))
  const reach = Math.max(0.03, ...points) * 1.16
  const place = (p: { lat: number; lng: number }) => ({
    left: `${50 + (((p.lng - city.lng) * shrink) / reach) * 50}%`,
    top: `${50 - ((p.lat - city.lat) / reach) * 50}%`,
  })
  // Pins stand up from the tilted map and face the reader.
  const stand = 'absolute -translate-x-1/2 -translate-y-full origin-bottom'

  return (
    <div className="overflow-hidden rounded-[28px] bg-gradient-to-b from-lav to-lav-2 p-4">
      <h2 className="font-sora text-lg font-bold">Theatres on the map</h2>
      <div className="relative mx-auto mt-2 h-[290px] max-w-[440px] perspective-[900px] sm:h-[340px]">
        <div className="absolute inset-x-5 -top-[12%] aspect-square rounded-[34px] bg-white shadow-[0_26px_0_-6px_#cbbcfb,0_60px_50px_-20px_rgba(40,20,110,0.5)] transform-3d" style={{ transform: `rotateX(${TILT}deg)` }}>
          <svg viewBox="0 0 400 400" aria-hidden="true" className="absolute inset-0 h-full w-full rounded-[34px]">
            <rect width="400" height="400" fill="#f4f0ff" />
            <path d={streets.river} fill="none" stroke="#c9dcff" strokeWidth="26" />
            <rect x={streets.park.x} y={streets.park.y} width="84" height="62" rx="18" fill="#d5f0e0" />
            <g fill="none" stroke="#fff" strokeWidth="9">
              {streets.lines.map((l, i) => (
                <path key={i} d={`${l.h} ${l.v}`} strokeWidth={i % 3 ? 5 : 11} />
              ))}
            </g>
          </svg>
          <div className="absolute inset-0 transform-3d">
            <div className={stand} style={{ ...place(you), transform: `translate(-50%, -100%) rotateX(${-TILT}deg)` }}>
              <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-sun px-2.5 py-1 text-xs font-bold text-navy shadow-soft">
                <Navigation className="h-3 w-3 fill-current" aria-hidden="true" />
                {here ? 'You are here' : 'City centre'}
              </span>
              <span aria-hidden="true" className="mx-auto block h-3 w-1 rounded-b-full bg-sun" />
            </div>
            {theatres.map((t, i) => {
              const on = lit === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onMouseEnter={() => onLit(t.id)}
                  onMouseLeave={() => onLit(null)}
                  onFocus={() => onLit(t.id)}
                  onBlur={() => onLit(null)}
                  onClick={() => onPick(t.id)}
                  aria-label={`${i + 1}, ${t.name}, ${t.area}. Go to its showtimes`}
                  className="absolute flex h-14 w-11 origin-bottom flex-col items-center justify-end transition-transform duration-200"
                  style={{ ...place(t), transform: `translate(-50%, -100%) rotateX(${-TILT}deg) scale(${on ? 1.35 : 1})`, zIndex: on ? 5 : undefined }}
                >
                  <span className={`grid h-8 w-8 place-items-center rounded-full border-2 border-white font-sora text-sm font-bold shadow-soft ${on ? 'bg-sun text-navy' : 'bg-grape text-white'}`}>{i + 1}</span>
                  <span aria-hidden="true" className={`-mt-0.5 h-3.5 w-1 rounded-b-full ${on ? 'bg-sun' : 'bg-grape-dark'}`} />
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <p className="text-sm text-muted">A simple sketch, not exact streets. {here ? 'Distances are from where you are.' : `Distances are from the centre of ${city.name}.`}</p>
    </div>
  )
}
