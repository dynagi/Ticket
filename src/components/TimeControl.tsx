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
  {
    mode: 'sunset',
    label: 'Sunset',
    hint: 'Show the city at sunset',
    icon: (
      <>
        <path d="M7 16a5 5 0 0 1 10 0M3 16h18M7 20h10" />
        <path d="M12 4v4m0 0l-2.200-2.200M12 8l2.200-2.200M4.500 9.500L6 11M19.500 9.500L18 11" />
      </>
    ),
  },
  { mode: 'night', label: 'Night', hint: 'Show the city by night', icon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" /> },
]

/** Auto follows the visitor's clock; Day, Sunset and Night hold the sky still. The choice is remembered. */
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
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm max-sm:gap-1 max-sm:px-2 max-sm:text-[13px] text-ivory/80 transition hover:text-ivory aria-pressed:bg-ivory/15 aria-pressed:text-ivory"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {o.icon}
          </svg>
          <span className={showLabels ? '' : 'sr-only'}>{o.label}</span>
        </button>
      ))}
    </div>
  )
}
