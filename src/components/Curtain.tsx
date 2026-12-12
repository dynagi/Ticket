import { useAura } from '../store/useAuraStore'

/** Bright flash while walking through the cinema doorway; hides the change from city to lobby. */
export default function Curtain() {
  const on = useAura((s) => s.curtain)
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[60] transition-opacity ease-out ${on ? 'opacity-100 duration-300' : 'opacity-0 duration-700'}`}
      style={{ background: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f4f0ff 45%, #e8e1ff 100%)' }}
    />
  )
}
