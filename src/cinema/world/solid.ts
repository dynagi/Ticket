import * as THREE from 'three'
import { tone } from './parts'

/**
 * Paint for buildings: a colour that runs from bottom to top with soft shading from one side.
 * Works on single and instanced meshes; `windows` (0 to 1) adds lit panes on the walls.
 */
export function makeSolid(bottom: string, top: string, { tall = 4, windows = 0, lit = '#ffd978', alpha = 1 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: alpha < 1,
    uniforms: { uLow: { value: tone(bottom) }, uTop: { value: tone(top) }, uTall: { value: tall }, uWin: { value: windows }, uLit: { value: tone(lit) }, uAlpha: { value: alpha }, uGlow: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN, vL; varying float vSeed;
      void main() {
        mat4 m = modelMatrix;
        vSeed = 0.0;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
          vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 43758.5);
        #endif
        vec4 w = m * vec4(position, 1.0);
        // Metres along the walls, whatever the building's own scale.
        vec3 s = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
        vL = position * s;
        vL.y = w.y;
        vN = normalize(mat3(m) * (normal / (s * s)));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vL; varying float vSeed;
      uniform vec3 uLow, uTop, uLit; uniform float uTall, uWin, uAlpha, uGlow;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 c = mix(uLow, uTop, smoothstep(0.0, uTall, vL.y));
        float light = 0.5 + 0.5 * dot(n, normalize(vec3(0.5, 0.75, 0.6)));
        c *= 0.72 + light * 0.36;
        if (uWin > 0.0 && abs(n.y) < 0.5) {
          vec2 q = vec2(abs(n.x) > 0.5 ? vL.z : vL.x, vL.y) * 5.5;
          vec2 f = fract(q);
          vec2 w = fwidth(q);
          float pane = step(0.28, f.x) * step(f.x, 0.72) * step(0.25, f.y) * step(f.y, 0.75) * smoothstep(0.5, 0.2, max(w.x, w.y));
          float on = step(1.0 - uWin, fract(sin(dot(floor(q) + vSeed * 91.0, vec2(41.3, 289.1))) * 43758.5));
          c = mix(c, mix(c * 0.86, uLit, on), pane);
        }
        c += uGlow * vec3(0.16, 0.12, 0.02);
        gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), uAlpha);
        #include <colorspace_fragment>
      }`,
  })
}
