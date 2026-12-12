import { useState } from 'react'
import AuraMark from './AuraMark'
import AmbientAudioToggle from './AmbientAudio'
import TimeControl from './TimeControl'

const LINKS = ['Home', 'Explore', 'My Bookings', 'About']

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="absolute inset-x-0 top-0 z-[35]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-umber/80 via-umber/45 to-transparent" />
      <nav aria-label="Main" className="relative flex items-center justify-between gap-4 px-5 py-4 md:px-10">
        <a href="#" className="flex items-center gap-2.5 rounded-lg" aria-label="AURA home">
          <AuraMark className="h-9 w-9 text-gold" />
          <span className="font-display text-[26px] leading-none tracking-[0.08em] text-ivory">AURA</span>
        </a>

        <ul className="hidden items-center gap-1 rounded-full border border-ivory/10 bg-umber/65 px-2 py-1 backdrop-blur-md lg:flex">
          {LINKS.map((label, i) => (
            <li key={label}>
              <a
                href="#"
                aria-current={i === 0 ? 'page' : undefined}
                className="block rounded-full px-4 py-1.5 text-[15px] text-ivory/85 transition hover:text-ivory aria-[current=page]:bg-ivory/10 aria-[current=page]:text-gold-bright"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <div className="max-sm:hidden">
            <TimeControl />
          </div>
          <AmbientAudioToggle />
          <a href="#" className="hidden rounded-full px-3 py-2 text-[15px] text-ivory transition hover:text-ivory sm:block">
            Log in
          </a>
          <a
            href="#"
            className="rounded-full bg-gold px-4 py-2 text-[15px] font-semibold text-umber transition hover:bg-gold-bright"
          >
            Sign up
          </a>
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border border-ivory/20 bg-umber/60 text-ivory lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label="Menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" /> : <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />}
            </svg>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <ul id="mobile-menu" className="relative mx-4 rounded-2xl border border-ivory/10 bg-umber/95 p-2 backdrop-blur-md lg:hidden">
          <li className="px-2 py-2 sm:hidden">
            <TimeControl showLabels />
          </li>
          {[...LINKS, 'Log in'].map((label) => (
            <li key={label}>
              <a href="#" className="block rounded-xl px-4 py-3 text-ivory/90 hover:bg-ivory/5" onClick={() => setMenuOpen(false)}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </header>
  )
}
