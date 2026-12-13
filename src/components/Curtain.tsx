import { useAura } from '../store/useAuraStore'

/** Light, or the dark of a cinema, filling the view while one 3D place is changed for another. */
export default function Curtain() {
  const on = useAura((s) => s.curtain)
  const dark = useAura((s) => s.curtainDark)
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[60] transition-opacity ease-out ${on ? 'opacity-100 duration-300' : 'opacity-0 duration-700'}`}
      style={{
        background: dark
          ? 'radial-gradient(circle at 50% 45%, #2a1266 0%, #160a3a 45%, #0a0420 100%)'
          : 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f4f0ff 45%, #e8e1ff 100%)',
      }}
    />
  )
}
