import { useState } from 'react'
import { CircleUserRound, Menu, X } from 'lucide-react'
import { backToOverview, closeCategory, enterWalk, openPanel, replayIntro, useAura } from '../store/useAuraStore'
import AmbientAudioToggle from './AmbientAudio'
import AuraMark from './AuraMark'
import SearchBar from './SearchBar'
import TimeControl from './TimeControl'

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const has3D = useAura((s) => s.has3D)
  const mode = useAura((s) => s.mode)
  const selected = useAura((s) => s.selected)
  const overview = () => {
    if (!has3D) closeCategory()
    else if (mode === 'walk' || selected) backToOverview()
  }
  const links = [
    { label: 'Overview', go: overview, current: mode === 'overview' },
    ...(has3D
      ? [
          { label: 'Explore', go: () => mode !== 'walk' && enterWalk(), current: mode === 'walk' },
          { label: 'City map', go: () => openPanel('map'), current: false },
          { label: 'Watch intro', go: replayIntro, current: false },
        ]
      : []),
  ]

  return (
    <header className="absolute inset-x-0 top-0 z-[35]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-umber/80 via-umber/45 to-transparent" />
      <nav aria-label="Main" className="relative flex items-center gap-3 px-4 py-4 md:px-10">
        <button type="button" onClick={overview} className="mr-auto flex items-center gap-2.5 rounded-lg" aria-label="AURA, back to the view of the whole city">
          <AuraMark className="h-9 w-9 text-gold" />
          <span className="font-display text-2xl font-extrabold leading-none tracking-[0.1em] text-ivory">AURA</span>
        </button>

        <ul className="hidden items-center rounded-full border border-ivory/15 bg-umber/70 p-1 backdrop-blur-md xl:flex">
          {links.map((l) => (
            <li key={l.label}>
              <button
                type="button"
                onClick={l.go}
                aria-current={l.current ? 'true' : undefined}
                className="min-h-9 rounded-full px-4 text-[15px] font-medium text-ivory transition hover:bg-ivory/10 aria-[current=true]:bg-ivory/15"
              >
                {l.label}
              </button>
            </li>
          ))}
        </ul>

        <div className="hidden w-56 lg:block 2xl:w-72">
          <SearchBar />
        </div>
        <div className="max-md:hidden">
          <TimeControl />
        </div>
        <AmbientAudioToggle />
        <button
          type="button"
          onClick={() => openPanel('account')}
          aria-label="Account and settings"
          title="Account and settings"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ivory/20 bg-umber/70 text-ivory backdrop-blur-md transition hover:border-gold"
        >
          <CircleUserRound className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ivory/20 bg-umber/70 text-ivory backdrop-blur-md xl:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label="Menu"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </nav>

      {menuOpen && (
        <div id="mobile-menu" className="relative mx-4 rounded-2xl border border-ivory/15 bg-umber/95 p-3 shadow-2xl backdrop-blur-md md:ml-auto md:mr-10 md:w-80 xl:hidden">
          <div className="lg:hidden">
            <SearchBar onGo={() => setMenuOpen(false)} />
          </div>
          <div className="mt-3 md:hidden">
            <TimeControl showLabels />
          </div>
          <ul className="mt-2 lg:mt-0">
            {links.map((l) => (
              <li key={l.label}>
                <button
                  type="button"
                  aria-current={l.current ? 'true' : undefined}
                  className="block w-full rounded-xl px-4 py-3 text-left font-medium text-ivory hover:bg-ivory/10 aria-[current=true]:text-gold-bright"
                  onClick={() => {
                    setMenuOpen(false)
                    l.go()
                  }}
                >
                  {l.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </header>
  )
}
