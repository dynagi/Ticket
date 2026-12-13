import { useEffect, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ArrowLeft } from 'lucide-react'
import { FLAGSHIP, getCategory, shopLocalToWorld } from '../../data/categories'
import { auraStore, backToOverview, enterCinema, useAura } from '../../store/useAuraStore'
import { cinemaApi } from '../../data/cinema/cinemaApi'
import { useFrame } from '../cityFrame'

/** How close to the doorway the card appears, in metres. */
const NEAR = 13

/** Invitation that floats over the cinema entrance when you walk up to it. */
export default function CinemaCard() {
  const near = useAura((s) => s.nearCinema)
  // On upright phones the walking buttons take the foot of the screen.
  const upright = useThree((s) => s.size.width < s.size.height)
  const show = useAura((s) => s.nearCinema && s.phase === 'idle' && s.mode === 'walk')
  const [films, setFilms] = useState(0)
  useEffect(() => void cinemaApi.movies().then((m) => setFilms(m.filter((x) => x.status === 'now').length)), [])
  const door = useRef(new THREE.Vector3(...shopLocalToWorld(getCategory('movies'), [0, 1.7, FLAGSHIP.front + 2])))

  useFrame(({ camera }) => {
    const s = auraStore.get()
    const isNear = s.mode === 'walk' && camera.position.distanceTo(door.current) < NEAR
    if (isNear !== s.nearCinema) auraStore.set({ nearCinema: isNear })
  })

  // Fetch the cinema while the visitor is still at the door, so stepping in is quick.
  useEffect(() => {
    if (!near) return
    void import('../../cinema/CinemaApp')
    void import('../../cinema/lobby/LobbyWorld')
  }, [near])

  return (
    <Html position={[0, upright ? 1.75 : 0.2, FLAGSHIP.front + 5]} center zIndexRange={[25, 20]} style={{ pointerEvents: 'none' }}>
      <div className={`transition duration-500 ${show ? 'opacity-100' : 'translate-y-4 opacity-0'}`} inert={!show}>
        <div
          onClick={enterCinema}
          className="cinema pointer-events-auto w-[19rem] animate-float cursor-pointer rounded-card border border-lav-2 bg-white p-4 text-center font-inter text-navy shadow-soft sm:w-[26rem] sm:p-5"
        >
          <p className="font-sora text-xl font-extrabold sm:text-2xl">Welcome to Raj Mahal Talkies</p>
          <p className="mt-1 text-sm text-muted">{films ? `${films} films now showing` : 'Films, trailers and tickets'}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                enterCinema()
              }}
              className="flex min-h-11 animate-ring items-center gap-2.5 whitespace-nowrap rounded-full bg-grape py-2 pl-2.5 pr-5 font-semibold text-white transition hover:bg-grape-dark"
            >
              <kbd className="grid h-7 w-7 place-items-center rounded-lg bg-sun font-sora text-sm font-extrabold text-navy">E</kbd>
              ENTER CINEMA
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                backToOverview()
              }}
              className="flex min-h-11 items-center gap-1.5 rounded-full border border-lav-2 bg-white px-4 font-semibold text-navy transition hover:border-grape"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>
          </div>
        </div>
      </div>
    </Html>
  )
}
