import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { useFrame } from './cityFrame'
import { Sky, Stars } from '@react-three/drei'
import * as THREE from 'three'
import type { DeviceTier } from '../hooks/useDeviceTier'
import { navLive } from '../navigation/graph'
import { dayLive } from '../store/useDayNight'
import { interiorLive, skyLive } from './skyColors'
import { seededRandom, useDisposeOnUnmount } from './utils'

/** Where the moon hangs: high in the south-east, so it lights the fronts the opening view looks at. */
const MOON = new THREE.Vector3(0.42, 0.72, 0.55).normalize()
const MOONLIGHT = new THREE.Color('#8fb0ff')
const SUN_NOON = new THREE.Color('#fff3e0')
const SUN_LOW = new THREE.Color('#ff9a4d')
const LIGHT_DISTANCE = 210
/** Shops are lit by their own lamps, so stepping inside after dark brings this warm light up. */
const INDOOR = { sky: new THREE.Color('#ffd9b0'), ground: new THREE.Color('#8a5c3c'), hemi: 2.1, fill: new THREE.Color('#ffc895') }

const smooth = THREE.MathUtils.smoothstep

const skyGradient = `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  vec3 gradient(float h) { return mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.65, h), 0.75)); }`

/** Soft noise that repeats without a seam, for clouds and the moon's face. */
function cloudTexture() {
  const N = 256
  const rand = seededRandom(81)
  const sum = new Float32Array(N * N)
  let total = 0
  for (let cells = 4, gain = 1; cells <= 128; cells *= 2, gain *= 0.52) {
    const grid = Float32Array.from({ length: cells * cells }, rand)
    total += gain
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x / N) * cells
        const v = (y / N) * cells
        const [i, j] = [Math.floor(u), Math.floor(v)]
        const fx = smooth(u - i, 0, 1)
        const fy = smooth(v - j, 0, 1)
        const at = (p: number, q: number) => grid[(q % cells) * cells + (p % cells)]
        sum[y * N + x] += gain * ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy)
      }
  }
  const data = new Uint8Array(N * N * 4)
  sum.forEach((v, i) => data.fill((v / total) * 255, i * 4, i * 4 + 4))
  const texture = new THREE.DataTexture(data, N, N)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/**
 * Sky dome laid over drei's <Sky>. Clear by day except for a band at the horizon that matches the
 * fog; at night it covers the daytime sky completely and carries the moon.
 */
function makeDomeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: skyLive.zenith },
      uHorizon: { value: skyLive.horizon },
      uNight: { value: 0 },
      uMoon: { value: MOON },
      uGolden: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
      uClouds: { value: cloudTexture() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      ${skyGradient}
      uniform float uNight;
      uniform float uGolden;
      uniform float uTime;
      uniform vec3 uMoon;
      uniform vec3 uSun;
      uniform sampler2D uClouds;
      varying vec3 vDir;
      float cover(vec2 p) {
        float n = texture2D(uClouds, p + uTime * vec2(0.0011, 0.0004)).r * 0.68 + texture2D(uClouds, p * 2.7 - uTime * vec2(0.0007, 0.0012)).r * 0.32;
        return smoothstep(0.5, 0.68, n);
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = gradient(d.y);
        float a = max(uNight, max(0.72, 1.0 - smoothstep(0.02, 0.3, d.y)));

        // The moon: a disc with its darker seas, in a soft halo.
        float m = dot(d, uMoon);
        vec3 side = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0)));
        vec2 face = vec2(dot(d, side), dot(d, cross(side, uMoon))) / 0.03;
        float disc = (1.0 - smoothstep(0.94, 1.0, length(face))) * step(0.0, m);
        float seas = texture2D(uClouds, face * 0.11 + 0.31).r * 0.7 + texture2D(uClouds, face * 0.4 + 0.1).r * 0.3;
        c = mix(c, vec3(1.0, 0.98, 0.9) * (0.62 + 0.75 * smoothstep(0.35, 0.62, seas)), disc * uNight);
        c += uNight * vec3(0.16, 0.2, 0.34) * (pow(max(m, 0.0), 220.0) + 0.35 * pow(max(m, 0.0), 24.0)) * (1.0 - disc);

        // Clouds drift on a flat layer overhead, and catch the sun or moon on the side that faces it.
        if (d.y > 0.015) {
          vec2 p = d.xz / (d.y + 0.14) * 0.085;
          float here = cover(p);
          vec3 light = mix(uSun, uMoon, uNight);
          float toward = cover(p + normalize(light.xz + 0.001) * 0.014);
          float lit = clamp(0.62 + (here - toward) * 0.9 - here * 0.25, 0.0, 1.0);
          vec3 day = mix(vec3(0.5, 0.58, 0.7), vec3(1.5, 1.47, 1.42), lit);
          vec3 dusk = mix(vec3(0.34, 0.24, 0.4), vec3(1.5, 0.72, 0.42), lit);
          vec3 night = mix(vec3(0.016, 0.022, 0.045), vec3(0.075, 0.095, 0.16), lit) + vec3(0.2, 0.22, 0.28) * pow(max(m, 0.0), 30.0) * lit;
          vec3 cloud = mix(mix(day, dusk, uGolden), night, uNight);
          float amount = here * smoothstep(0.015, 0.16, d.y) * 0.92;
          c = mix(c, cloud, amount);
          a = max(a, amount);
        }
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
}

/** Adds an opacity control to drei's star material, which has none. */
function addOpacity(points: THREE.Points) {
  const material = points.material as THREE.ShaderMaterial
  if (material.uniforms.uOpacity) return
  material.uniforms.uOpacity = { value: 0 }
  material.fragmentShader = material.fragmentShader
    .replace('uniform float fade;', 'uniform float fade;\nuniform float uOpacity;')
    .replace('vec4(vColor, opacity)', 'vec4(vColor, opacity * uOpacity)')
  material.needsUpdate = true
}

/**
 * Reflections for glass and metal: a tiny sky is baked into an environment map, again whenever the
 * sun has moved enough to matter.
 */
function useSkyReflections() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const bake = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: skyLive.zenith },
        uHorizon: { value: skyLive.horizon },
        uGround: { value: skyLive.hemiGround },
        uSun: { value: new THREE.Vector3() },
        uSunColor: { value: new THREE.Color() },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        ${skyGradient}
        uniform vec3 uGround;
        uniform vec3 uSun;
        uniform vec3 uSunColor;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = d.y > 0.0 ? gradient(d.y) * 1.25 : mix(uHorizon, uGround * 0.4, smoothstep(0.0, 0.25, -d.y));
          c += uSunColor * pow(max(dot(d, uSun), 0.0), 40.0);
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
    })
    const geometry = new THREE.SphereGeometry(10, 32, 16)
    const room = new THREE.Scene()
    room.add(new THREE.Mesh(geometry, material))
    return { pmrem, material, geometry, room, target: null as THREE.WebGLRenderTarget | null, altitude: Infinity, at: -1 }
  }, [gl])

  useEffect(
    () => () => {
      scene.environment = null
      bake.target?.dispose()
      bake.material.dispose()
      bake.geometry.dispose()
      bake.pmrem.dispose()
      bake.target = null
      bake.altitude = Infinity
    },
    [bake, scene],
  )

  return (time: number, sunColor: THREE.Color) => {
    if (Math.abs(dayLive.altitude - bake.altitude) < 1.5 || time - bake.at < 0.2) return
    bake.altitude = dayLive.altitude
    bake.at = time
    const { x, y, z } = dayLive.sunDir
    bake.material.uniforms.uSun.value.set(x, y, z)
    bake.material.uniforms.uSunColor.value.copy(sunColor).multiplyScalar(3.5 * smooth(dayLive.altitude, -3, 4))
    const next = bake.pmrem.fromScene(bake.room, 0, 0.1, 50, { size: 64 })
    scene.environment = next.texture
    bake.target?.dispose()
    bake.target = next
  }
}

/** Sky, fog and light for the time of day. One shadow-casting light plays the sun, then the moon. */
export default function Environment({ tier, shadows }: { tier: DeviceTier; shadows: boolean }) {
  const key = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const sky = useRef<THREE.Mesh>(null)
  const dome = useRef<THREE.Group>(null)
  const stars = useRef<THREE.Points>(null)
  const extent = useRef(0)
  const frame = useRef(0)
  const scene = useThree((s) => s.scene)
  const bakeReflections = useSkyReflections()

  const own = useMemo(
    () => ({ domeMaterial: makeDomeMaterial(), domeGeometry: new THREE.SphereGeometry(1300, 32, 24), fog: new THREE.Fog('#121B38', 160, 620) }),
    [],
  )
  useDisposeOnUnmount({ a: own.domeMaterial, b: own.domeGeometry, c: own.domeMaterial.uniforms.uClouds.value as THREE.Texture })
  useEffect(() => {
    scene.fog = own.fog
    return () => {
      scene.fog = null
    }
  }, [scene, own])

  useFrame(({ clock, camera }) => {
    const { dayFactor, altitude, golden, sunDir } = dayLive
    const night = 1 - dayFactor
    const indoor = interiorLive.inside * dayLive.glow

    // Sun fades out as it sets; the moon fades in once it has gone, so the swap is never seen.
    const light = key.current
    if (light) {
      const sunUp = smooth(altitude, -1.5, 7)
      const moonUp = smooth(-altitude, 3, 10)
      const isSun = altitude > -2.2
      const fx = navLive.focusX
      const fz = navLive.focusZ
      const dx = isSun ? sunDir.x : MOON.x
      const dz = isSun ? sunDir.z : MOON.z
      // Keep a grazing sun just high enough for shadows to land inside the city.
      const dy = isSun ? Math.max(sunDir.y, 0.16) : MOON.y
      light.position.set(fx + dx * LIGHT_DISTANCE, dy * LIGHT_DISTANCE, fz + dz * LIGHT_DISTANCE)
      light.target.position.set(fx, 0, fz)
      light.target.updateMatrixWorld()
      if (isSun) {
        light.color.copy(SUN_LOW).lerp(SUN_NOON, smooth(altitude, 2, 28))
        light.intensity = 3.1 * sunUp + golden * 1.5
      } else {
        light.color.copy(MOONLIGHT)
        light.intensity = 0.85 * moonUp
      }
      if (light.castShadow) {
        // Sharp shadows at street level, a wider box from the air. Redrawn every second or third frame.
        const want = navLive.street ? 46 : 150
        const cam = light.shadow.camera
        if (want !== extent.current) {
          extent.current = want
          cam.left = cam.bottom = -want
          cam.right = cam.top = want
          cam.updateProjectionMatrix()
        }
        light.shadow.autoUpdate = false
        light.shadow.needsUpdate = frame.current++ % (navLive.street ? 2 : 3) === 0
      }
    }

    if (fill.current) {
      fill.current.color.copy(MOONLIGHT).lerp(SUN_NOON, dayFactor).lerp(INDOOR.fill, indoor)
      fill.current.intensity = 0.2 + dayFactor * 0.35 + indoor * 0.5
    }
    if (hemi.current) {
      hemi.current.color.copy(skyLive.hemiSky).lerp(INDOOR.sky, indoor)
      hemi.current.groundColor.copy(skyLive.hemiGround).lerp(INDOOR.ground, indoor)
      hemi.current.intensity = THREE.MathUtils.lerp(1 + dayFactor * 0.25, INDOOR.hemi, indoor)
    }

    if (sky.current) {
      const u = (sky.current.material as THREE.ShaderMaterial).uniforms
      u.sunPosition.value.set(sunDir.x, sunDir.y, sunDir.z)
      u.rayleigh.value = 1.1 + golden * 1.6
      u.turbidity.value = 3 + golden * 4
      sky.current.visible = night < 0.995
    }
    const air = own.domeMaterial.uniforms
    air.uNight.value = night
    air.uGolden.value = golden
    air.uTime.value = clock.elapsedTime
    air.uSun.value.set(sunDir.x, sunDir.y, sunDir.z)
    dome.current?.position.copy(camera.position)
    if (stars.current) {
      addOpacity(stars.current)
      const o = smooth(night, 0.45, 1)
      ;(stars.current.material as THREE.ShaderMaterial).uniforms.uOpacity.value = o
      stars.current.visible = o > 0.01
    }

    own.fog.color.copy(skyLive.horizon)
    // Haze is closer at street level and thins out from the air.
    const near = navLive.street ? 90 : 240
    const far = navLive.street ? 520 : 860
    own.fog.near += (near - own.fog.near) * 0.05
    own.fog.far += (far - own.fog.far) * 0.05

    if (light) bakeReflections(clock.elapsedTime, light.color)
    scene.environmentIntensity = 0.75 + dayFactor * 0.1
  })

  return (
    <>
      <Sky ref={sky as never} distance={4500} mieCoefficient={0.004} mieDirectionalG={0.82} />
      <group ref={dome}>
        <mesh geometry={own.domeGeometry} material={own.domeMaterial} renderOrder={-3} />
        <group renderOrder={-2}>
          <Stars ref={stars as never} radius={430} depth={50} count={tier === 'desktop' ? 1800 : 700} factor={13} saturation={0} fade speed={0.6} />
        </group>
      </group>

      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={key}
        castShadow={tier === 'desktop' && shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={440}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
      />
      {/* Soft fill so fronts facing away from the sun or moon stay readable. */}
      <directionalLight ref={fill} position={[30, 22, 40]} />
    </>
  )
}
