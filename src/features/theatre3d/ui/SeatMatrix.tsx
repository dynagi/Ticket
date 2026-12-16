import { useRef, type KeyboardEvent } from 'react'
import { useRuntime } from '../context'
import { seatNear } from '../lib/buildSeats'

const BOOKED = '#4a4758'
const YOU = '#ffc83d'

/**
 * The whole hall as a small map, screen at the top. Click a seat to move to it. One seat at a
 * time takes Tab focus; the arrow keys move between seats.
 */
export default function SeatMatrix({ selected }: { selected: number }) {
  const { director } = useRuntime()
  const { hall, layout } = director
  const box = useRef<HTMLDivElement>(null)

  const pick = (i: number) => {
    const s = hall.seats[i]
    if (s.booked) director.store.toast(`${s.id} is already booked`)
    else if (i !== selected) director.goSeat(i)
  }

  const onKey = (e: KeyboardEvent) => {
    const at = Number((e.target as HTMLElement).dataset.i)
    const s = hall.seats[at]
    if (!s) return
    let next: number | undefined
    if (e.key === 'ArrowLeft' && at > hall.rows[s.row].first) next = at - 1
    else if (e.key === 'ArrowRight' && at < hall.rows[s.row].last) next = at + 1
    else if (e.key === 'ArrowUp') next = seatNear(hall, s.row - 1, s.x)?.index
    else if (e.key === 'ArrowDown') next = seatNear(hall, s.row + 1, s.x)?.index
    else return
    e.preventDefault()
    e.stopPropagation()
    if (next !== undefined) box.current?.querySelector<HTMLButtonElement>(`[data-i="${next}"]`)?.focus()
  }

  return (
    <div className="t3-mx" ref={box} onKeyDown={onKey} data-own-keys="">
      <div className="scr" />
      <div className="sl">Screen this way</div>
      {hall.rows.map((r) => {
        const cells = []
        for (let i = r.first; i <= r.last; i++) {
          const q = hall.seats[i]
          if (i > r.first && hall.seats[i - 1].block !== q.block) cells.push(<i key={`g${i}`} className="gap" />)
          const bg = i === selected ? YOU : q.booked ? BOOKED : layout.tiers[q.tier].colour
          cells.push(
            <button
              key={i}
              type="button"
              data-i={i}
              tabIndex={i === selected ? 0 : -1}
              title={`${q.id}${q.booked ? ' booked' : ''}`}
              aria-label={`${q.id}, ${layout.tiers[q.tier].name}${i === selected ? ', your seat' : q.booked ? ', booked' : ', free'}`}
              aria-disabled={q.booked}
              onClick={() => pick(i)}
              style={{ width: q.tier === 'recliner' ? 17 : 9, background: bg }}
            />,
          )
        }
        return (
          <div className="t3-mr" key={r.letter}>
            <span aria-hidden="true">{r.letter}</span>
            {cells}
            <span aria-hidden="true">{r.letter}</span>
          </div>
        )
      })}
    </div>
  )
}
