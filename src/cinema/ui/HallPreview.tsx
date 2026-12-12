import type { Theatre } from '../../data/cinema/types'

const ROWS = [0, 1, 2, 3, 4]

/** A small model of the hall: glowing screen, raked rows. Turns slowly while its card is hovered (`group/hall`). */
export default function HallPreview({ theatre, posterUrl }: { theatre: Theatre; posterUrl: string }) {
  const big = theatre.formats.includes('IMAX 3D')
  const seat = theatre.amenities.includes('Recliner seats') ? '#ffc83d' : '#8f6bff'
  return (
    <div aria-hidden="true" className="relative h-32 w-full shrink-0 overflow-hidden rounded-[20px] bg-gradient-to-b from-[#231a5c] to-navy perspective-[420px] sm:h-36 sm:w-44">
      <div className="absolute inset-0 -rotate-x-[16deg] transform-3d">
        <div className="absolute inset-0 rotate-y-[-20deg] transform-3d group-hover/hall:motion-safe:animate-hall">
          <div className="absolute left-1/2 top-[84%] h-44 w-40 -translate-x-1/2 -translate-y-1/2 rotate-x-90 bg-[radial-gradient(closest-side,#6b52d8,transparent)]" />
          <div
            className={`absolute left-1/2 overflow-hidden rounded-[4px] bg-white shadow-[0_0_34px_6px_rgba(190,170,255,0.75)] ${big ? 'top-[8%] -ml-[68px] h-[68px] w-[136px]' : 'top-[18%] -ml-[54px] h-[50px] w-[108px]'}`}
            style={{ transform: 'translateZ(-70px)' }}
          >
            <img src={posterUrl} alt="" loading="lazy" className="h-full w-full object-cover object-[50%_42%] opacity-90" />
          </div>
          {ROWS.map((r) => (
            <div
              key={r}
              className="absolute left-1/2 top-[70%] -ml-[56px] h-[13px] w-[112px]"
              style={{
                transform: `translateZ(${-18 + r * 21}px) translateY(${-r * 4 + 6}px)`,
                background: `repeating-linear-gradient(90deg, ${seat} 0 11px, transparent 11px 14px)`,
                borderRadius: 4,
                filter: `brightness(${0.62 + r * 0.095})`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
