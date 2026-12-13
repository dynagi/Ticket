// Surface detail for roads, pavements and open ground, worked out from where each point lies in the
// city. No pictures to load, and no repeats to spot: worn tarmac, tyre bands, puddles, laid slabs.

import * as THREE from 'three'
import { AVENUES, CROSS } from '../city/plan'

const glsl = (list: number[]) => list.map((v) => v.toFixed(1))

const NOISE = /* glsl */ `
  varying vec3 vGround;
  float gHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float gNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
  }
  // A thin line at each whole number, kept the same width on screen as it recedes.
  float gLine(float v, float width, float px) { float d = abs(fract(v - 0.5) - 0.5); return 1.0 - smoothstep(width, width + px, d); }`

/** Each kind sets `tone` (multiplies the colour), `rough` and `height` from `g`, the place in metres, and `px`, metres per pixel. */
const KINDS = {
  asphalt: /* glsl */ `
    float near = 1.0 - smoothstep(0.02, 0.09, px);
    tone = 0.82 + 0.36 * gNoise(g * 0.13) * gNoise(g * 0.031 + 7.0) + 0.1 * gNoise(g * 0.9);
    float grain = gHash(floor(g * 42.0));
    tone += (grain - 0.5) * 0.2 * near;
    height = (grain * 0.0015 + gNoise(g * 16.0) * 0.003) * near;
    // Where tyres run, the surface is darker and polished.
    float lateral = 99.0;
    ${glsl(AVENUES.filter((x) => x)).map((x) => `lateral = min(lateral, abs(g.x - (${x})));`).join(' ')}
    ${glsl(CROSS).map((z) => `lateral = min(lateral, abs(g.y - (${z})));`).join(' ')}
    float tyre = 0.0;
    if (lateral < 6.0) { float l = abs(abs(lateral - 3.15) - 1.3); tyre = 1.0 - smoothstep(0.15, 0.95, abs(l - 0.72)); }
    tone *= 1.0 - 0.13 * tyre;
    rough = 0.74 - 0.14 * tyre;
    // From the air none of the rest can be made out.
    if (px < 0.22) {
    // Repairs: squares of newer tarmac with a sealed edge.
    vec2 cell = floor(g / 9.0);
    if (gHash(cell + 3.0) > 0.8) {
      vec2 q = abs(g - (cell + 0.3 + 0.4 * vec2(gHash(cell), gHash(cell + 9.0))) * 9.0) - vec2(1.1 + gHash(cell + 5.0), 0.7 + 1.1 * gHash(cell + 6.0));
      float d = max(q.x, q.y);
      tone *= mix(1.0, 0.76, 1.0 - smoothstep(-px, px, d));
      tone *= 1.0 - 0.35 * (1.0 - smoothstep(0.03, 0.05 + px, abs(d)));
    }
    // Cracks wander along the edges of slow noise.
    if (near > 0.0) {
    float crack = abs(gNoise(g * 0.55) + 0.35 * gNoise(g * 2.3) - 0.67);
    tone *= 1.0 - 0.4 * near * (1.0 - smoothstep(0.002, 0.012, crack)) * step(0.55, gNoise(g * 0.07 + 20.0));
    }
    // Standing water.
    float wet = smoothstep(0.69, 0.78, 0.75 * gNoise(g * 0.2 + 40.0) + 0.25 * gNoise(g * 0.8));
    rough = mix(rough, 0.05, wet);
    tone *= 1.0 - 0.42 * wet;
    height *= 1.0 - wet;
    }`,
  paving: /* glsl */ `
    float near = 1.0 - smoothstep(0.05, 0.22, px);
    vec2 slab = vec2(1.2, 0.6);
    vec2 t = g / slab;
    t.x += 0.5 * mod(floor(t.y), 2.0);
    vec2 id = floor(t);
    float joint = max(gLine(t.x, 0.008, px / slab.x), gLine(t.y, 0.016, px / slab.y)) * near;
    float each = gHash(id);
    tone = 0.86 + 0.16 * gNoise(g * 0.11) + (each - 0.5) * 0.2 * near + 0.09 * (gNoise(g * 5.0) - 0.5) * near;
    tone *= 1.0 - 0.42 * joint;
    // The odd stain, and slabs laid in later.
    tone *= 1.0 - 0.2 * smoothstep(0.7, 0.9, gNoise(g * 0.7 + 11.0));
    if (each > 0.965) tone *= 0.85;
    height = -0.012 * joint + gNoise(g * 22.0) * 0.0016 * near;
    rough = 0.82 + 0.12 * each;`,
  promenade: /* glsl */ `
    float near = 1.0 - smoothstep(0.05, 0.25, px);
    // Big squares set on the corner, with a dark stone band along each side and across every 8 m.
    vec2 r = vec2(g.x + g.y, g.x - g.y) / 1.7;
    float joint = max(gLine(r.x, 0.012, px / 1.2), gLine(r.y, 0.012, px / 1.2)) * near;
    vec2 id = floor(r);
    float each = gHash(id);
    float chequer = mod(id.x + id.y, 2.0);
    tone = 0.92 + 0.16 * chequer + (each - 0.5) * 0.1 * near + 0.1 * (gNoise(g * 0.2) - 0.5);
    float edge = abs(abs(g.y) - 4.2);
    float cross_ = abs(fract(g.x / 8.0) - 0.5) * 8.0;
    float band = max(1.0 - smoothstep(0.3, 0.3 + px, edge), (1.0 - smoothstep(0.22, 0.22 + px, cross_)) * step(abs(g.y), 4.2));
    tone = mix(tone, 0.56 + 0.08 * gNoise(g * 3.0), band);
    tone *= 1.0 - 0.38 * joint * (1.0 - band);
    height = -0.01 * joint * (1.0 - band);
    rough = mix(0.5 + 0.14 * each, 0.3, band);`,
  outskirts: /* glsl */ `
    // Blocks of houses, parks and empty plots, seen only from the air and through haze.
    vec2 block = floor(g / 34.0);
    vec2 inside = abs(fract(g / 34.0) - 0.5);
    float lane = smoothstep(0.43, 0.46, max(inside.x, inside.y));
    float what = gHash(block);
    tone = 0.72 + 0.5 * what + 0.35 * (gNoise(g * 0.24) - 0.5);
    tone = mix(tone, 0.62, lane);
    if (what > 0.6) tint = mix(vec3(0.62, 0.92, 0.5), vec3(1.0), lane);
    rough = 1.0;`,
} as const

export function detailGround<T extends THREE.MeshStandardMaterial>(material: T, kind: keyof typeof KINDS): T {
  material.customProgramCacheKey = () => `ground-${kind}`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 where = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          where = instanceMatrix * where;
        #endif
        vGround = (modelMatrix * where).xyz;
      }`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float gRough; float gHeight;
        {
          vec2 g = vGround.xz;
          vec2 w = fwidth(g);
          float px = max(w.x, w.y);
          float tone = 1.0; float rough = 0.9; float height = 0.0; vec3 tint = vec3(1.0);
          ${KINDS[kind]}
          diffuseColor.rgb *= tone * tint;
          gRough = rough; gHeight = height;
        }`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition); vec3 sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal); vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 slope = sign(det) * (dFdx(gHeight) * r1 + dFdy(gHeight) * r2);
          normal = normalize(abs(det) * normal - slope);
        }`,
      )
  }
  return material
}
