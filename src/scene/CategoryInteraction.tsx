import { useRef } from 'react'
import { Html } from '@react-three/drei'
import { type ThreeEvent } from '@react-three/fiber'
import { cityLive, useFrame } from './cityFrame'
import * as THREE from 'three'
import { FLAGSHIP, STREET_HALF, shopLocalToWorld, streetFrame, type Category } from '../data/categories'
import { CHOWK } from './world/layout'
import { auraStore, selectCategory, setHovered, useAura } from '../store/useAuraStore'

/** Pointer handlers that make a shop hoverable and clickable. Drags (looking around) don't count as clicks. */
export function useShopInteraction(category: Category) {
  return {
    // The hidden city still lies under the cinema lobby, so it must not react to clicks there.
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (cityLive.paused) return
      e.stopPropagation()
      setHovered(category.id)
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      if (auraStore.get().hovered === category.id) setHovered(null)
      document.body.style.cursor = ''
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (cityLive.paused) return
      e.stopPropagation()
      if (e.delta > 6) return
      selectCategory(category.id)
    },
  }
}

const projected = new THREE.Vector3()

/** Height of the floating sign: above the roof props, which sit on the roof at 1.3× their modelled size. */
const labelY = (c: Category) => FLAGSHIP.roof + (c.labelHeight - 5.25) * 1.3 + 0.8

/**
 * Floating name sign above a shop, with a tooltip on hover.
 * From the air every sign shows; at street level only those at a readable distance.
 * Hidden from assistive tech: the HTML category buttons are the accessible route.
 */
export function ShopLabel({ category }: { category: Category }) {
  const hovered = useAura((s) => s.hovered === category.id)
  const phase = useAura((s) => s.phase)
  const mode = useAura((s) => s.mode)
  const wrap = useRef<HTMLDivElement>(null)
  const world = useRef(new THREE.Vector3(...shopLocalToWorld(category, [0, labelY(category), 1.5])))
  const visible = phase === 'idle'

  useFrame(({ camera, size }) => {
    const el = wrap.current
    if (!el) return
    let show = visible
    if (show && mode === 'walk') {
      // Labels draw over everything, so at street level only show shops you could actually see:
      // those on the street you're standing in, or any of them from the open chowk.
      const { x, z } = camera.position
      const { dir, perp } = streetFrame(category.street)
      const along = x * dir[0] + z * dir[1]
      const lateral = x * perp[0] + z * perp[1]
      const sameStreet = Math.abs(lateral) < STREET_HALF + 1 && along > CHOWK - 4
      const inChowk = Math.hypot(x, z) < CHOWK + 1
      const d = camera.position.distanceTo(world.current)
      show = (sameStreet || inChowk) && d > 16 && d < 75
    }
    if (show && mode === 'overview' && size.height > size.width) {
      // On upright screens the headline and search fill the lower half, so keep signs out of it.
      show = projected.copy(world.current).project(camera).y > 0.02
    }
    const want = show ? '1' : '0'
    if (el.style.opacity !== want) el.style.opacity = want
  })

  return (
    <Html
      position={[0, labelY(category), 1.5]}
      center
      zIndexRange={hovered ? [30, 25] : [15, 0]}
      style={{ pointerEvents: 'none' }}
    >
      {/* Hidden on phones, where the category buttons are the way in. */}
      <div ref={wrap} aria-hidden="true" className="flex flex-col items-center opacity-0 transition-opacity duration-500 max-sm:hidden">
        <div
          className={`flex items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1 font-display text-[19px] leading-tight text-ivory transition duration-300 ${
            hovered ? 'scale-110 border-gold bg-umber/95' : 'border-ivory/25 bg-umber/85'
          }`}
        >
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: category.glow, boxShadow: `0 0 12px ${category.glow}` }}
          />
          {category.name}
        </div>
        <div
          className={`mt-2 w-60 rounded-xl border border-gold/30 bg-umber/90 px-4 py-3 text-center font-body text-[15px] leading-snug text-ivory shadow-xl transition duration-300 ${
            hovered ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'
          }`}
        >
          <span className="block font-display text-[17px] text-gold-bright">{category.shopName}</span>
          {category.blurb}
          <span className="mt-1.5 block font-semibold text-gold-bright">Click to walk in</span>
        </div>
      </div>
    </Html>
  )
}
