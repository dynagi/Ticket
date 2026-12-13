import * as THREE from 'three'

// The shaders that light the cinema's front. Each paints its own light, so the entrance adds no lamps to the city.

const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`
const localVertex = /* glsl */ `
  varying vec3 vP; varying vec3 vEye; varying vec2 vUv;
  void main() { vP = position; vUv = uv; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

/** Tall glass with lit floors behind it: the rooms are worked out from the angle you look at, so they have real depth. */
export const makeGlass = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uDay: { value: 0 } },
    vertexShader: localVertex,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower, uDay; varying vec3 vP, vEye;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 rd = normalize(vP - vEye);
        vec3 room = vec3(3.52, 4.2, 5.5);
        vec2 q = vec2(vP.x + room.x * 0.5, vP.y - 4.6) / room.xy;
        vec2 id = floor(q);
        vec3 p = vec3((fract(q) - 0.5) * room.xy, 0.0);
        vec3 d = vec3(rd.xy, -abs(rd.z));
        vec3 t = vec3((sign(d.xy) * room.xy * 0.5 - p.xy) / d.xy, room.z / -d.z);
        float k = min(min(t.x, t.y), t.z);
        vec3 h = p + d * k;
        float deep = -h.z / room.z;
        float seed = hash(id);
        vec3 tint = mix(vec3(0.34, 0.12, 0.95), vec3(0.95, 0.16, 0.5), smoothstep(0.35, 0.75, seed));
        tint = mix(tint, vec3(1.0, 0.56, 0.16), step(0.8, seed));
        vec3 c;
        if (k == t.z) {
          // Back wall: a soft glow with an arched niche of light.
          vec2 w = h.xy / room.xy;
          float arch = smoothstep(0.02, -0.02, length(vec2(w.x * 1.7, max(0.0, w.y - 0.05) * 1.5)) - 0.4) * step(-0.46, w.y);
          c = tint * (0.16 + 0.5 * arch) + vec3(1.0, 0.8, 0.5) * arch * 0.22;
        } else if (k == t.y && d.y > 0.0) {
          // Ceiling, with two lines of lamps.
          float lamp = smoothstep(0.07, 0.03, abs(abs(h.x) - room.x * 0.24));
          c = tint * 0.1 + vec3(1.0, 0.82, 0.55) * lamp * 1.7;
        } else if (k == t.y) c = tint * 0.1 * (1.2 - deep);
        else c = tint * 0.14 * (1.1 - deep * 0.6) + tint * smoothstep(0.06, 0.0, abs(h.y - 0.9)) * 0.5;
        c *= (0.75 + 0.25 * sin(uTime * 0.6 + seed * 30.0)) * uPower;
        // Gold glazing bars and the edge of each floor.
        vec2 e = (0.5 - abs(fract(q) - 0.5)) * room.xy;
        vec2 fw = fwidth(q) * room.xy;
        float bar = max(smoothstep(0.045 + fw.x, 0.045, e.x), smoothstep(0.11 + fw.y, 0.11, e.y));
        c = mix(c, vec3(0.5, 0.31, 0.08) * (0.35 + 0.5 * uPower), bar);
        // The sky in the glass, more of it the flatter you look.
        float fresnel = pow(1.0 - abs(rd.z), 3.0);
        vec3 sky = mix(vec3(0.05, 0.04, 0.16), vec3(0.3, 0.5, 0.95), uDay) * (0.5 + 0.5 * smoothstep(-0.2, 0.8, rd.y));
        c = mix(c, sky, clamp(0.06 + uDay * 0.2 + fresnel * 0.6, 0.0, 0.8));
        // A slow gleam across the whole front.
        c += vec3(0.9, 0.8, 1.0) * smoothstep(0.5, 0.0, abs(vP.x + vP.y * 0.45 - mod(uTime * 5.0, 64.0) + 18.0)) * 0.12;
        gl_FragColor = vec4(c, 1.0);
        ${OUT}
      }`,
  })

/** The passage behind the doors: rings of light running away from you to the glow of the hall. */
export const makePassage = (long: number) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uTime: { value: 0 }, uPower: { value: 1 } },
    vertexShader: localVertex,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower; varying vec3 vP;
      void main() {
        float z = ${(long / 2).toFixed(2)} - vP.z;
        vec3 violet = vec3(0.3, 0.09, 1.0);
        vec3 gold = vec3(1.0, 0.62, 0.2);
        vec3 c;
        if (z > ${(long - 0.01).toFixed(2)}) {
          // The far end: the hall's light through a pointed arch.
          float arch = length(vec2(vP.x * 0.62, max(0.0, vP.y + 0.2) * 0.62));
          c = mix(vec3(1.0, 0.86, 0.62), violet, smoothstep(0.05, 1.25, arch)) * 1.35;
        } else {
          bool ground = vP.y < -2.05;
          float ring = fract(z / 1.35);
          float lamp = smoothstep(0.07, 0.03, abs(ring - 0.5));
          float run = 0.35 + 1.5 * smoothstep(0.6, 1.0, sin(z * 0.75 - uTime * 3.2));
          c = mix(vec3(0.03, 0.01, 0.1), violet * 0.12, z / ${long.toFixed(1)});
          c += mix(violet, gold, smoothstep(0.35, 0.65, sin(z * 0.9) * 0.5 + 0.5)) * lamp * run * (ground ? 0.3 : 1.15);
          if (ground) {
            c += gold * smoothstep(0.07, 0.02, abs(abs(vP.x) - 1.15)) * 0.9;
            c = mix(c, vec3(0.32, 0.03, 0.1), smoothstep(1.1, 1.05, abs(vP.x)) * 0.6);
          }
        }
        gl_FragColor = vec4(c * uPower, 1.0);
        ${OUT}
      }`,
  })

/** A strip of light with a pulse running along it. */
export const makeChase = (color: string, { count = 3, pace = 0.45, base = 0.5, peak = 2.2, along = 'x' }: { count?: number; pace?: number; base?: number; peak?: number; along?: 'x' | 'y' } = {}) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
      varying float vAt;
      void main() {
        vec4 p = vec4(position, 1.0);
        float off = 0.0;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          off = instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05;
        #endif
        vAt = uv.${along} * ${count.toFixed(1)} + off;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower; uniform vec3 uColor; varying float vAt;
      void main() {
        float s = fract(vAt - uTime * (${pace.toFixed(3)}));
        gl_FragColor = vec4(uColor * (${base.toFixed(2)} + ${peak.toFixed(2)} * smoothstep(0.55, 1.0, s) * smoothstep(1.0, 0.97, s)) * uPower, 1.0);
        ${OUT}
      }`,
  })

/** Carpet with gold borders and arrows of light that run to the doors. `uv.y` is 1 at the doors. */
export const makeCarpet = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uCall: { value: 0 } },
    vertexShader: localVertex,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower, uCall; varying vec2 vUv;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        vec3 c = vec3(0.3, 0.012, 0.07) * (0.9 + 0.1 * sin(vUv.y * 190.0)) * (0.5 + 0.35 * uPower);
        float v = fract(vUv.y * 6.0 + x * 0.35 - uTime * 0.7);
        c += vec3(1.0, 0.6, 0.2) * smoothstep(0.0, 0.1, v) * smoothstep(0.34, 0.2, v) * smoothstep(0.62, 0.5, x) * (0.08 + uCall * 0.75);
        c = mix(c, vec3(1.0, 0.58, 0.16) * (0.6 + uPower * 0.7 + uCall), smoothstep(0.9, 0.92, x));
        gl_FragColor = vec4(c, 1.0);
        ${OUT}
      }`,
  })

/** The stone of the great arch: pale, with gold inlay in its corners, lit from its foot. */
export function drawGateway(c: CanvasRenderingContext2D, w: number, h: number) {
  const g = c.createLinearGradient(0, h, 0, 0)
  g.addColorStop(0, '#ffd08a')
  g.addColorStop(0.34, '#f3d9c4')
  g.addColorStop(1, '#b79adf')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  // Two framing lines.
  c.strokeStyle = '#c98a1f'
  for (const [inset, wide] of [[10, 7], [26, 2.5]] as const) {
    c.lineWidth = wide
    c.strokeRect(inset, inset, w - inset * 2, h + 60)
  }
  // Vines curling through both corners above the arch, and a flower in each.
  c.lineCap = 'round'
  for (const s of [-1, 1]) {
    c.save()
    c.translate(w / 2, 0)
    c.scale(s, 1)
    const [cx, cy] = [w * 0.36, h * 0.115]
    c.lineWidth = 3.5
    for (let i = 0; i < 8; i++) {
      c.save()
      c.translate(cx, cy)
      c.rotate((i / 8) * Math.PI * 2)
      c.beginPath()
      c.ellipse(0, -30, 11, 26, 0, 0, Math.PI * 2)
      c.stroke()
      c.restore()
    }
    c.beginPath()
    c.arc(cx, cy, 66, 0, Math.PI * 2)
    c.stroke()
    for (const [x, y, r, from] of [[w * 0.21, h * 0.07, 34, 0], [w * 0.13, h * 0.055, 22, 2], [w * 0.43, h * 0.235, 26, 1], [w * 0.445, h * 0.32, 18, 3], [w * 0.452, h * 0.39, 14, 4]] as const) {
      c.beginPath()
      for (let a = 0; a < 9; a += 0.15) c.lineTo(x + Math.cos(a + from) * r * (1 - a / 10), y + Math.sin(a + from) * r * (1 - a / 10))
      c.stroke()
    }
    c.restore()
  }
}

/** The name over the doors. */
export function drawName(c: CanvasRenderingContext2D, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#2a0f66')
  g.addColorStop(1, '#14063a')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = `800 ${h * 0.6}px Sora, system-ui, sans-serif`
  c.shadowColor = '#ff7a3d'
  c.shadowBlur = 34
  c.fillStyle = '#ffd98a'
  c.fillText('RAJ MAHAL TALKIES', w / 2, h * 0.54, w - 130)
  c.shadowBlur = 0
  c.fillStyle = '#fff3d6'
  c.fillText('RAJ MAHAL TALKIES', w / 2, h * 0.54, w - 130)
}
