import { createContext, useContext, useMemo, useRef, type ComponentType, type ReactNode } from 'react'
import { useFrame } from './cityFrame'
import * as THREE from 'three'
import { HOLOGRAM } from '../city/future'
import { FLAGSHIP, shopPose, type Category, type CategoryId } from '../data/categories'
import { useAura } from '../store/useAuraStore'
import { useMats } from './materials'
import Merged from './Merged'
import { Chhatri } from './parts'
import { dayLive } from '../store/useDayNight'
import { ShopLabel, useShopInteraction } from './CategoryInteraction'
import { makeSignTexture } from './signage'
import { archGeo, onionGeo, useCastShadows, useDisposeOnUnmount } from './utils'

interface ShopMaterials {
  trim: THREE.MeshStandardMaterial
  plaster: THREE.MeshStandardMaterial
  cloth: THREE.MeshStandardMaterial
}

const ShopContext = createContext<{ category: Category; mats: ShopMaterials } | null>(null)

/** For shop props: the category and the shop's own accent materials. */
export function useShop() {
  const s = useContext(ShopContext)
  if (!s) throw new Error('useShop must be used inside <MarketplaceBuilding>')
  return s
}

const { width: W, depth: D, front: F, roof: ROOF, floor: FLOOR } = FLAGSHIP
/** Interiors only render when the camera is this close (they can't be seen from further away). */
const INTERIOR_RANGE = 45
const FLOOR2 = 5.6
const PROP_ROOF = 5.25 // roof height the prop components were modelled for

/** Places rooftop props (modelled for a 5.25 m roof) on the flagship roof, a little larger. */
export function Roof({ children }: { children: ReactNode }) {
  return (
    <group position={[0, ROOF, -0.6]} scale={1.3}>
      <group position={[0, -PROP_ROOF, 0]}>{children}</group>
    </group>
  )
}

/** Places street-level props (modelled for a facade at z=3.4) in front of the flagship. */
export function Front({ children }: { children: ReactNode }) {
  return <group position={[0, 0, F - 3.4]}>{children}</group>
}

/** Upright beam of light over each shop. */
/** Projector cone, one metre long; each landmark stretches it up to its own hologram. */
const beamGeo = new THREE.CylinderGeometry(4.6, 0.5, 1, 28, 1, true).translate(0, 0.5, 0)
/** Where the projector stands: on the roof, or at the tip of the cinema's dome. */
const foot = (id: CategoryId) => (id === 'movies' ? 27 : ROOF)
const projector = (id: CategoryId) => {
  const [y, forward] = HOLOGRAM[id]
  const up = y - foot(id)
  const ahead = forward + 1.5
  return { rotation: [Math.atan2(ahead, up), 0, 0] as [number, number, number], scale: [1, Math.hypot(up, ahead), 1] as [number, number, number] }
}
const ignore = () => {}

const PILLARS = [-5.65, -2.1, 2.1, 5.65]
const ARCHES: [number, number][] = [
  [-3.875, 1.775],
  [0, 2.1],
  [3.875, 1.775],
]

/**
 * Two-storey flagship shop. Local space: x across the front, z towards the street, ground at y=0.
 * The ground floor is an open arcade so the shop's products can be seen from the street.
 */
export default function MarketplaceBuilding({
  category,
  interior: Interior,
  children,
}: {
  category: Category
  /** The shop's products and furniture, in local space with the shop floor at y=0. */
  interior?: ComponentType
  children?: ReactNode
}) {
  const m = useMats()
  const { city } = m
  // The cinema is a building of its own.
  const ownFront = category.id === 'movies'
  const hovered = useAura((s) => s.hovered === category.id)
  const selected = useAura((s) => s.selected === category.id)
  const inCity = useAura((s) => s.inCity)
  const overview = useAura((s) => s.mode === 'overview')
  const lift = useRef<THREE.Group>(null)
  const shell = useRef<THREE.Group>(null)
  const inside = useRef<THREE.Group>(null)
  useCastShadows(shell)
  const handlers = useShopInteraction(category)
  const pose = shopPose(category)

  const local = useMemo(() => {
    const accent = new THREE.Color(category.color)
    const trim = m.gold.clone()
    trim.emissive = accent.clone()
    trim.emissiveIntensity = 0
    // Warm plaster for the inside walls, tinted faintly with the shop colour.
    const plaster = new THREE.MeshStandardMaterial({ color: new THREE.Color('#f3dcc0').lerp(accent, 0.12), roughness: 0.95 })
    const cloth = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.85, side: THREE.DoubleSide })
    const signTex = makeSignTexture({ title: category.shopName, subtitle: `${category.name} · Book with AURA`, accent: category.color })
    const sign = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.25 })
    const floor = new THREE.MeshStandardMaterial({ color: '#f1e4d0', roughness: 0.35 })
    return { trim, plaster, cloth, sign, signTex, floor }
  }, [m, category])
  useDisposeOnUnmount(local)

  useFrame(({ camera }, dt) => {
    const k = 1 - Math.exp(-dt * 7)
    const active = hovered || selected
    if (lift.current) lift.current.position.y += ((hovered && overview && !selected ? 0.25 : 0) - lift.current.position.y) * k
    local.trim.emissiveIntensity += ((active ? 0.85 : 0) - local.trim.emissiveIntensity) * k
    local.sign.emissiveIntensity = 0.2 + dayLive.glow * 0.65
    if (inside.current) {
      const [px, , pz] = pose.position
      inside.current.visible = Math.hypot(camera.position.x - px, camera.position.z - pz) < INTERIOR_RANGE
    }
  })

  const ctx = useMemo(() => ({ category, mats: local }), [category, local])

  return (
    <group position={pose.position} rotation-y={pose.rotationY}>
      <group ref={lift} {...handlers}>
        <group ref={shell}>
          {!ownFront && (
          <Merged>
          {/* Plinth, step and polished floor */}
          <mesh position={[0, FLOOR / 2, 0]} material={m.sandstone}>
            <boxGeometry args={[W + 0.6, FLOOR, D + 0.4]} />
          </mesh>
          <mesh position={[0, FLOOR / 4, F + 0.5]} material={m.carved}>
            <boxGeometry args={[5, FLOOR / 2, 0.7]} />
          </mesh>
          <mesh position={[0, FLOOR + 0.005, 0]} rotation-x={-Math.PI / 2} material={local.floor}>
            <planeGeometry args={[W - 0.8, D - 0.8]} />
          </mesh>

          {/* Ground-floor room: back wall, side walls, ceiling, warm back panel */}
          <mesh position={[0, 3.05, -D / 2 + 0.2]} material={m.sandstone}>
            <boxGeometry args={[W, 5.1, 0.4]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (W / 2 - 0.2), 3.05, 0]} material={m.sandstone}>
              <boxGeometry args={[0.4, 5.1, D]} />
            </mesh>
          ))}
          <mesh position={[0, 5.45, 0]} material={m.carved}>
            <boxGeometry args={[W, 0.3, D]} />
          </mesh>
          <mesh position={[0, 2.85, -D / 2 + 0.41]} material={local.plaster}>
            <planeGeometry args={[W - 0.8, 5]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (W / 2 - 0.41), 2.85, 0]} rotation-y={-s * Math.PI / 2} material={local.plaster}>
              <planeGeometry args={[D - 0.8, 5]} />
            </mesh>
          ))}
          {[-3.5, 0, 3.5].map((x) => (
            <mesh key={x} position={[x, 5.05, -1]} material={m.windowGlow}>
              <sphereGeometry args={[0.18, 12, 8]} />
            </mesh>
          ))}

          {/* Arcade: four pillars and three cusped gold arches */}
          {PILLARS.map((x) => (
            <group key={x} position={[x, 0, F - 0.15]}>
              <mesh position={[0, 0.65, 0]} material={m.carved}>
                <boxGeometry args={[0.7, 0.3, 0.7]} />
              </mesh>
              <mesh position={[0, 2.1, 0]} material={m.carved}>
                <cylinderGeometry args={[0.24, 0.3, 2.8, 12]} />
              </mesh>
              <mesh position={[0, 3.55, 0]} material={m.carved}>
                <boxGeometry args={[0.7, 0.22, 0.7]} />
              </mesh>
            </group>
          ))}
          {ARCHES.map(([x, r]) => (
            <mesh key={x} position={[x, 3.5, F - 0.15]} material={local.trim}>
              <torusGeometry args={[r, 0.13, 8, 28, Math.PI]} />
            </mesh>
          ))}
          {/* Outer pillar banners in the shop colour */}
          {[-5.65, 5.65].map((x) => (
            <mesh key={x} position={[x, 2.4, F + 0.2]} material={local.cloth}>
              <planeGeometry args={[0.55, 2.3]} />
            </mesh>
          ))}

          {/* Upper storey */}
          <mesh position={[0, (FLOOR2 + ROOF) / 2, -0.2]} material={m.sandstone}>
            <boxGeometry args={[W, ROOF - FLOOR2, D - 0.4]} />
          </mesh>
          <mesh position={[0, FLOOR2 + 0.05, F + 0.35]} rotation-x={0.22} material={m.carved}>
            <boxGeometry args={[W + 0.8, 0.12, 1.1]} />
          </mesh>
              <mesh position={[0, 6.55, F - 0.38]} material={local.sign}>
                <planeGeometry args={[7.2, 1.35]} />
              </mesh>
              <mesh position={[0, 6.55, F - 0.42]} material={m.gold}>
                <boxGeometry args={[7.45, 1.6, 0.05]} />
              </mesh>
          {[-2.4, -0.8, 0.8, 2.4].map((x) => (
            <mesh key={x} position={[x, 7.55, F - 0.39]} geometry={archGeo(0.7, 1.25)} material={city.window} />
          ))}
          {[-4.7, 4.7].map((x) => (
            <group key={x} position={[x, 7.1, F - 0.1]}>
              <mesh position={[0, -0.95, 0.1]} material={m.carved}>
                <boxGeometry args={[1.9, 0.18, 0.9]} />
              </mesh>
              <mesh material={m.marble}>
                <boxGeometry args={[1.6, 1.7, 0.7]} />
              </mesh>
              <mesh position={[0, -0.2, 0.36]} geometry={archGeo(0.8, 1.1)} material={city.window} />
              <mesh position={[0, 0.85, 0]} geometry={onionGeo(0.6, 0.9)} material={m.marble} />
            </group>
          ))}
          {[FLOOR2 + 0.02, ROOF - 0.05].map((y) => (
            <mesh key={y} position={[0, y, F - 0.38]} material={local.trim}>
              <boxGeometry args={[W, 0.1, 0.06]} />
            </mesh>
          ))}

          {/* Roof, parapet and corner chhatris */}
          <mesh position={[0, ROOF - 0.12, -0.2]} material={m.carved}>
            <boxGeometry args={[W + 0.3, 0.25, D]} />
          </mesh>
          <mesh position={[0, ROOF + 0.2, F - 0.5]} material={m.carved}>
            <boxGeometry args={[W + 0.3, 0.45, 0.2]} />
          </mesh>
          <mesh position={[0, ROOF + 0.2, -D / 2 + 0.2]} material={m.carved}>
            <boxGeometry args={[W + 0.3, 0.45, 0.2]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (W / 2 + 0.05), ROOF + 0.2, -0.2]} material={m.carved}>
              <boxGeometry args={[0.2, 0.45, D]} />
            </mesh>
          ))}
          <Chhatri position={[-5.4, ROOF, F - 1.1]} scale={1.2} />
          <Chhatri position={[5.4, ROOF, F - 1.1]} scale={1.2} />

          {/* Neon along the roof edge in the shop's colour */}
          {[F - 0.36, -D / 2 + 0.06].map((z) => (
            <mesh key={z} position={[0, ROOF + 0.46, z]} material={city.shopNeon[category.id]}>
              <boxGeometry args={[W + 0.5, 0.14, 0.14]} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (W / 2 + 0.18), ROOF + 0.46, -0.15]} material={city.shopNeon[category.id]}>
              <boxGeometry args={[0.14, 0.14, D - 0.28]} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (W / 2 + 0.04), ROOF / 2 + 2.6, F - 0.3]} material={city.shopNeon[category.id]}>
              <boxGeometry args={[0.08, ROOF - 5.4, 0.08]} />
            </mesh>
          ))}
          </Merged>
          )}

          <ShopContext.Provider value={ctx}>{children}</ShopContext.Provider>
        </group>
        {Interior && (
          <group ref={inside} position-y={FLOOR}>
            <ShopContext.Provider value={ctx}>
              <Interior />
            </ShopContext.Provider>
          </group>
        )}
      </group>
      <mesh position={[0, foot(category.id), -1.5]} {...projector(category.id)} geometry={beamGeo} material={city.shopBeam[category.id]} renderOrder={2} raycast={ignore} />
      {inCity && <ShopLabel category={category} />}
    </group>
  )
}
