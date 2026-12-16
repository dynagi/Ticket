import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { useRuntime } from '../context'
import { useTheatre } from '../store/theatreStore'

/** The line of help at the bottom, and the short notes that pop up and fade. */
export function Hint() {
  const hint = useTheatre((s) => s.hint)
  const toast = useTheatre((s) => s.toast)
  const [shown, setShown] = useState<number | null>(null)
  useEffect(() => {
    if (!toast) return
    setShown(toast.id)
    const t = window.setTimeout(() => setShown(null), 2600)
    return () => window.clearTimeout(t)
  }, [toast])
  return (
    <>
      {hint && (
        <div className="t3-hint" role="status">
          {hint}
        </div>
      )}
      <div className={`t3-toast ${toast && shown === toast.id ? 'on' : ''}`} role="status" aria-live="polite">
        {toast?.text}
      </div>
    </>
  )
}

/** The note that follows the pointer over a seat; filled in by the director, not by React. */
export function SeatTip() {
  const { director } = useRuntime()
  return (
    <div
      className="t3-tip"
      hidden
      aria-hidden="true"
      ref={(el) => {
        director.tip = el
        return () => {
          director.tip = null
        }
      }}
    />
  )
}

/** The loading screen, while the engine and the hall are made. */
export function Loader({ name, ready }: { name: string; ready: boolean }) {
  const { progress, active } = useProgress()
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!ready) return
    const t = window.setTimeout(() => setGone(true), 600)
    return () => window.clearTimeout(t)
  }, [ready])
  if (gone) return null
  const pct = ready ? 100 : active ? Math.max(30, progress) : 60
  return (
    <div className={`t3-load ${ready ? 'gone' : ''}`} role="status">
      <div>
        <b>Opening {name}…</b>
        <div className="t3-bar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <small>{ready ? 'Ready' : 'Building the hall'}</small>
      </div>
    </div>
  )
}
