// Dressed buildings (?dense=1): what they are drawn with. Three materials: the body (walls and large parts), the boards and screens, the small parts.
// Everything about the graphics card is here: which array becomes which attribute, the textures, the uniforms. js/dense.js only holds the results.
//
// The body reads what is where on a wall from a table (js/densemake.js: table; one row per zone) and draws it by calculation. No picture is involved,
// so nothing can stretch, and there is nothing to load. Every repeating thing (windows, bars, joints, slats) goes through twCov(): the share of the
// pixel that it covers. Close by that is a sharp edge, far away it is the mean colour by itself: no steps between levels, and no flicker.
//   window   sill, sides and head of a recess, seen under the angle of the eye; frame and bars; glass with blinds, the sky and a room behind it
//   room     one box behind the glass, hit by calculation: floor, ceiling with lamps, walls with shelves or pictures, one piece of furniture
//   door     leaves, shutter, stair down or an open front, on the sloping ground; drawn in the wall, not built
// Low quality (TW_LOW): no recess, no rooms, plain glass.
import * as THREE from '../lib/three.module.min.js';
import { SMALL_N, ZONE, MAT, DOOR, SMALL, BOARD, TEXELS, rgb } from './densemake.js?v=11';

/** What all these materials share, as uniforms. */
export const shared = {
  time: { value: 0 },        // s, for the screens; stands still with prefers-reduced-motion
  depthTo: { value: 130 },    // m, so far windows have depth
  roomTo: { value: 60 },     // m, so far there are rooms behind the glass
  src: { value: 0 },         // 1: tinted by where the look comes from (?densesrc=1)
};
let low = false;
const all = new Set();       // the materials that are in use

// ---- the kinds of rooms: rows that are added below the table of every tile, by number (a record's `room`: 0 office … 9 store, 10 a hall over a stair, 11 a porch)
// light: of a lit room · back: 0 bare, 1 shelves with goods, 2 pictures and screens, 3 curtains · lamps: 0 none, 1 rows of tubes, 2 spots, 3 panels
// box: the one piece of furniture: [from, to: share of the width, turned round where the door is on that side], [front, depth: m behind the glass], height, 1: goods on its front · item: width and height of a place on the shelves
const ROOM = [
  { floor: '#8d8f8e', wall: '#d9d8d2', ceil: '#e6e6e2', light: 0.50, back: 0, lamps: 1, box: [0.28, 0.88, 1.6, 1.5, 0.95, 0], c: '#b9b2a4', item: [0.2, 0.42], goods: '#9aa4ad' },   // 0 office
  { floor: '#cfcac0', wall: '#ece8e0', ceil: '#f0eeea', light: 0.72, back: 1, lamps: 2, box: [0.52, 0.86, 1.8, 0.9, 1.0, 1], c: '#a98e6d', item: [0.38, 0.48], goods: '#c9b48f' },   // 1 shop
  { floor: '#7c5f47', wall: '#b79a78', ceil: '#6e5a49', light: 0.56, back: 2, lamps: 2, box: [0.36, 0.92, 1.9, 0.8, 0.95, 0], c: '#6a4630', item: [0.2, 0.42], goods: '#8a5a3a' },   // 2 cafe, restaurant
  { floor: '#e4e4e0', wall: '#f0f0ec', ceil: '#f4f4f2', light: 0.92, back: 1, lamps: 1, box: [0.30, 0.94, 1.5, 0.9, 1.45, 1], c: '#dcdcd8', item: [0.13, 0.34], goods: '#b9a08c' },   // 3 convenience store, drugstore
  { floor: '#b9a78e', wall: '#d8cdbb', ceil: '#e9e6de', light: 0.72, back: 1, lamps: 1, box: [0.40, 0.92, 1.8, 0.9, 1.30, 1], c: '#8a6a4a', item: [0.07, 0.36], goods: '#5f7a94' },   // 4 books, media
  { floor: '#c4b9a9', wall: '#efebe4', ceil: '#d8d4cd', light: 0.72, back: 1, lamps: 2, box: [0.55, 0.88, 2.0, 0.7, 1.15, 1], c: '#d9d2c6', item: [0.11, 1], goods: '#7e6f78' },   // 5 fashion
  { floor: '#a9abad', wall: '#d2d6da', ceil: '#dfe2e4', light: 0.84, back: 2, lamps: 1, box: [0.36, 0.92, 1.7, 1.0, 1.20, 1], c: '#c8ccd0', item: [0.42, 0.55], goods: '#4a7ab0' },   // 6 electronics, games
  { floor: '#cfc8bb', wall: '#ddd6c8', ceil: '#ebe8e0', light: 0.62, back: 2, lamps: 3, box: [0.50, 0.90, 3.0, 0.8, 1.10, 0], c: '#7d6348', item: [0.2, 0.42], goods: '#8b8478' },   // 7 lobby, bank
  { floor: '#8a7a68', wall: '#d9cfbf', ceil: '#dcd6ca', light: 0.42, back: 3, lamps: 0, box: [0, 0, 1, 0, 0, 0], c: '#8a7a68', item: [0.2, 0.42], goods: '#cbbfa9' },                // 8 hotel, home: curtains, nothing else
  { floor: '#6f7072', wall: '#8b8c8d', ceil: '#77787a', light: 0.16, back: 0, lamps: 0, box: [0.1, 0.5, 1.5, 1.0, 1.2, 0], c: '#7d7568', item: [0.2, 0.42], goods: '#7d7568' },      // 9 store, closed
  { floor: '#a8aaa8', wall: '#c4c8c8', ceil: '#dadcda', light: 0.36, back: 0, lamps: 1, box: [0, 0, 1, 0, 0, 0], c: '#a8aaa8', item: [0.2, 0.42], goods: '#a8aaa8' },               // 10 hall over a stair
  { floor: '#8b8d8c', wall: '#3a4044', ceil: '#6a6f72', light: 0.62, back: 2, lamps: 2, box: [0, 0, 1, 0, 0, 0], c: '#3a4044', item: [0.2, 0.42], goods: '#4c565c' },               // 11 open porch: dark glass at its back
];
function roomRows() {
  const out = new Float32Array(ROOM.length * TEXELS * 4);
  ROOM.forEach((r, i) => {
    const F = rgb(r.floor), W = rgb(r.wall), K = rgb(r.ceil), B = r.box;
    const mean = [0, 1, 2].map((c) => (F[c] * 0.2 + W[c] * 0.42 + K[c] * 0.38) * r.light * (r.lamps ? 1.08 : 0.8));
    out.set([...F, r.light, ...W, r.back, ...K, r.lamps, ...rgb(r.c), B[4], B[0], B[1], B[2], B[3], ...rgb(r.goods), B[5], ...mean, 0, ...r.item, 0, 0], i * TEXELS * 4);
  });
  return out;
}
let rows = null;

function material(kind, opts, patch) {
  const mat = new THREE.MeshLambertMaterial(opts);
  mat.userData.fade = { value: 1 }; mat.userData.map = { value: null };
  mat.defines = low ? { TW_LOW: '' } : {};
  mat.onBeforeCompile = (sh, renderer) => {
    sh.uniforms.twFade = mat.userData.fade;
    for (const k in shared) sh.uniforms['tw_' + k] = shared[k];
    patch(sh, mat.userData, renderer);
  };
  mat.customProgramCacheKey = () => 'tw-dense-' + kind;
  all.add(mat); mat.addEventListener('dispose', () => all.delete(mat));
  return mat;
}
const attr = (geo, name, array, n, norm) => geo.setAttribute(name, new THREE.BufferAttribute(array, n, !!norm));

// ---- shader text that all of them use
const DISSOLVE = `#include <clipping_planes_fragment>
  if (twFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > twFade) discard;`;
export const HELP = /* glsl */`
  uniform float twFade; uniform float tw_time; uniform float tw_depthTo; uniform float tw_roomTo; uniform float tw_src;
  // share of a pixel, f wide, around x that lies in one of the bands [n, n + w). Before the bands get as narrow as two pixels it passes over into
  // the mean: from there on a sharp pixel edge would beat against them (moiré)
  float twCov(float x, float w, float f) {
    x = fract(x); w = clamp(w, 0.0, 1.0);
    #ifdef TW_RAW
      f = 1e-3;                            // (for the measure of flicker only: .github/dev-tools/dense/bench)
    #endif
    float a = x - f * 0.5, b = x + f * 0.5;
    return mix(clamp((floor(b) * w + min(fract(b), w) - floor(a) * w - min(fract(a), w)) / f, 0.0, 1.0), w, smoothstep(0.35, 0.8, f));
  }
  // the same for one band [a, b)
  float twBox(float a, float b, float x, float f) { return clamp((min(x + f * 0.5, b) - max(x - f * 0.5, a)) / f, 0.0, 1.0); }
  float twHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float twNoise(vec2 p) {
    vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(twHash(i), twHash(i + vec2(1.0, 0.0)), f.x), mix(twHash(i + vec2(0.0, 1.0)), twHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float twPix(float x) { return max(length(vec2(dFdx(x), dFdy(x))), 1e-4); }
  // how much of a pattern may still be seen one by one: 1 while a pixel is a small part of it, 0 when it holds several
  float twSee(float f) { return 1.0 - smoothstep(0.3, 0.9, f); }
  vec3 twHue(float h) { return 0.5 + 0.5 * cos(6.2832 * (h * 0.62 - 0.04 - vec3(0.0, 0.33, 0.67))); }      // red over yellow to blue`;

// ---- the body
const BODY_VERT = /* glsl */`#include <common>
  attribute float twZone;
  uniform highp sampler2D twTable;
  varying highp vec4 vTw;                 // u, v, height over the ground, number of doors
  varying highp vec4 vRay;                // from the eye: to the right, up, out of the wall; height of the spandrel (low: its colour and height)
  varying highp vec4 vT0, vT1, vT2, vT3;  // rows of the table, see js/densemake.js. The same at the three corners: no 'flat' (dear on some phones), whole numbers are rounded
  varying vec4 vT4, vT5, vT11;`;
const BODY_VERT_MAIN = /* glsl */`#include <begin_vertex>
  {
    int zr = int(twZone + 0.5);
    #define TW_T(n) texelFetch(twTable, ivec2(n, zr), 0)
    vT0 = TW_T(0); vT1 = TW_T(1); vT2 = TW_T(2); vT3 = TW_T(3); vT4 = TW_T(4); vT5 = TW_T(5); vT11 = TW_T(11);
    vec4 t8 = TW_T(8), t9 = TW_T(9), t10 = TW_T(10);
    float up = normal.y;
    if (abs(up) > 0.9) { vT1.zw = vec2(0.0); t8.y = 0.0; }                                  // (level sides: no windows)
    float gd = t8.z == 0.0 && t8.w == 0.0 ? 1e3 : uv.y - mix(t8.z, t8.w, clamp((uv.x - vT0.z) / max(t9.x - vT0.z, 0.01), 0.0, 1.0));
    vTw = vec4(uv, gd, t8.y);
    #ifdef TW_LOW
      vRay = vec4(t10.rgb, t9.z);
    #else
      vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
      vec2 hn = normalize(normal.xz + vec2(1e-6, 0.0));
      vRay = vec4(wp.x * hn.y - wp.z * hn.x, wp.y, dot(wp.xz, hn), t9.z);
      if (abs(up) > 0.9) vRay.xyz = vec3(0.0, 0.0, wp.y * sign(up));
    #endif
    vT3.w = floor(vT3.w * 512.0 + 0.5);
    if (up < -0.9) vT11.w = -1.0;
    vT5.a = tw_src > 0.5 ? t9.w : vT5.a;
  }`;
const BODY_HEAD = /* glsl */`#include <common>
  uniform highp sampler2D twTable;
  uniform int twOpen;                     // a bit for each unit of the tile that is open now: its doors and its glass are holes, the room itself stands behind them (js/denseroom.js)
  uniform float twRooms;                  // the row of the table where the kinds of rooms begin
  varying highp vec4 vTw, vRay, vT0, vT1, vT2, vT3;
  varying vec4 vT4, vT5, vT11;
  vec3 twAdd = vec3(0.0);                 // light that does not come from the sun: rooms, lamps, the sky in the glass
  ${HELP}
  #define TW_ROW(t, r) texelFetch(twTable, ivec2(t, r), 0)

  // ---- wall materials → colour, gloss in a
  vec4 twWall(int mat, vec2 p, vec2 f, vec3 d) {
    vec3 c = vT4.rgb, j = vT5.rgb;
    float seed = floor(vT3.w + 0.5), gloss = 0.0, tone = max(vT11.w, 0.0);
    if (mat == ${MAT.plain}) return vec4(c, 0.0);
    bool jm = vT3.x > 0.001, jn = vT3.y > 0.001;
    vec2 m = vec2(jm ? vT3.x : 1e4, jn ? vT3.y : 1e4);
    if (mat == ${MAT.louver} || mat == ${MAT.fins} || mat == ${MAT.mesh} || mat == ${MAT.shutter}) {
      bool upright = vT11.y > 0.5;
      float s = mat == ${MAT.shutter} ? (jn ? m.y : 0.09) : upright ? (jm ? m.x : 0.3) : (jn ? m.y : 0.2), x = upright ? p.x : p.y, fx = (upright ? f.x : f.y) / s, w = vT11.x > 0.0 ? vT11.x : 0.5;
      if (mat == ${MAT.shutter}) {        // slats: each a little lighter at its upper edge, a dark line under it
        float a = twCov(x / s, 0.16, fx), b = twCov(x / s + 0.35, 0.3, fx);
        return vec4(c * (1.0 - 0.42 * a + 0.13 * b), 0.08);
      }
      if (mat == ${MAT.mesh}) {
        float my = jn ? m.y : jm ? m.x : 0.06, mx = jm ? m.x : my, h = sqrt(1.0 - w);
        float hole = twCov(p.x / mx, h, f.x / mx) * twCov(p.y / my, h, f.y / my);
        return vec4(mix(c, j * 0.55, hole), 0.05);
      }
      // blades that stand out: under a flat angle the next one covers the gap behind it
      #ifdef TW_LOW
        float hide = 0.15;
      #else
        float hide = clamp(abs(upright ? d.x : d.y) / max(-d.z, 0.1) * 0.5, 0.0, 1.0) * (1.0 - w);
      #endif
      float blade = twCov(x / s, w, fx), side = twCov(x / s - w, hide, fx);
      if (!upright && mat == ${MAT.louver}) c *= 1.0 + 0.16 * (1.0 - smoothstep(0.1, 0.4, fx)) * (fract(x / s) / w - 0.5) * step(fract(x / s), w);      // (slanted: lighter towards the top)
      return vec4(c * (blade + side * 0.62) + j * 0.65 * (1.0 - blade - side), 0.03);
    }
    vec2 fm = f / m;
    float row = floor(p.y / m.y), x = p.x / m.x + vT11.z * row, y = p.y / m.y;
    #ifndef TW_NONOISE
    // rain and age: long upright traces, hardly to be seen; grain where the material has one
    #ifndef TW_LOW
      c *= 1.0 + (twNoise(vec2(p.x * 0.9 + seed, p.y * 0.13)) - 0.5) * (mat == ${MAT.concrete} ? 0.20 : mat == ${MAT.stucco} ? 0.13 : mat == ${MAT.stone} ? 0.10 : 0.07);
    #endif
    float gr = mat == ${MAT.concrete} ? 0.13 : mat == ${MAT.stucco} ? 0.16 : mat == ${MAT.stone} ? 0.20 : 0.0;
    if (gr > 0.0) {
      float k = mat == ${MAT.stone} ? 9.0 : mat == ${MAT.stucco} ? 26.0 : 5.0, see = twSee(max(f.x, f.y) * k);
      if (see > 0.0) c *= 1.0 + (twNoise(p * vec2(k, k * (mat == ${MAT.stone} ? 0.45 : 1.0)) + seed) - 0.5) * gr * see;
    }
    #endif
    if (jm || jn) {
      vec2 g = vec2(vT3.z) / m;
      float piece = (jm ? twCov(x, 1.0 - g.x, fm.x) : 1.0) * (jn ? twCov(y, 1.0 - g.y, fm.y) : 1.0), see = twSee(max(jm ? fm.x : 0.0, jn ? fm.y : 0.0));
      c *= 1.0 + (twHash(vec2(jm ? floor(x) : 0.0, row) + seed) - 0.5) * tone * 0.7 * see;
      if (mat == ${MAT.metal_panel}) c *= 1.0 + (fract(y) - 0.5) * 0.05 * see * (jn ? 1.0 : 0.0);        // (sheets are never quite flat)
      c = mix(j, c, piece);
    }
    gloss = mat == ${MAT.glass_curtain} ? 0.55 : mat == ${MAT.metal_panel} ? 0.22 : mat == ${MAT.tile} || mat == ${MAT.stone} ? 0.09 : 0.0;
    return vec4(c, gloss);
  }

  #ifndef TW_LOW
  // the sky, or the houses across the street, as the wall mirrors them (as on the other buildings: js/meshers.js)
  vec3 twMirror(vec3 d, float high, float pane) {
    float up = d.y + (pane - 0.5) * 0.10 + (twNoise(vec2(d.x / max(-d.z, 0.15) * 1.6 + vTw.x * 0.06, floor(vT3.w + 0.5))) - 0.5) * 0.36;
    vec3 sky = mix(vec3(0.60, 0.74, 0.86), vec3(0.17, 0.42, 0.80), clamp(up * 1.3, 0.0, 1.0));
    return mix(vec3(0.17, 0.18, 0.20), sky, smoothstep(-0.03, 0.3, up + high * 0.006)) * (0.93 + 0.14 * pane);
  }
  #ifndef TW_NOROOM
  // shelves and pictures on a wall of a room: s along it, y up, f the width of a pixel there
  vec2 twItem = vec2(0.2, 0.42);
  vec3 twOnWall(float back, vec3 wall, vec3 goods, float s, float y, float f, float seed) {
    if (back < 0.5) return wall;
    if (back < 1.5) {                                    // shelves up to 2.1 m
      float on = twBox(0.15, 2.1, y, f), sy = y / twItem.y, sx = s / twItem.x, see = twSee(f / twItem.x), h = twHash(vec2(floor(sx), floor(sy)) + seed);
      vec3 g = mix(goods, mix(goods, 0.12 + 0.6 * twHue(h), twItem.x > 0.1 ? 0.24 : 0.45) * (0.3 + 1.2 * fract(h * 7.3)), see * 0.8);
      float full = twCov(sx, twItem.x > 0.1 ? 0.5 + 0.35 * mix(0.5, fract(h * 5.1), see) : 0.9, f / twItem.x) * twCov(sy - 0.08, 0.6 + 0.25 * mix(0.5, fract(h * 3.7), see), f / twItem.y);
      return mix(wall, mix(wall * 0.4, g, full), on);
    }
    float sx = s / 1.7, h = twHash(vec2(floor(sx), seed)), on = twBox(1.05, 1.95, y, f) * twCov(sx - 0.15, 0.7, f / 1.7);
    return mix(wall, mix(goods, (0.25 + 0.75 * twHue(h)) * 0.5, 0.45), on * 0.85);
  }
  // o: where the ray enters the room (metres from its lower left front corner), d: its direction, z into the room; pix: width of a pixel at 1 m
  vec3 twRoom(int kind, vec3 o, vec3 d, vec3 size, float seed, float lit, float dist, float pix, float mirror) {
    int r = int(twRooms + 0.5) + kind;
    vec4 F = TW_ROW(0, r), W = TW_ROW(1, r), K = TW_ROW(2, r), B = TW_ROW(3, r), P = TW_ROW(4, r), G = TW_ROW(5, r);
    float light = F.a * lit;
    twItem = TW_ROW(7, r).xy;
    if (W.a > 2.5) {                                     // curtains, drawn to the left and right by chance
      float x = o.x / size.x, open = 0.5 * twHash(vec2(seed, 3.1)), a = abs(x - 0.5) * 2.0, f = pix * dist;
      float folds = 1.0 + 0.22 * (twNoise(vec2(o.x * 9.0, seed)) * 2.0 - 1.0) * twSee(f * 9.0);
      vec3 cloth = mix(G.rgb, vec3(0.75, 0.73, 0.68), twHash(vec2(seed, 9.7))) * 0.42 * folds * (0.75 + 0.35 * o.y / size.y);
      return mix(W.rgb * 0.05, cloth, clamp((a - open) / max(2.0 * f / size.x, 0.01), 0.0, 1.0));
    }
    d.x = abs(d.x) < 1e-4 ? 1e-4 : d.x; d.y = abs(d.y) < 1e-4 ? 1e-4 : d.y;
    o.xy = clamp(o.xy, vec2(0.01), size.xy - 0.01);
    vec3 t = vec3(((d.x > 0.0 ? size.x : 0.0) - o.x) / d.x, ((d.y > 0.0 ? size.y : 0.0) - o.y) / d.y, size.z / d.z);
    float hit = min(t.x, min(t.y, t.z)), e = max((dist + hit) * pix * 2.5, 0.004), f = (dist + hit) * pix;
    vec3 w = clamp(1.0 - (t - hit) / e, 0.0, 1.0); w /= w.x + w.y + w.z;               // (soft where two of them meet: no steps)
    vec3 q = o + d * hit, c = vec3(0.0);
    float deep = q.z / size.z;
    if (w.y > 0.0) {
      if (d.y < 0.0) c += w.y * F.rgb * (0.62 + 0.3 * deep) * (1.0 + 0.12 * (twCov(q.x / 1.2, 0.5, f / 1.2) - 0.5) * twSee(f / 1.2));
      else {
        float fz = f / max(abs(d.y), 0.05), on = 0.0, amp = 0.0;                        // (lamps: a pixel is long on a ceiling seen from below)
        if (K.a > 2.5) { on = twCov(q.x / 2.4 - 0.25, 0.5, f / 2.4) * twCov(q.z / 2.4 - 0.25, 0.5, fz / 2.4); amp = 1.1; }
        else if (K.a > 1.5) { on = twCov(q.x / 1.1 - 0.42, 0.16, f / 1.1) * twCov(q.z / 1.1 - 0.42, 0.16, fz / 1.1); amp = 4.0; }
        else if (K.a > 0.5) { on = twCov(q.x / 2.2 - 0.45, 0.10, f / 2.2) * twCov(q.z / 1.5 - 0.1, 0.8, fz / 1.5); amp = 2.4; }
        c += w.y * (K.rgb * (0.8 - 0.25 * deep) + on * amp * lit);
      }
    }
    if (w.x > 0.0) c += w.x * twOnWall(W.a, W.rgb, G.rgb, q.z, q.y, f / max(abs(d.x), 0.1), seed + 1.0) * (0.62 + 0.2 * q.y / size.y);
    if (w.z > 0.0) c += w.z * twOnWall(W.a, W.rgb, G.rgb, q.x, q.y, f, seed + 2.0) * (0.62 + 0.25 * q.y / size.y);
    // the piece of furniture, on the side away from the door
    if (P.y > P.x) {
      vec2 xs = mirror > 0.5 ? 1.0 - P.yx : P.xy;
      vec3 lo = vec3(xs.x * size.x, 0.0, P.z), hi = vec3(xs.y * size.x, B.a, min(P.z + P.w, size.z - 0.3));
      vec3 a = (lo - o) / d, b = (hi - o) / d, n = min(a, b), g = max(a, b);
      float tn = max(n.x, max(n.y, n.z)), on = tn > 0.0 ? clamp((min(g.x, min(g.y, g.z)) - tn) / e, 0.0, 1.0) : 0.0;
      if (on > 0.0) {
        vec3 h = o + d * tn, bc = B.rgb * (tn == n.y ? 1.05 : tn == n.x ? 0.5 : 0.7);
        if (G.a > 0.5 && tn != n.y) bc = mix(bc, twOnWall(1.0, B.rgb, G.rgb, tn == n.x ? h.z : h.x, h.y + 0.12, f, seed + 5.0) * 0.72, twBox(0.0, B.a - 0.08, h.y, f));
        c = mix(c, bc, on);
      }
    }
    return c * light * (0.86 + 0.14 * o.y / size.y);
  }
  // a stair going down behind an opening: steps, dark towards the end
  vec3 twDown(vec3 o, vec3 d, vec2 size, float dist, float pix) {
    float ty = d.y + d.z * 0.62;      // (the flight falls 0.62 m a metre)
    float tf = ty < 0.0 ? -o.y / ty : 1e3;
    float tx = ((d.x > 0.0 ? size.x : 0.0) - o.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), tc = ty > 0.0 ? (size.y - o.y) / ty : 1e3, t = min(min(tf, tx), min(tc, 9.0 / d.z));
    vec3 q = o + d * t;
    float f = (dist + t) * pix / max(abs(d.y), 0.15), dark = exp(-q.z * 0.42);
    if (t == tf) return vec3(0.34, 0.33, 0.31) * (0.55 + 0.45 * twCov(q.z / 0.28, 0.72, f / 0.28)) * dark;
    if (t == tx) return vec3(0.52, 0.51, 0.48) * dark * (1.0 - 0.45 * twBox(0.82, 0.88, q.y + q.z * 0.62, f));
    return vec3(0.36) * dark;
  }
  #endif
  #endif`;

const BODY_COLOR = /* glsl */`#include <color_fragment>
  {
    highp vec2 p = vTw.xy - vT0.zw;                       // metres from the lower left corner of the zone
    vec2 f = vec2(twPix(vTw.x), twPix(vTw.y));
    int kind = int(vT0.x + 0.5), mat = int(vT0.y + 0.5);
    float seed = floor(vT3.w + 0.5);
    #ifdef TW_LOW
      vec3 d = vec3(0.0, 0.0, -1.0); float dist = 1.0;
    #else
      float dist = length(vRay.xyz); vec3 d = vRay.xyz / dist;
      float dz = max(-d.z, 0.06), fr = pow(1.0 - min(dz, 1.0), 4.0), pix = min(f.x, f.y) / dist;
    #endif
    vec4 wall = twWall(mat, p, f, d);
    vec3 alb = wall.rgb; float gloss = wall.a;
    // the foot of the wall: a plinth, and less light from the sky
    if (vTw.z < 1.5) {
      alb = mix(alb, mix(alb * 0.5, vec3(0.16, 0.16, 0.155), 0.6), twBox(-50.0, 0.14, vTw.z, f.y));
      alb *= mix(0.76, 1.0, smoothstep(0.0, 1.5, vTw.z));
    }
    if (kind == ${ZONE.bars}) {                          // a railing: open between the bars while they can be told apart
      float s = vT3.x > 0.001 ? vT3.x : 0.12, w = vT11.x > 0.0 ? vT11.x : 0.25, bar = twCov(vTw.x / s, w, f.x / s), rail = max(twBox(vT0.w - 0.01, vT0.w + 0.06, vTw.y, f.y), 0.0);
      bar = max(bar, rail);
      if (f.x / s < 0.55) { if (bar < 0.5) discard; } else alb = mix(vT5.rgb * 0.4, alb, bar);
    }
    if (vT11.w < -0.5) alb *= 2.2;                       // undersides: light thrown up by the sunlit ground, as on the other buildings
    if (kind == ${ZONE.soffit}) {
      vec2 cs = max(vT1.xy, vec2(0.3)), l = p / cs;
      float on = twCov(l.x - 0.44, 0.12, f.x / cs.x) * twCov(l.y - 0.44, 0.12, f.y / cs.y);
      twAdd += vec3(1.9, 1.8, 1.6) * on; alb *= 1.0 - on;
    }
    #ifndef TW_LOW
      if (gloss > 0.0) { float k = gloss * (0.35 + 0.65 * fr); twAdd += twMirror(d, vTw.y, 0.5) * k; alb *= 1.0 - k; }
    #endif

    // ---- windows
    int nd = int(vTw.w + 0.5);
    bool win = vT1.z > 0.0 && vT1.w > 0.0 && kind != ${ZONE.soffit} && kind != ${ZONE.bars}, bare = kind == ${ZONE.open} || kind == ${ZONE.stair_down};
    if (win || bare || nd > 0) {
      vec4 t6 = TW_ROW(6, int(twRow())), t7 = TW_ROW(7, int(twRow()));
      vec2 cs = max(vT1.xy, vec2(0.05)), fc = f / cs, c = p / cs, W = vT1.zw;
      float sill = vT2.x;
      #ifdef TW_LOW
        float sph = vRay.w; vec3 spc = vRay.rgb;
      #else
        float sph = vRay.w; vec3 spc = sph > 0.0 ? TW_ROW(10, int(twRow())).rgb : vec3(0.0);
      #endif
      if (bare && !win) { W = vec2(0.94, 0.86); sill = 0.0; }
      float x0 = (1.0 - W.x) * 0.5, see = twSee(max(fc.x, fc.y));
      vec2 id = floor(c);
      float h = mix(0.5, twHash(id + seed), see), glass = 0.0;
      if (sph > 0.0) {                                   // the closed band in front of the floor: glass or metal, divided like the windows
        float s = sph / cs.y, band = twCov(c.x - x0, W.x, fc.x) * twCov(c.y, s, fc.y);
        vec3 sc = spc * (0.94 + 0.12 * h);
        #ifndef TW_LOW
          float k = 0.10 + 0.4 * fr; twAdd = mix(twAdd, twMirror(d, vTw.y, h) * k, band); sc *= 1.0 - k;
        #endif
        alb = mix(alb, sc, band);
        float top = sill + W.y; sill = max(sill, s); W.y = max(top - sill, 0.0);
      }
      // the opening, and how much of what stands at its back is seen under this angle
      vec2 lo = vec2(x0, sill), sh = vec2(0.0);
      #if !defined(TW_LOW) && !defined(TW_NODEPTH)
        float near = 1.0 - smoothstep(0.65, 1.0, dist / max(tw_depthTo, 0.01));
        if (bare) sh = clamp(d.xy / dz * 0.35 / cs, -W * 0.98, W * 0.98) * near;
        else if (near > 0.0) sh = clamp(d.xy / dz * vT2.y / cs, -W * 0.98, W * 0.98) * near;
      #endif
      float ox = twCov(c.x - lo.x, W.x, fc.x), oy = twCov(c.y - lo.y, W.y, fc.y);
      float gx = twCov(c.x - lo.x + min(sh.x, 0.0), W.x - abs(sh.x), fc.x), gy = twCov(c.y - lo.y + min(sh.y, 0.0), W.y - abs(sh.y), fc.y);
      float hole = ox * oy, back = gx * gy;
      // sides of the recess: the head lies in shade, the sill in the light
      vec3 rev = vT4.rgb * mix(0.5, sh.y > 0.0 ? 0.32 : 0.95, clamp((oy - gy) / max(ox - gx + oy - gy, 1e-3), 0.0, 1.0));
      // frame and bars: panes across and up
      float pu = fract(vT2.w) * 16.0, pa = max(floor(vT2.w + 0.01), 1.0); pu = max(floor(pu + 0.5), 1.0);
      vec2 n = vec2(pa, pu), q = fract(c) + sh - lo, bw = vec2(vT2.z) / cs;
      vec2 in_ = max(W - bw, vec2(1e-3)), t = (q - bw * 0.5) / in_ * n, ft = fc / in_ * n, hb = clamp(bw * 0.5 / in_ * n, 0.0, 0.5);
      float pane = twCov(t.x - hb.x, 1.0 - 2.0 * hb.x, ft.x) * twCov(t.y - hb.y, 1.0 - 2.0 * hb.y, ft.y);
      if (bare) pane = 1.0;
      float keepAdd = 1.0 - hole;
      vec3 A = alb * (1.0 - hole) + rev * (hole - back) + t6.rgb * back * (1.0 - pane);
      glass = back * pane;
      // blinds: each window by chance, let down to a chance height; on the inner side of the glass
      float ph = twHash(id * 1.7 + seed + 31.0), lvl = 0.25 + 0.6 * fract(ph * 13.7), yy = q.y / max(W.y, 1e-3), bl = 0.0;
      if (vT5.a > 0.0 && !bare && kind != ${ZONE.shop} && tw_src < 0.5) bl = mix(vT5.a * 0.45, step(ph, vT5.a) * clamp((yy - lvl) / max(fc.y / max(W.y, 1e-3), 0.01) + 0.5, 0.0, 1.0), see);

      // ---- doors: the first one here covers the wall
      float cover = 0.0, dglass = 0.0, dbare = 0.0; vec3 dA = vec3(0.0); vec4 door = vec4(0.0); int dk = -1; vec2 dq = vec2(0.0);
      if (nd > 0) {
        int first = int(TW_ROW(8, int(twRow())).x + 0.5);
        for (int i = 0; i < 4; i++) {
          if (i >= nd) break;
          vec4 D = TW_ROW(0, first + i);
          vec2 a = vec2(vTw.x - D.x, vTw.y - D.y);
          float k = twBox(-0.5 * D.z, 0.5 * D.z, a.x, f.x) * twBox(-0.1, D.w, a.y, f.y);
          if (k > cover) { cover = k; door = D; dq = a; dk = first + i; }
        }
        if (dk >= 0) {
          vec4 D1 = TW_ROW(1, dk); vec3 fc3 = TW_ROW(2, dk).rgb, leaf = TW_ROW(3, dk).rgb;
          int k = int(D1.x + 0.5);
          float n = max(D1.y, 1.0), fw = max(D1.z, 0.03), wd = door.z, hd = door.w, x = dq.x + 0.5 * wd, y = dq.y, fx = f.x, fy = f.y;
          #if !defined(TW_LOW) && !defined(TW_NODEPTH)
            // set back a little: its own sides show
            vec2 s = clamp(d.xy / dz * (k == ${DOOR.open} || k == ${DOOR.stair_down} ? 0.4 : 0.12) * near, vec2(-0.4 * wd, -0.4 * hd), vec2(0.4 * wd, 0.4 * hd));
          #else
            vec2 s = vec2(0.0);
          #endif
          float inside = twBox(max(0.0, -s.x), wd - max(0.0, s.x), x, fx) * twBox(-1.0, hd - max(0.0, s.y), y, fy);
          x += s.x; y += s.y;
          vec3 side = fc3 * 0.55;
          if (k == ${DOOR.open} || k == ${DOOR.stair_down}) { dbare = inside; dA = side * (1.0 - inside); }
          else if (k == ${DOOR.shutter}) {
            float box_ = twBox(hd - 0.28, hd, y, fy);
            vec3 sl = leaf * (1.0 - 0.4 * twCov(y / 0.08, 0.17, fy / 0.08) + 0.12 * twCov(y / 0.08 + 0.35, 0.3, fy / 0.08));
            dA = mix(side, mix(sl, fc3, max(box_, 1.0 - twBox(0.06, wd - 0.06, x, fx))), inside);
          } else {
            float lw = wd / n, lx = x / lw, hl = twBox(0.02, hd - fw, y, fy), gap = twCov(lx + 0.006 / lw, 0.012 / lw, fx / lw);
            float mid = abs(fract(lx) - 0.5) * lw;           // from the middle of the leaf
            bool pair = n > 1.5; float edge = pair ? (mod(floor(lx), 2.0) < 0.5 ? (1.0 - fract(lx)) : fract(lx)) * lw : fract(lx) * lw;       // from the edge that opens
            if (k == ${DOOR.solid}) {
              float knob = twBox(0.07, 0.11, edge, fx) * twBox(0.85, 1.15, y, fy), sunk = twBox(0.0, 0.5 * lw - 0.14, mid, fx) * (twBox(0.2, 0.95, y, fy) + twBox(1.1, hd - 0.2, y, fy));
              vec3 l = mix(leaf * (1.0 - 0.10 * sunk), vec3(0.45), knob);
              dA = mix(side, mix(fc3, mix(l, vec3(0.02), gap), hl), inside);
            } else {
              bool auto_ = k == ${DOOR.glass_auto};
              float st = auto_ ? fw * 0.6 : fw, g = twBox(0.0, 0.5 * lw - st, mid, fx) * twBox(auto_ ? 0.09 : 0.16, hd - fw - st, y, fy);
              float bar = auto_ ? 0.0 : twBox(0.13, 0.165, edge, fx) * twBox(0.75, 1.45, y, fy);
              float line = auto_ ? 0.5 * twBox(1.08, 1.16, y, fy) * g : 0.0;                                       // (the strip on the glass that keeps people from walking into it)
              g *= 1.0 - bar;
              dglass = g * inside * (1.0 - line);
              dA = side * (1.0 - inside) + inside * (mix(fc3, vec3(0.02), gap) * (1.0 - g - bar) + vec3(0.5) * bar + vec3(0.62) * line * g);
            }
          }
        }
      }
      int rk = int(floor(vT4.a + 0.5)), un = rk >= 32 ? rk / 32 : 0; rk -= 32 * un;
      if (un > 0 && ((twOpen >> (un - 1)) & 1) == 1) {
        if (cover > 0.5) { int k = int(TW_ROW(1, dk).x + 0.5); if (k != ${DOOR.solid} && k != ${DOOR.shutter} && k != ${DOOR.stair_down}) discard; }
        else if (glass > 0.5) discard;
      }
      A = mix(A, dA, cover); twAdd *= keepAdd * (1.0 - cover);
      float gw = glass * (1.0 - cover), gdr = dglass * cover, open_ = dbare * cover + (bare ? gw : 0.0);
      if (bare) gw = 0.0;
      float gsum = gw + gdr, blw = gw * bl; gsum -= blw;
      A += vec3(0.50, 0.485, 0.44) * (0.75 + 0.3 * ph) * blw * (1.0 - 0.12 * twCov(yy * W.y * cs.y / 0.05, 0.3, f.y / 0.05));

      #ifdef TW_LOW
        // plain glass, a little of the room's colour behind the fronts of shops
        vec3 g = mix(t7.rgb, vec3(0.30, 0.46, 0.64), 0.22);
        if (rk >= 0 && (kind == ${ZONE.shop} || gdr > 0.0 || open_ > 0.0)) { vec3 m = TW_ROW(6, int(twRooms + 0.5) + rk).rgb; g = mix(g, m, 0.45) * mix(0.6, 1.0, smoothstep(0.9, 2.3, p.y)); twAdd += m * 0.5 * open_; }
        A += g * gsum + (kind == ${ZONE.stair_down} ? vec3(0.17) * (0.55 + 0.45 * twCov(p.y / 0.3, 0.72, f.y / 0.3)) * smoothstep(cs.y, 0.0, p.y) + 0.035 : vec3(0.06)) * open_;      // (a stair going down: steps, dark at the top)
      #else
        if (gsum + blw + open_ > 0.003) {
          bool shop = kind == ${ZONE.shop} || kind == ${ZONE.open} || cover > 0.5;
          vec3 in3 = vec3(0.045, 0.05, 0.055);
          bool down = kind == ${ZONE.stair_down};
          #ifndef TW_NOROOM
          if (dk >= 0 && cover > 0.5) down = down || int(TW_ROW(1, dk).x + 0.5) == ${DOOR.stair_down};
          if (down) in3 = cover > 0.5 ? twDown(vec3(dq.x + 0.5 * door.z, max(dq.y, 0.0), 0.0), vec3(d.xy, dz), door.zw, dist, pix) : twDown(vec3(fract(c.x) * cs.x, p.y, 0.0), vec3(d.xy, dz), vec2(cs.x, cs.y), dist, pix);
          else
          #endif
          if (rk >= 0) {
            vec3 mean = TW_ROW(6, int(twRooms + 0.5) + rk).rgb;
            // behind the front of a shop: one room as wide as the zone; in an office three windows share one; a home or hotel room has one
            float span = shop || (rk > 0 && rk < 8) ? 0.0 : rk == 0 || rk == 9 ? 3.0 : 1.0;
            float wide = span > 0.5 ? cs.x * span : TW_ROW(9, int(twRow())).x - vT0.z, cell = span > 0.5 ? floor(c.x / span) : 0.0;
            float rs = twHash(vec2(cell, id.y) + seed * 0.37 + 5.0), lit = shop && t6.a < 0.02 ? 0.3 : shop && rk > 0 && rk < 8 ? 1.0 : mix(mix(0.35, 1.0, t6.a), rs < t6.a ? 1.0 : 0.35, see);
            float far = smoothstep(0.65, 1.0, dist / max(tw_roomTo, 0.01));
            in3 = mean * lit * (shop ? mix(0.45, 1.1, smoothstep(0.25, 0.95, fract(c.y))) : 1.0);      // (from afar: dark below, the lamps above)
            #ifndef TW_NOROOM
            if (far < 1.0) {
              float y0 = id.y * cs.y, side = 0.0;
              if (nd > 0) { vec4 t8 = TW_ROW(8, int(twRow())); if (id.y < 0.5) y0 = max(0.0, 0.5 * (t8.z + t8.w) - vT0.w); side = TW_ROW(0, int(t8.x + 0.5)).x - vT0.z > wide * 0.503 ? 1.0 : 0.0; }      // (a door is often exactly in the middle: no tie)
              else side = step(0.5, rs);
              vec3 size = vec3(wide, max(id.y * cs.y + cs.y - 0.4 - y0, 2.0), t7.a > 0.5 ? t7.a : 5.0);
              in3 = mix(twRoom(rk, vec3(p.x - cell * wide, p.y - y0, 0.0), vec3(d.xy, dz), size, floor(rs * 97.0), lit, dist, pix, side), in3, far);
            }
            #endif
          }
          // the glass itself: its colour, what is behind it, and the sky in it
          // (by day a room above the street is far darker than the street; milky and very pale panes let nothing through)
          float pale = smoothstep(0.12, 0.34, dot(t7.rgb, vec3(0.3, 0.6, 0.1)));
          in3 *= shop ? 0.72 : rk > 0 && rk < 8 ? 0.42 : 0.26;
          float clear_ = shop ? 0.88 : 0.62 * (1.0 - 0.9 * pale);
          vec3 g = mix(t7.rgb * 0.75, in3 * mix(vec3(1.0), t7.rgb / max(max(t7.r, max(t7.g, t7.b)), 0.02), shop ? 0.12 : 0.4), clear_) * (shop ? 1.0 : 0.88 + 0.24 * h);
          float k = (shop ? 0.08 + 0.55 * fr : 0.12 + 0.60 * fr) * mix(0.35, 1.0, smoothstep(0.008, 0.028, dot(t7.rgb, vec3(0.3, 0.6, 0.1)))) * (rk == 10 ? 0.45 : 1.0);      // (glass covered with black film hardly mirrors)
          vec3 sky = twMirror(d, vTw.y, h) * (shop ? vec3(1.0) : mix(vec3(0.9), t7.rgb / max(max(t7.r, max(t7.g, t7.b)), 0.02), 0.35));
          twAdd += mix(g, sky, k) * gsum + in3 * open_;
          if (blw > 0.0) { twAdd += sky * k * 0.45 * blw; A -= vec3(0.44) * k * 0.45 * blw; }
        }
      #endif
      alb = max(A, vec3(0.0));
    }
    diffuseColor.rgb = alb;
  }`;
const BODY_OUT = /* glsl */`outgoingLight += twAdd;
  if (tw_src > 0.5) {
    float s = floor(vT5.a + 0.5);
    outgoingLight = mix(outgoingLight, s < 0.5 ? vec3(0.05, 0.75, 0.25) : s < 1.5 ? vec3(0.10, 0.35, 0.95) : s < 2.5 ? vec3(0.95, 0.75, 0.05) : vec3(0.95, 0.15, 0.10), 0.5);
  }
  #include <opaque_fragment>`;
function patchBody(sh, U) {
  sh.uniforms.twTable = U.map; sh.uniforms.twRooms = U.rooms; sh.uniforms.twOpen = U.open;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', BODY_VERT + '\nuniform float tw_src;\nvarying float vRow;').replace('#include <begin_vertex>', BODY_VERT_MAIN + '\nvRow = twZone;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', BODY_HEAD.replace('#define TW_ROW', 'varying float vRow;\n  float twRow() { return floor(vRow + 0.5); }\n  #define TW_ROW'))
    .replace('#include <clipping_planes_fragment>', DISSOLVE).replace('#include <color_fragment>', BODY_COLOR).replace('#include <opaque_fragment>', BODY_OUT);
}
// (its front sides throw the shadow, not the backs as usual: under a canopy that is 20 cm thick the sun would shine through on the uppermost hand's breadth of the wall)
const bodyMaterial = () => { const m = material('body', { shadowSide: THREE.FrontSide }, patchBody); m.userData.rooms = { value: 0 }; m.userData.open = { value: 0 }; return m; };

// ---- boards and screens
const softly = (renderer) => { try { return !low && renderer.getContext().getContextAttributes().antialias; } catch (e) { return false; } };     // can edges inside a triangle be smooth?
function patchBoard(sh, U, renderer) {
  const soft = softly(renderer);
  sh.uniforms.twLetters = U.map;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 twAt;\nattribute vec3 twFg;\nattribute vec3 twBg;\nattribute vec4 twKind;\nvarying highp vec2 vLt;\nvarying highp vec4 vAt;\nvarying vec3 vFg;\nvarying vec3 vBg;\nvarying vec4 vKd;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLt = uv; vAt = twAt; vFg = twFg; vBg = twBg; vKd = twKind;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', /* glsl */`#include <common>
      uniform sampler2D twLetters;
      varying highp vec2 vLt; varying highp vec4 vAt; varying vec3 vFg; varying vec3 vBg; varying vec4 vKd;
      vec3 twAdd = vec3(0.0);
      ${HELP}
      // a big screen: slow fields of quiet colour, from the place on it (0 … 1) and the time alone
      vec3 twScreen(vec2 p, vec2 m, float kind, float seed) {
        float t = tw_time * 0.22 + seed * 40.0, k, l = max(m.x, m.y);
        vec2 q = p * m / l;                                                                                        // (the same waves on a wide and on a high one)
        if (kind < 0.5) k = q.y * 2.6 + sin(q.x * 2.6 + t * 0.7) * 0.5 - t * 0.35;                                 // broad waves rising
        else if (kind < 1.5) k = q.x * 1.9 + q.y * 1.3 - t * 0.4;                                                  // slanting bands
        else if (kind < 2.5) k = q.x * 3.4 - t * 0.6;                                                              // upright bands passing by
        else k = length(q - vec2(0.5 + 0.3 * sin(t * 0.31), 0.25 + 0.2 * cos(t * 0.23))) * 2.8 - t * 0.35;         // rings going out
        float a = 0.5 + 0.5 * sin(k * 3.1416), b = 0.5 + 0.5 * sin(k * 1.3 + 1.7 + seed * 9.0), c = 0.5 + 0.5 * sin(t * 0.17 + q.x * 1.4 + seed * 5.0);
        vec3 col = mix(mix(vec3(0.012, 0.03, 0.10), vec3(0.02, 0.13, 0.22), b), mix(vec3(0.05, 0.26, 0.38), vec3(0.42, 0.20, 0.13), c), smoothstep(0.05, 0.95, a));
        return col;
      }`)
    .replace('#include <clipping_planes_fragment>', DISSOLVE)
    .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        vec2 m = vAt.xy, s = max(vAt.zw, vec2(0.01)), f = vec2(twPix(m.x), twPix(m.y));
        if (vKd.x > 0.5 && vKd.x < 1.5) {
          float rim = 0.02, on = twBox(rim, s.x - rim, m.x, f.x) * twBox(rim, s.y - rim, m.y, f.y);
          float lamp = 1.0 - 0.35 * (1.0 - twCov(m.x / 0.02, 0.7, f.x / 0.02) * twCov(m.y / 0.02, 0.7, f.y / 0.02)) * twSee(max(f.x, f.y) / 0.02);      // (the single lamps, from close by)
          twAdd = (twScreen(m / s, s, floor(vKd.z + 0.5), floor(vKd.w * 64.0 + 0.5) / 64.0) * 0.8 + 0.02) * on * lamp;
          diffuseColor.rgb = mix(vec3(0.022), vec3(0.035), on);
        } else {
          highp vec2 px = vLt * vec2(textureSize(twLetters, 0));
          float k = texture2D(twLetters, vLt).r, e = max(length(dFdx(px)), length(dFdy(px)));
          k = clamp((k - 0.5) / clamp(e, 0.10, 1.0) + 0.5, 0.0, 1.0);                       // (closer than the picture is fine: edges one pixel wide instead of a blur)
          vec3 c = mix(vBg, vFg, k);
          if (vKd.x > 1.5) {
            k = clamp((k - 0.5) * 1.15 + 0.5, 0.0, 1.0); diffuseColor.a = k; if (k < 0.02) discard;
            c = vFg;
          } else {
            if (vKd.z > 0.5 && vKd.x < 0.5) {                                              // a place for advertisements: standing fields of quiet colour, no picture, no word
              vec2 q = m / max(s.x, s.y); float t = vKd.w * 6.2832, l = dot(vBg, vec3(0.3, 0.6, 0.1)), y = m.y / s.y;
              vec3 a = 0.5 + 0.5 * cos(t + vec3(0.0, 1.9, 3.8)), hue = mix(vBg, mix(vec3(0.13, 0.20, 0.27), vec3(0.42, 0.27, 0.22), a.x) * mix(vec3(1.0), 0.6 + 0.8 * a, 0.4), l > 0.25 ? 1.0 : 0.35);
              float wave = smoothstep(-0.12, 0.12, sin(q.x * 3.1 + q.y * 2.3 + t) * 0.35 + (y - 0.42)), low_ = 1.0 - smoothstep(0.17 - f.y / s.y, 0.17 + f.y / s.y, y);
              c = mix(hue, mix(hue, vBg, 0.72), wave); c = mix(c, vBg * 0.92, low_);
            }
            float edge = 1.0 - twBox(0.035, s.x - 0.035, m.x, f.x) * twBox(0.035, s.y - 0.035, m.y, f.y);
            c *= 1.0 - 0.38 * edge;
          }
          diffuseColor.rgb = c;
          twAdd = c * mix(0.22, 0.60, vKd.y);
        }
      }`)
    .replace('#include <opaque_fragment>', 'outgoingLight += twAdd;\n#include <opaque_fragment>');
}
// (blended, not by coverage: single letters keep smooth edges from afar, also where the canvas has none. Boards are opaque, so the order does not matter)
const boardMaterial = () => material('board', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, transparent: true }, patchBoard);

// ---- small parts: boxes, set out in the vertex program
function patchSmall(sh, U, renderer) {
  const soft = softly(renderer);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec3 twAt; attribute vec3 twTurn; attribute vec3 twSize; attribute vec3 twRgb; attribute vec4 twWhat;
      varying vec3 vC; varying highp vec3 vQ; varying vec3 vS; varying vec4 vW; varying vec3 vSide; varying vec3 vAxis; varying vec3 vFace;`)
    .replace('#include <beginnormal_vertex>', `
      vec3 twN = vec3(twTurn.x, 0.0, twTurn.y), twR = vec3(twTurn.y, 0.0, -twTurn.x), twU = vec3(0.0, cos(twTurn.z), 0.0) - twR * sin(twTurn.z);
      twR = twR * cos(twTurn.z) + vec3(0.0, sin(twTurn.z), 0.0);
      vec3 objectNormal = twR * normal.x + twU * normal.y + twN * normal.z;`)
    .replace('#include <begin_vertex>', `
      vec3 transformed = twAt + twR * (position.x * twSize.x) + twU * (position.y * twSize.y) + twN * (position.z * twSize.z);
      // (at the end of the distance it is seen from it shrinks away)
      float twFar = distance((modelMatrix * vec4(twAt, 1.0)).xyz, cameraPosition);
      transformed = mix(twAt - twN * (0.5 * twSize.z), transformed, 1.0 - smoothstep(0.88, 1.0, twFar / max(twWhat.z, 1.0)));
      vC = twRgb; vQ = position * twSize; vS = twSize; vW = twWhat; vFace = normal;
      vSide = normalMatrix * twR; vAxis = normalMatrix * twN;`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vC; varying highp vec3 vQ; varying vec3 vS; varying vec4 vW; varying vec3 vSide; varying vec3 vAxis; varying vec3 vFace;
      vec3 twAdd = vec3(0.0);
      ${HELP}`)
    .replace('#include <clipping_planes_fragment>', DISSOLVE)
    .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        int kind = int(vW.x + 0.5);
        vec3 c = vC;
        vec2 q = vQ.xy, h = vS.xy * 0.5, f = vec2(twPix(vQ.x), twPix(vQ.y));
        bool front = vFace.z > 0.5;
        if (kind == ${SMALL.ac_unit}) {
          if (front) {                                    // the round grille with the fan behind it, off the middle to the left
            float r = min(h.y * 0.86, h.x * 0.62), a = length(q + vec2(h.x - r - 0.05 * vS.x, 0.0)), fa = max(f.x, f.y);
            float on = clamp((r - a) / fa + 0.5, 0.0, 1.0), ring = twCov(a / 0.045, 0.35, fa / 0.045);
            c = mix(c, mix(vec3(0.03), c * 0.75, ring), on);
            c *= 1.0 - 0.25 * (1.0 - twBox(-h.x + 0.02, h.x - 0.02, q.x, f.x) * twBox(-h.y + 0.02, h.y - 0.02, q.y, f.y));
          } else if (abs(vFace.x) > 0.5) c *= 1.0 - 0.35 * twCov(q.y / 0.05, 0.4, f.y / 0.05) * twBox(-h.y * 0.7, h.y * 0.7, q.y, f.y);
        } else if (kind == ${SMALL.frame}) {              // hollow: a border as wide as a hand
          float b = min(0.07, 0.25 * min(vS.x, vS.y));
          if (abs(vFace.z) > 0.5 && abs(q.x) < h.x - b && abs(q.y) < h.y - b) discard;
        } else if (kind == ${SMALL.rail}) {               // a bar on top, posts below; from afar their mean tone
          if (abs(vFace.z) > 0.5 && vS.y > 0.3) {
            float bar = max(twBox(h.y - 0.05, h.y + 0.1, q.y, f.y), max(twCov((q.x + h.x) / 0.13, 0.16, f.x / 0.13), twBox(-h.y + 0.05, -h.y + 0.09, q.y, f.y)));
            ${soft ? 'diffuseColor.a = bar; if (bar < 0.1) discard;' : 'if (f.x < 0.07) { if (bar < 0.45) discard; } else c *= 0.35 + 0.65 * bar;'}
          } else if (abs(vFace.x) > 0.5 && vS.y > 0.3 && q.y < h.y - 0.05 && vS.z > 0.08) discard;
        } else if (kind == ${SMALL.antenna}) {            // a mast with cross bars
          if (abs(vFace.y) < 0.5) {
            float x = abs(vFace.z) > 0.5 ? q.x : vQ.z, on = max(twBox(-0.03, 0.03, x, twPix(x)), twCov((h.y - q.y) / 0.35, 0.12, f.y / 0.35) * step(-0.1 * h.y, q.y));
            ${soft ? 'diffuseColor.a = on; if (on < 0.1) discard;' : 'if (on < 0.4) discard;'}
          } else discard;
        } else if (kind == ${SMALL.lamp}) {
          float on = (front || vFace.y < -0.5) ? smoothstep(0.62, 0.68, vC.g) : 0.0;      // (a pale one is a lamp that is on; a dark housing: a floodlight, off by day)
          if (front) c = mix(c, vec3(0.42, 0.46, 0.50), 0.6 * twBox(-h.x + 0.03, h.x - 0.03, q.x, f.x) * twBox(-h.y + 0.03, h.y - 0.03, q.y, f.y));
          twAdd = vec3(1.25, 1.17, 1.0) * on; c *= 1.0 - 0.8 * on;
        } else if (kind == ${SMALL.handle}) c = mix(c, vec3(0.55), 0.4);
        diffuseColor.rgb = c;
      }`)
    .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (int(vW.x + 0.5) == ${SMALL.pipe} && abs(vFace.y) < 0.5) {      // round
        vec3 pz = normalize(vAxis), px = normalize(vSide); vec2 a = vQ.xz / max(vS.xz * 0.5, vec2(1e-3));
        normal = normalize(px * a.x + pz * (abs(vFace.x) > 0.5 ? a.y : sqrt(max(1.0 - a.x * a.x, 0.0))));
      }`)
    .replace('#include <opaque_fragment>', 'outgoingLight += twAdd;\n#undef OPAQUE\n#include <opaque_fragment>');      // (three.js would set the coverage in alpha back to 1)
}

const smallMaterial = () => material('small', { alphaToCoverage: true }, patchSmall);

/** The table of a tile as a texture without filtering: row = zone, js/densemake.js TEXELS wide; the kinds of rooms follow below. */
export function tableTexture(t) {
  if (!rows) rows = roomRows();
  const data = new Float32Array(t.w * 4 * (t.h + ROOM.length));
  data.set(t.data); data.set(rows, t.w * 4 * t.h);
  const tex = new THREE.DataTexture(data, t.w, t.h + ROOM.length, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}
/** The letters of a tile ({ w, h, data }, null: boards without any). */
export function letterTexture(L) {
  const tex = L ? new THREE.DataTexture(L.data, L.w, L.h, THREE.RedFormat) : new THREE.DataTexture(new Uint8Array(16), 4, 4, THREE.RedFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

/** The body of a tile → Mesh. dispose(mesh) gives everything back. */
export function bodyMesh(body, table) {
  const geo = new THREE.BufferGeometry();
  attr(geo, 'position', body.pos, 3); attr(geo, 'normal', body.nrm, 3, true); attr(geo, 'uv', body.uv, 2); attr(geo, 'twZone', body.zone, 1);
  const mat = bodyMaterial();
  mat.userData.map.value = tableTexture(table); mat.userData.rooms.value = table.h;
  return new THREE.Mesh(geo, mat);
}
/** Boards and screens of a tile → Mesh. */
export function boardMesh(b, letters) {
  const geo = new THREE.BufferGeometry();
  attr(geo, 'position', b.pos, 3); attr(geo, 'normal', b.nrm, 3, true); attr(geo, 'uv', b.uv, 2);
  attr(geo, 'twAt', b.at, 4); attr(geo, 'twFg', b.fg, 3); attr(geo, 'twBg', b.bg, 3); attr(geo, 'twKind', b.kind, 4);
  geo.setIndex(new THREE.BufferAttribute(b.index, 1));
  const mat = boardMaterial();
  mat.userData.map.value = letterTexture(letters);
  return new THREE.Mesh(geo, mat);
}
/** One mesh with room for `cap` small parts, for all tiles together: mesh.userData.data takes SMALL_N numbers for each (at: x and z from mesh.position). */
export function smallMesh(cap) {
  const geo = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(1, 1, 1), data = new Float32Array(cap * SMALL_N);
  geo.setIndex(box.index); geo.setAttribute('position', box.attributes.position); geo.setAttribute('normal', box.attributes.normal);
  const buf = new THREE.InstancedInterleavedBuffer(data, SMALL_N); buf.setUsage(THREE.DynamicDrawUsage);
  for (const [name, n, at] of [['twAt', 3, 0], ['twTurn', 3, 3], ['twSize', 3, 6], ['twRgb', 3, 9], ['twWhat', 4, 12]]) geo.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, n, at));
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, smallMaterial());
  mesh.frustumCulled = false; mesh.visible = false; mesh.userData.data = data;
  return mesh;
}
/** The first n places of smallMesh have been written anew. */
export function smallFilled(mesh, n) {
  const buf = mesh.geometry.attributes.twAt.data;
  mesh.geometry.instanceCount = n; mesh.visible = n > 0;
  buf.clearUpdateRanges(); buf.addUpdateRange(0, n * SMALL_N); buf.needsUpdate = true;
}
export function dispose(mesh) {
  mesh.geometry.dispose();
  const map = mesh.material.userData.map;
  if (map.value) { map.value.dispose(); map.value = null; }
  mesh.material.dispose();
}

/** 'low' | 'mid' | 'high', at the start and whenever it changes. */
export function setQuality(name) {
  low = name === 'low';
  shared.roomTo.value = low ? 0 : name === 'high' ? 100 : 60;
  shared.depthTo.value = low ? 0 : name === 'high' ? 200 : 130;      // (deep ribs and recesses hide the glass at an angle: that is seen from across the square)
  for (const mat of all) if (('TW_LOW' in mat.defines) !== low) { if (low) mat.defines.TW_LOW = ''; else delete mat.defines.TW_LOW; mat.needsUpdate = true; }
}
/** One material of each kind, made once: their programs are prepared behind the title (js/programs.js). */
let made = null;
export const coming = () => made || (made = [bodyMaterial(), boardMaterial(), smallMaterial()]);
