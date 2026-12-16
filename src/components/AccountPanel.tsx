
import { useState } from 'react'
import { CirclePlay, Map, LogIn, UserPlus, LogOut, LayoutDashboard } from 'lucide-react'
import { useNavigate } from 'react-router'
import { readSaved, writeSaved } from '../cinema/saved'
import { auraStore, openPanel, replayIntro, useAura } from '../store/useAuraStore'
import { useAuth } from '../auth/AuthContext'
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

  const { user, logout, loading } = useAuth()
  const navigate = useNavigate()

  const action = 'flex min-h-12 w-full items-center gap-3 rounded-xl border border-ivory/20 px-4 font-semibold transition hover:border-gold'

  return (
    <div className="overflow-y-auto px-5 pb-6 sm:px-7">

      {/* Authentication section */}
      <div className="rounded-2xl border border-ivory/15 bg-ivory/5 p-4">
        {loading ? (
          <p className="text-sm text-ivory/75">Checking your account...</p>
        ) : user ? (
          <>
            <p className="text-sm text-ivory/60">Signed in as</p>
            <p className="mt-1 text-lg font-bold text-gold">{user.name}</p>
            <p className="text-sm text-ivory/75">{user.email}</p>

            <div className="mt-4 grid gap-2">
              {user.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className={action}
                >
                  <LayoutDashboard className="h-5 w-5" />
                  Admin Dashboard
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  logout()
                  navigate('/')
                }}
                className={action}
              >
                <LogOut className="h-5 w-5" />
                Logout
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="font-semibold">Welcome to AURA</p>
            <p className="mt-1 text-sm leading-relaxed text-ivory/75">
              Sign in to your account or create one to get started.
            </p>

            <div className="mt-4 grid gap-2">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className={action}
              >
                <LogIn className="h-5 w-5" />
                Login
              </button>

              <button
                type="button"
                onClick={() => navigate('/signup')}
                className={action}
              >
                <UserPlus className="h-5 w-5" />
                Create Account
              </button>
            </div>
          </>
        )}
      </div>

      {/* Existing AURA settings */}
      <div className="mt-5">
        <p className="mb-2 font-semibold">Time of day</p>
        <TimeControl showLabels />
      </div>

      <div className="mt-3 divide-y divide-ivory/10">
        <Switch
          label="City sound"
          hint="Voices, water and the welcome film’s music"
          on={audioOn}
          onChange={(on) => auraStore.set({ audioOn: on })}
        />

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
