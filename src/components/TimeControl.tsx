import type { ReactNode } from 'react'
import { useDayNight, type TimeMode } from '../store/useDayNight'

const OPTIONS: { mode: TimeMode; label: string; hint: string; icon: ReactNode }[] = [
  {
    mode: 'auto',
    label: 'Auto',
    hint: 'Follow the real time of day',
    icon: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 7.5V12l3 2" />
      </>
    ),
  },
  {
    mode: 'day',
    label: 'Day',
    hint: 'Show the city by day',
    icon: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" />
      </>
    ),
  },
  { mode: 'night', label: 'Night', hint: 'Show the city by night', icon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" /> },
]

/** Auto follows the visitor's clock; Day and Night hold the sky still. The choice is remembered. */
export default function TimeControl({ showLabels = false }: { showLabels?: boolean }) {
  const { mode, setMode } = useDayNight()
  return (
    <div role="group" aria-label="Time of day" className="flex items-center rounded-full border border-ivory/20 bg-umber/60 p-0.5 backdrop-blur-md">
      {OPTIONS.map((o) => (
        <button
          key={o.mode}
          type="button"
          title={o.hint}
          aria-pressed={mode === o.mode}
          onClick={() => setMode(o.mode)}
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm text-ivory/80 transition hover:text-ivory aria-pressed:bg-ivory/15 aria-pressed:text-ivory"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {o.icon}
          </svg>
          <span className={showLabels ? '' : 'sr-only xl:not-sr-only'}>{o.label}</span>
        </button>
      ))}
    </div>
  )
}
