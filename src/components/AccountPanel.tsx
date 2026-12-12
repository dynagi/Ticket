import { useState } from 'react'
import { CirclePlay, Map } from 'lucide-react'
import { readSaved, writeSaved } from '../cinema/saved'
import { auraStore, openPanel, replayIntro, useAura } from '../store/useAuraStore'
import Sheet from './Sheet'
import TimeControl from './TimeControl'

function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="group flex w-full items-center justify-between gap-4 rounded-xl py-3 text-left">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="text-sm text-ivory/75">{hint}</span>
      </span>
      <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full border border-ivory/40 bg-ivory/15 transition group-aria-checked:border-gold group-aria-checked:bg-gold">
        <span className="absolute left-1 top-[3px] h-5 w-5 rounded-full bg-ivory transition group-aria-checked:translate-x-5 group-aria-checked:bg-umber" />
      </span>
    </button>
  )
}

/** There are no accounts yet, so this says so, and gathers the choices kept in this browser. */
export default function AccountPanel() {
  return (
    <Sheet name="account" title="Account and settings" className="w-[min(30rem,calc(100vw-1.5rem))]">
      <Settings />
    </Sheet>
  )
}

function Settings() {
  const audioOn = useAura((s) => s.audioOn)
  const has3D = useAura((s) => s.has3D)
  const [simple, setSimple] = useState(() => readSaved('simple', false))
  const action = 'flex min-h-12 w-full items-center gap-3 rounded-xl border border-ivory/20 px-4 font-semibold transition hover:border-gold'
  return (
    <div className="overflow-y-auto px-5 pb-6 sm:px-7">
      <p className="rounded-2xl bg-ivory/8 px-4 py-3.5 leading-relaxed">
        Signing in and your bookings aren’t open yet. You can explore everything without an account, and your choices stay in this browser.
      </p>
      <div className="mt-5">
        <p className="mb-2 font-semibold">Time of day</p>
        <TimeControl showLabels />
      </div>
      <div className="mt-3 divide-y divide-ivory/10">
        <Switch label="City sound" hint="Voices, water and the welcome film’s music" on={audioOn} onChange={(on) => auraStore.set({ audioOn: on })} />
        <Switch
          label="Simple view in the cinema"
          hint="Plain pages instead of 3D scenes"
          on={simple}
          onChange={(on) => {
            setSimple(on)
            writeSaved('simple', on)
            auraStore.set({ simple: on })
          }}
        />
      </div>
      {has3D && (
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <button type="button" onClick={replayIntro} className={action}>
            <CirclePlay className="h-5 w-5" aria-hidden="true" />
            Watch intro
          </button>
          <button type="button" onClick={() => openPanel('map')} className={action}>
            <Map className="h-5 w-5" aria-hidden="true" />
            City map
          </button>
        </div>
      )}
    </div>
  )
}
