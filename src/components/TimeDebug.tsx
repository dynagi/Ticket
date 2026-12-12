import { useState } from 'react'
import { dayLive, setDebugHour, useDayNight } from '../store/useDayNight'

const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`

/** Scrubs the sky through today, 0–24 h. Only shown with ?time=debug in the URL. */
export default function TimeDebug() {
  const { phase } = useDayNight()
  const [hour, setHour] = useState(() => new Date().getHours() + new Date().getMinutes() / 60)
  return (
    <label className="absolute bottom-3 left-1/2 z-50 flex w-[min(90vw,34rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-ivory/25 bg-umber/85 px-5 py-2.5 text-sm text-ivory backdrop-blur-md">
      <span className="w-12 shrink-0 tabular-nums">{clock(hour)}</span>
      <input
        id="time-debug"
        type="range"
        min={0}
        max={24}
        step={0.05}
        value={hour}
        aria-label="Time of day"
        className="min-w-0 flex-1 accent-gold"
        onChange={(e) => {
          const h = Number(e.target.value)
          setHour(h)
          setDebugHour(h)
        }}
      />
      <span className="w-28 shrink-0 text-right tabular-nums">
        {phase}, sun {Math.round(dayLive.altitude)}°
      </span>
    </label>
  )
}
