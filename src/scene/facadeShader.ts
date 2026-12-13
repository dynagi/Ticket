import type * as THREE from 'three'

export interface Cells {
  cols: number
  rows: number
  width: number
  height: number
}
/** Where the glass sits inside one cell, as fractions from its bottom left corner. */
export interface Pane {
  u: [number, number]
  v: [number, number]
  arch?: boolean
  /** How far the glass is set back from the wall, in metres. */
  recess: number
  /** Upright bars dividing the glass. */
  bars: number
}

/** Beyond this distance walls fall back to the plain picture. */
const REACH = 130

const f = (n: number) => n.toFixed(4)

/**
 * Lays a window picture over instanced unit boxes in whole windows, whatever size the instance is,
 * then gives it depth: glass is set back into the wall, and behind every pane is a small room with
 * its own walls, ceiling, furniture and sometimes a person. No extra geometry: each pixel follows
 * the line of sight through the window to find what it would meet.
 */
export function fitWindows(material: THREE.MeshStandardMaterial, cells: Cells, pane: Pane, round = false) {
  material.customProgramCacheKey = () => `windows-${f(cells.width)}-${f(cells.height)}-${round}`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vCell;
        varying vec2 vCellSize;
        varying vec3 vSpot;
        varying vec3 vSide;
        varying vec3 vOut;
        varying float vWall;
        varying float vSeed;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vWall = 0.0;
        #ifdef USE_INSTANCING
        {
          vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          // Roofs take a single plain spot of the picture.
          vec2 at = vec2(0.004, 0.004);
          vSpot = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          vOut = normalize((instanceMatrix * vec4(normal, 0.0)).xyz);
          vSide = normalize(cross(vec3(0.0, 1.0, 0.0), vOut) + vec3(1e-5, 0.0, 0.0));
          vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.173, 0.377)));
          if (abs(normal.y) < 0.5) {
            float across = ${round ? 'size.x * 3.1416' : 'abs(normal.x) > 0.5 ? size.z : size.x'};
            vec2 seed = floor(fract(instanceMatrix[3].xz * vec2(0.137, 0.311)${round ? '' : ' + normal.xz * 0.27'}) * vec2(${f(cells.cols)}, ${f(cells.rows)}));
            vec2 count = vec2(max(1.0, floor(across / ${f(cells.width)} + 0.5)), size.y / ${f(cells.height)});
            vCell = uv * count + seed;
            vCellSize = vec2(across / count.x, ${f(cells.height)});
            at = vCell / vec2(${f(cells.cols)}, ${f(cells.rows)});
            vWall = 1.0;
          }
          vMapUv = at;
          vEmissiveMapUv = at;
        }
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vCell;
        varying vec2 vCellSize;
        varying vec3 vSpot;
        varying vec3 vSide;
        varying vec3 vOut;
        varying float vWall;
        varying float vSeed;
        float fGlass;
        vec3 fRoom;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5453); }
        bool inPane(vec2 p) {
          vec2 q = p / vCellSize;
          if (q.x < ${f(pane.u[0])} || q.x > ${f(pane.u[1])} || q.y < ${f(pane.v[0])} || q.y > ${f(pane.v[1])}) return false;
          ${
            pane.arch
              ? `float half_ = ${f((pane.u[1] - pane.u[0]) / 2)} * vCellSize.x;
          vec2 a = vec2(p.x - 0.5 * vCellSize.x, p.y - (${f(pane.v[1])} * vCellSize.y - half_));
          return a.y < 0.0 || length(a) < half_;`
              : 'return true;'
          }
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        fGlass = 0.0;
        fRoom = vec3(1.0);
        if (vWall > 0.5) {
          // Walls gather grime near the pavement and vary a little from place to place.
          diffuseColor.rgb *= mix(0.66, 1.0, smoothstep(0.0, 7.0, vSpot.y)) * (0.97 + 0.05 * hash(floor(vCell) + vSeed));
          vec3 look = vSpot - cameraPosition;
          float away = length(look);
          if (away < ${f(REACH)}) {
            look /= away;
            vec3 ray = vec3(dot(look, normalize(vSide)), look.y, max(0.04, dot(look, -normalize(vOut))));
            vec2 cell = floor(vCell);
            vec2 p = fract(vCell) * vCellSize;
            if (inPane(p)) {
              float near = 1.0 - smoothstep(${f(REACH * 0.6)}, ${f(REACH)}, away);
              vec2 q = p + ray.xy / ray.z * ${f(pane.recess)} * near;
              if (!inPane(q)) {
                // The side of the opening.
                vec3 wall = textureLod(map, (cell + vec2(0.03, 0.03)) / vec2(${f(cells.cols)}, ${f(cells.rows)}), 2.0).rgb;
                #ifdef USE_COLOR
                  wall *= vColor.rgb;
                #endif
                #ifdef USE_INSTANCING_COLOR
                  wall *= vColor.rgb;
                #endif
                diffuseColor.rgb = wall * (q.y > p.y ? 0.3 : 0.52);
                fRoom = vec3(0.3);
              } else {
                fGlass = 1.0;
                float r1 = hash(cell + vSeed * 7.0);
                float r2 = hash(cell.yx + vSeed * 13.0);
                // Follow the line of sight to the first wall of the room.
                vec3 room = vec3(vCellSize, 3.4);
                vec2 edge = vec2(ray.x > 0.0 ? room.x : 0.0, ray.y > 0.0 ? room.y : 0.0);
                vec2 reach = (edge - q) / (ray.xy + sign(ray.xy + 1e-6) * 1e-4);
                float back = room.z / ray.z;
                float t = min(min(reach.x, reach.y), back);
                vec3 hit = vec3(q, 0.0) + ray * t;
                vec3 paint = mix(vec3(1.0, 0.86, 0.68), mix(vec3(0.72, 0.86, 1.0), vec3(0.95, 0.75, 0.82), r2), step(0.62, r1));
                vec3 c;
                if (t == back) {
                  c = paint;
                  // A picture on the back wall.
                  vec2 frame = abs(hit.xy - vec2(room.x * (0.3 + 0.4 * r2), 1.9)) - vec2(0.34, 0.26);
                  if (max(frame.x, frame.y) < 0.0) c *= vec3(0.35, 0.5, 0.62);
                } else if (t == reach.x) c = paint * 0.72;
                else if (ray.y > 0.0) c = vec3(1.25) * (1.0 + 0.9 * smoothstep(0.7, 0.2, length(hit.xz - room.xz * 0.5)));
                else c = vec3(0.42, 0.3, 0.22);
                c *= mix(1.0, 0.55, hit.z / room.z);
                // Furniture stands two thirds of the way in.
                vec2 s = q + ray.xy / ray.z * 2.1;
                float wide = room.x * (0.28 + 0.3 * r1);
                float seat = room.x * (0.25 + 0.5 * r2);
                if (2.1 / ray.z < t && s.y > 0.0) {
                  if (s.y < 0.85 && abs(s.x - seat) < wide * 0.5) c = mix(vec3(0.32, 0.14, 0.12), vec3(0.12, 0.2, 0.3), step(0.5, r2)) * (s.y > 0.5 ? 1.1 : 0.8);
                  // Somebody at home.
                  if (r1 > 0.74 && (length(s - vec2(seat, 1.52)) < 0.13 || (s.y < 1.4 && abs(s.x - seat) < 0.23 * smoothstep(1.45, 1.2, s.y) + 0.03))) c = vec3(0.09, 0.07, 0.08);
                }
                // Curtains, just behind the glass.
                if (r2 > 0.55) {
                  float gather = room.x * (0.16 + 0.16 * r1);
                  if (q.x < gather || (r2 > 0.8 && q.x > room.x - gather)) c = paint.zyx * (0.6 + 0.25 * sin(q.x * 42.0));
                }
                fRoom = c * 1.25;
                diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, c * 0.22, 0.45 * near);
                ${
                  pane.bars
                    ? `float bar = abs(fract((q.x / vCellSize.x - ${f(pane.u[0])}) / ${f(pane.u[1] - pane.u[0])} * ${f(pane.bars + 1)} + 0.5) - 0.5) * ${f((pane.u[1] - pane.u[0]) / (pane.bars + 1))} * vCellSize.x;
                if (bar < 0.035) { diffuseColor.rgb = vec3(0.5, 0.52, 0.55); fRoom = vec3(0.12); fGlass = 0.0; }`
                    : ''
                }
              }
            }
          }
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.07, fGlass);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.45, fGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= fRoom;')
  }
}
