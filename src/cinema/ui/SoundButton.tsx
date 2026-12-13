import { Volume2, VolumeX } from 'lucide-react'
import { auraStore, useAura } from '../../store/useAuraStore'

/** Sound is off until the visitor asks for it. The same switch as the city's. */
export default function SoundButton({ className }: { className: string }) {
  const on = useAura((s) => s.audioOn)
  const Icon = on ? Volume2 : VolumeX
  return (
    <button type="button" aria-pressed={on} aria-label={on ? 'Turn cinema sound off' : 'Turn cinema sound on'} onClick={() => auraStore.set({ audioOn: !on })} className={className}>
      <Icon className="h-5 w-5 text-grape" aria-hidden="true" />
      <span className="max-xl:sr-only">{on ? 'Sound on' : 'Sound off'}</span>
    </button>
  )
}
