// Walking into the dressed buildings (?dense=1): draws the rooms of js/denseplan.js and answers where the player and his camera may be in them.
// Made and called by js/dense.js only; js/player.js and js/camera.js ask through G.dense. Contract: .github/dev-notes/dense/INTERIORS.md
//
// A room is OPEN when it has been copied into the two meshes, the ground under it fits, and the player is near (REACH). Then, and only then, all of it is
// there at once: it is drawn, the wall of its building has holes (twOpen, js/densemat.js), and one can go in. In every other case the building is what it
// was: glass with a calculated room behind it, and solid.
// Where one can stand is the polygon of the room, R smaller, and a strip through each door to WAY in front of it, without the furniture. In front of the door
// the rules of js/world.js hold as well: what is free there is free.
import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js?v=11';
import { floorAt, FROM, DOOR_N, SOLID_N, LEAF_N, PAT } from './denseplan.js?v=11';
import { shared, HELP } from './densemat.js?v=11';

const REACH = { low: 45, mid: 80, high: 80 };   // m to the player: so near a room is open
const R0 = 0.35;               // m: the player
const WAY = 0.9;               // m in front of a door that belong to the room
const LIFT = 0.2;              // m: so much a floor is raised for ground that is higher than expected; more: the room stays shut
const LEAST = 2.6;             // m under the ceiling
const STEP = 0.18;             // m: the highest step at a door
const WEAVE = 0.45;            // m behind the front of a door
const TALL = 1;                // m: somebody with his feet further from the floor is not in this room
const LENS = 0.2;              // m between the camera and a wall
const CROSS = 0.35;            // s: so long the camera takes to come after him through a door
const PIVOT_H = 1.5, PROBE_R = 0.32;      // m: as in js/camera.js
const HIGH = 1.85;             // m: furniture so high stops the camera like a wall: from just above it, its top would hide him
const LEAVES = 32;

// ---- what they are drawn with
const paint = (kind, opts, vert, frag) => {
  const mat = new THREE.MeshBasicMaterial(opts);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.twSlide = slide;
    for (const k in shared) sh.uniforms['tw_' + k] = shared[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 twNrm; attribute vec4 twCol; varying vec4 vN; varying vec4 vC;\n' + vert[0]).replace('#include <begin_vertex>', '#include <begin_vertex>\nvN = twNrm; vC = twCol;\n' + vert[1]);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vN; varying vec4 vC;\n' + frag[0]).replace('#include <color_fragment>', frag[1]);
  };
  mat.customProgramCacheKey = () => 'tw-dense-' + kind;
  return mat;
};
const slide = { value: Array.from({ length: LEAVES }, () => new THREE.Vector2()) };      // [0]: what does not move
// Light from the ceiling: things are as bright as they lie open to it, darker towards the floor. No sun and no shadow in here.
const roomMaterial = () => paint('room', {}, ['attribute vec4 twPat; varying highp vec4 vP;', 'vP = twPat;'], [/* glsl */`varying highp vec4 vP;
  ${HELP.replace('uniform float twFade;', '')}
  vec3 twTint(float a) { return a < 0.26 ? vec3(0.58, 0.14, 0.10) : a < 0.42 ? vec3(0.72, 0.48, 0.13) : a < 0.60 ? vec3(0.12, 0.23, 0.48) : a < 0.86 ? vec3(0.68, 0.66, 0.61) : vec3(0.16, 0.38, 0.24); }
  // goods in places of w × h metres, \`row\` of the same kind side by side: each kind has its own colour and size. neck: narrow above (bottles)
  vec3 twGoods(vec3 c, vec2 p, vec2 f, vec2 m, float full, float own, float k, float row, float neck) {
    vec2 q = p / m, g = f / m; float see = twSee(max(g.x, g.y)), a = twHash(floor(vec2(q.x / row, q.y)) + k * 7.0 + 0.5), b = fract(a * 7.3), d = fract(a * 3.7);
    vec3 t = mix(vec3(0.30, 0.27, 0.24), mix(vec3(0.46, 0.43, 0.39), twTint(a), own) * (0.4 + 0.75 * b), see);
    if (neck > 0.0) t = mix(c * 0.7, mix(c, twTint(a) * 1.5, own) * (0.65 + 0.5 * b), see);      // (light glass and labels, in the colours of the shop)
    float on = twCov(q.x, mix(full, full * (0.8 + 0.25 * b), see), g.x) * twCov(q.y - 0.06, mix(0.72, 0.55 + 0.33 * d, see), g.y), board = twCov(q.y, 0.06, g.y);
    if (neck > 0.0) on *= 1.0 - see * step(0.28 + 0.2 * d, fract(q.y)) * step(neck * 0.5, abs(fract(q.x) - 0.5 * full));
    float tag = 0.0;
    if (row > 3.5 && row < 4.5) {                  // packages: a light label or a stripe across, and small tags on the edge of the board
      t = mix(t * 1.25, a < 0.5 ? vec3(0.74, 0.73, 0.68) : t * 0.45, 0.75 * see * twBox(0.36, a < 0.5 ? 0.66 : 0.52, fract(q.y) / (0.55 + 0.33 * d), g.y));
      tag = see * twCov(q.x / 2.0 + 0.2, 0.42, g.x * 0.5) * step(0.35, twHash(floor(vec2(q.x / 2.0 + 0.2, q.y)) + k));
    } else if (row > 1.5) t *= 1.0 - 0.3 * see * twBox(0.45, 0.62, fract(q.y) / (0.55 + 0.33 * d), g.y);      // (a band across the packing)
    return mix(mix(c * 0.26, t, on), mix(c, vec3(0.80, 0.62, 0.10), tag * 0.8), board);
  }`, /* glsl */`
  {
    vec3 c = pow(vC.rgb, vec3(2.2)); int kind = int(vP.x + 0.5);
    vec2 p = vP.yz, f = vec2(twPix(vP.y), twPix(vP.z)); float k = floor(vP.w + 0.5), g = max(f.x, f.y);
    float lamp = 0.0;
    if (kind == ${PAT.shelves}) c = twGoods(c, p, f, vec2(0.12, 0.36), 0.94, 0.86, k, 4.0, 0.0);
    else if (kind == ${PAT.books}) c = twGoods(c, p, f, vec2(0.05, 0.30), 0.94, 0.70, k, 1.0, 0.0);
    else if (kind == ${PAT.bottles}) c = twGoods(c, p, f, vec2(0.10, 0.30), 0.66, 0.45, k, 5.0, 0.24);
    else if (kind == ${PAT.cakes}) {               // a lit case: pieces of cake in rows on white boards, each kind with its own top
      vec2 q = p / vec2(0.15, 0.30), h = f / vec2(0.15, 0.30); float see = twSee(max(h.x, h.y)), a = twHash(floor(vec2(q.x / 3.0, q.y)) + k), y = fract(q.y);
      vec3 body = a < 0.3 ? vec3(0.20, 0.09, 0.045) : a < 0.65 ? vec3(0.78, 0.62, 0.38) : vec3(0.80, 0.74, 0.62), top = a < 0.2 ? vec3(0.62, 0.05, 0.06) : a < 0.45 ? vec3(0.84, 0.80, 0.70) : a < 0.7 ? vec3(0.70, 0.22, 0.24) : a < 0.85 ? vec3(0.32, 0.42, 0.12) : vec3(0.74, 0.44, 0.06);
      vec3 t = mix(mix(vec3(0.62, 0.48, 0.34), mix(body, top, step(0.34, y)), see), vec3(0.62, 0.48, 0.34), 1.0 - see);
      c = mix(mix(vec3(0.66, 0.60, 0.50), t, twCov(q.x, 0.74, h.x) * twCov(q.y - 0.09, 0.36, h.y)), vec3(0.80, 0.79, 0.76), twCov(q.y, 0.08, h.y));
    }
    else if (kind == ${PAT.pictures}) {
      vec2 q = p / vec2(1.6, 1.0), h = f / vec2(1.6, 1.0); float a = twHash(floor(q) + k), on = twCov(q.x - 0.12, 0.76, h.x) * twCov(q.y - 0.1, 0.8, h.y);
      vec3 t = mix(vec3(0.34), twHue(a), 0.35) * (0.45 + 0.4 * smoothstep(0.3, 0.7, fract(q.y) + 0.25 * sin(q.x * 5.0 + a * 9.0)));
      c = mix(c, t, on);
    } else if (kind == ${PAT.tiles}) {
      vec2 q = p / 0.6, h = f / 0.6; float see = twSee(max(h.x, h.y));
      c *= (1.0 - 0.16 * (1.0 - twCov(q.x, 0.985, h.x) * twCov(q.y, 0.985, h.y))) * (1.0 + 0.05 * (twHash(floor(q)) - 0.5) * see);
    } else if (kind == ${PAT.boards}) {
      vec2 q = vec2(p.x / 0.14, p.y / 1.8), h = f / vec2(0.14, 1.8); q.y += 0.37 * floor(q.x); float see = twSee(max(h.x, h.y));
      c *= (1.0 - 0.35 * (1.0 - twCov(q.x, 0.95, h.x))) * (1.0 + 0.22 * (twHash(floor(q) + 3.0) - 0.5) * see);
    } else if (kind == ${PAT.lamp}) lamp = 1.0;
    else if (kind == ${PAT.lattice}) c *= 1.0 - 0.45 * twCov(p.y / 0.08, 0.2, f.y / 0.08);
    else if (kind == ${PAT.cloth}) {
      float q = p.x / 0.09, h = f.x / 0.09, see = twSee(h), a = twHash(vec2(floor(q), k));
      c = mix(vec3(0.20, 0.19, 0.19), mix(vec3(0.42), twTint(a), 0.45) * (0.15 + 0.85 * fract(a * 5.3)), see) * (1.0 - 0.45 * (1.0 - twCov(q, 0.82, h)));
    } else if (kind == ${PAT.steps}) c *= 1.0 - 0.5 * twCov(p.y / 0.18, 0.14, f.y / 0.18);
    vec3 n = vN.xyz; float up = max(n.y, 0.0), low_ = abs(n.y) > 0.5 ? 1.0 : mix(0.64, 1.0, smoothstep(0.0, 0.42, vN.w)) * mix(1.0, 0.84, smoothstep(0.78, 1.0, vN.w)) * (kind == 0 && vN.w < 0.028 ? 0.55 : 1.0), down = n.y < -0.5 ? 0.20 : 0.0;      // (the ceiling: light thrown back by the floor)
    c *= vC.a * 1.992 * mix((0.68 + 0.22 * up + 0.11 * abs(n.x) + down) * low_ * 0.86, 1.5, lamp);
    diffuseColor.rgb = c;
  }`]);
// glass and door leaves: one layer, whatever is behind it shows through; more sky in it the flatter one looks
const paneMaterial = () => paint('pane', { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }, ['attribute float twLeaf; uniform vec2 twSlide[' + LEAVES + ']; varying highp vec3 vE;', 'transformed.xz += twSlide[int(twLeaf + 0.5)]; vE = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;'], ['varying highp vec3 vE;', /* glsl */`
  {
    vec3 c = pow(vC.rgb, vec3(2.2)); float a = vC.a;
    if (abs(vN.y) > 0.5) c = vec3(0.012, 0.010, 0.008);      // (a soft shadow on the floor, or under the ceiling)
    else if (a < 0.9) {
      float d = abs(dot(normalize(vE), normalize(vN.xyz))), k = pow(1.0 - d, 3.0) * 0.6;
      c = mix(c, vec3(0.36, 0.45, 0.54), clamp(0.35 + k, 0.0, 1.0)); a = mix(a, 0.72, k);
    }
    diffuseColor = vec4(c, a);
  }`]);
let made = null;
const both = () => made || (made = [roomMaterial(), paneMaterial()]);
/** Their programs are prepared behind the title. */
export const roomMaterials = both;

// ---- one mesh for all rooms: places of its corners are given out and taken back
class Store {
  constructor(name, mat, form, order) {
    this.form = form; this.used = []; this.cap = 0; this.a = {};
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.name = name;
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.castShadow = this.mesh.receiveShadow = false; this.mesh.renderOrder = order;
  }
  /** A place for n corners → { at, n } */
  take(n) {
    let at = 0;
    for (const s of this.used) { if (s.at - at >= n) break; at = s.at + s.n; }
    if (at + n > this.cap) this._grow(at + n);
    const s = { at, n }, k = this.used.findIndex((q) => q.at >= at + n);
    if (k < 0) this.used.push(s); else this.used.splice(k, 0, s);
    return s;
  }
  give(s) { const k = this.used.indexOf(s); if (k >= 0) this.used.splice(k, 1); }
  /** There will be n more corners. */
  reserve(n) { let e = 0; for (const s of this.used) e = Math.max(e, s.at + s.n); if (e + n > this.cap) this._grow(e + n, 1); }
  _grow(n, by = 1.2) {
    this.cap = Math.ceil(n * by);
    const g = new THREE.BufferGeometry();
    for (const [name, T, size, norm] of this.form) {
      const a = new T(this.cap * size); if (this.a[name]) a.set(this.a[name]);
      this.a[name] = a; const b = new THREE.BufferAttribute(a, size, !!norm); g.setAttribute(name, b);
    }
    this.mesh.geometry.dispose(); this.mesh.geometry = g; this.fresh = true;
  }
  changed(s) { for (const [name, , size] of this.form) { const b = this.mesh.geometry.attributes[name]; b.addUpdateRange(s.at * size, s.n * size); b.needsUpdate = true; } }
  /** What of it is drawn: [[place, index], …] */
  draw(L) {
    let n = 0; for (const [, I] of L) n += I.length;
    const g = this.mesh.geometry; let b = g.index;
    if (!b || b.array.length < n) { b = new THREE.BufferAttribute(new (this.cap > 65535 ? Uint32Array : Uint16Array)(Math.ceil(n * 1.2)), 1); g.setIndex(b); }
    let o = 0; for (const [s, I] of L) for (let j = 0; j < I.length; j++) b.array[o++] = I[j] + s.at;
    b.needsUpdate = true; g.setDrawRange(0, n); this.mesh.visible = n > 0; this.fresh = false;
    return n / 3;
  }
  bytes() { let n = 0; const g = this.mesh.geometry; for (const k in g.attributes) n += g.attributes[k].array.byteLength; return n + (g.index ? g.index.array.byteLength : 0); }
}

const src = (f) => [[13, 191, 64], [13, 191, 64], [242, 191, 13], [26, 89, 242], [242, 38, 26]][f] || [242, 38, 26];      // (the colours of ?densesrc=1 in js/densemat.js; in the order of FROM)

/** The room as it stands in the world: E. All its lengths and places are measured from the building's `at` (x, z) and from the foot of its model (y). */
function entry(t, D, R) {
  const at = D.recs[R.rec].at, P = R.poly, n = P.length / 2, edges = [];
  let turn = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; turn += P[i * 2] * P[j * 2 + 1] - P[j * 2] * P[i * 2 + 1]; }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = P[j * 2] - P[i * 2], dz = P[j * 2 + 1] - P[i * 2 + 1], l = Math.hypot(dx, dz);
    if (l < 1e-3) continue;
    const s = turn > 0 ? 1 : -1, nx = -dz / l * s, nz = dx / l * s;
    edges.push([nx, nz, nx * P[i * 2] + nz * P[i * 2 + 1]]);
  }
  const doors = [];
  for (let o = 0; o < R.doors.length; o += DOOR_N) { const d = R.doors; doors.push({ x: d[o], z: d[o + 1], nx: d[o + 2], nz: d[o + 3], w: d[o + 4], h: d[o + 5], thick: d[o + 8], leaf: d[o + 9], from: d[o + 10], open: 0, idle: 9, leaves: [] }); }
  const X = [], Z = [];
  for (let i = 0; i < n; i++) { X.push(P[i * 2]); Z.push(P[i * 2 + 1]); }
  for (const d of doors) for (const s of [-1, 1]) { X.push(d.x + d.nx * WAY - d.nz * s * d.w / 2, d.x - d.nz * s * d.w / 2); Z.push(d.z + d.nz * WAY + d.nx * s * d.w / 2, d.z + d.nx * s * d.w / 2); }
  return { id: R.id, t, D, R, at, edges, doors, ax: at[0], az: at[1], box: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)],
    seat: NaN, S: R, ground: false, shut: null, slot: null, pane: null, open: false, said: false };
}
// how far x, z lies inside the polygon (< 0: outside)
const within = (E, x, z) => { let m = Infinity; for (const e of E.edges) { const d = e[0] * x + e[1] * z - e[2]; if (d < m) m = d; } return m; };
const across = (d, x, z) => (x - d.x) * -d.nz + (z - d.z) * d.nx, ahead = (d, x, z) => (x - d.x) * d.nx + (z - d.z) * d.nz;
// the door in whose strip x, z lies, `by` metres from its sides, from `back` behind the wall to WAY in front of the building
function doorAt(E, x, z, by = 0, back = 0) { for (const d of E.doors) { const n = ahead(d, x, z); if (n <= WAY && n >= -d.thick - back && Math.abs(across(d, x, z)) <= d.w / 2 - by) return d; } return null; }
// the nearest point where the walls let somebody of radius r be → distance to it, the point in Q
const Q = { x: 0, z: 0 };
function toWay(E, x, z, r) {
  let px = x, pz = z;
  for (let i = 0; i < 8; i++) {
    let m = -1e-9, w = null;
    for (const e of E.edges) { const d = e[0] * px + e[1] * pz - e[2] - r; if (d < m) { m = d; w = e; } }
    if (!w) break;
    px -= w[0] * m; pz -= w[1] * m;
  }
  let best = Math.hypot(px - x, pz - z); Q.x = px; Q.z = pz;
  if (best < 1e-6) return 0;
  for (const d of E.doors) {
    const s = across(d, x, z), n = ahead(d, x, z), hw = Math.max(d.w / 2 - r, 0.02), s1 = Math.max(-hw, Math.min(hw, s)), n1 = Math.max(-d.thick - r - 0.1, Math.min(WAY, n)), l = Math.hypot(s1 - s, n1 - n);
    if (l < best) { best = l; Q.x = d.x + d.nx * n1 - d.nz * s1; Q.z = d.z + d.nz * n1 + d.nx * s1; }
  }
  return best;
}
// how deep somebody of radius r at x, z is in a piece of furniture; the push out of it in Q
function inThings(E, x, z, r) {
  const S = E.R.solids;
  let most = 0;
  for (let o = 0; o < S.length; o += SOLID_N) {
    const dx = x - S[o], dz = z - S[o + 1], ux = S[o + 2], uz = S[o + 3], a = dx * ux + dz * uz, b = -dx * uz + dz * ux, ea = Math.abs(a) - S[o + 4], eb = Math.abs(b) - S[o + 5];
    if (ea >= r || eb >= r) continue;
    let d, pa = 0, pb = 0;
    if (ea > 0 && eb > 0) { const l = Math.hypot(ea, eb); d = r - l; if (d <= 0) continue; pa = Math.sign(a) * ea / l * d; pb = Math.sign(b) * eb / l * d; }
    else if (ea > eb) { d = r - ea; pa = (a < 0 ? -1 : 1) * d; } else { d = r - eb; pb = (b < 0 ? -1 : 1) * d; }
    if (d > most) { most = d; Q.x = pa * ux - pb * uz; Q.z = pa * uz + pb * ux; }
  }
  return most;
}
const deep = (E, x, z, r) => Math.max(toWay(E, x, z, r), inThings(E, x, z, r));
/** Can somebody stand there? (local) */
export const stands = (E, x, z, r = R0) => deep(E, x, z, r) < 1e-4;

/** What the camera asks instead of js/world.js while he is in a room or before its door: may the lens be there? */
class Eyes {
  constructor(rooms) { this.rooms = rooms; this.w = rooms.G.world; this.E = null; this.cross = 0; }
  // 0: not in this room; 1: in it; 2: in a door
  _in(x, z) { const E = this.E, lx = x - E.ax, lz = z - E.az; if (within(E, lx, lz) >= LENS) return 1; return doorAt(E, lx, lz, LENS, LENS + 0.3) ? 2 : 0; }
  /** The longest boom ≤ want of the camera cam (js/camera.js _limit): it ends at walls, glass, tall furniture and shut doors, passes an open door, and outside it keeps to the published rules. */
  limit(cam, want) {
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), hx = -Math.sin(cam.yaw) * cp, hz = Math.cos(cam.yaw) * cp, hl = want * cp;
    if (hl < 0.05) return want;
    const floor = cam._py - PIVOT_H, p = this.rooms.G.player, N = Math.max(2, Math.ceil(hl / 0.5));
    const shut = (x, z, t) => { const y = cam._py + sp * t; return this.isBlocked(x, z, PROBE_R, false, floor) || this.roofY(x, z, floor + t * 0.25) < y + 0.3 || this.wallAt(x, z, PROBE_R, y)
      || (!this._in(x, z) && (this.w.shuts(x, z, PROBE_R, y, floor, false) || this.w.hangs(cam._faces.hung, x, z, y, 0.3))); };
    // (the pivot trails him a little: if that put it against a wall, his own place)
    if (this.isBlocked(cam._px, cam._pz, PROBE_R, false, floor)) {
      if (!p || this.isBlocked(p.pos.x, p.pos.z, PROBE_R, false, floor)) return 0;
      cam._px = p.pos.x; cam._pz = p.pos.z;
    }
    let free = 0, hit = -1;
    for (let i = 1; i <= N; i++) { const t = want * i / N; if (shut(cam._px + hx * t, cam._pz + hz * t, t)) { hit = t; break; } free = t; }
    if (hit < 0) free = want;
    else for (let i = 0; i < 5; i++) { const m = (free + hit) * 0.5; if (shut(cam._px + hx * m, cam._pz + hz * m, m)) hit = m; else free = m; }
    return cam._short(free, sp, cp, 0);      // (and off the faces of the other models outside)
  }
  isBlocked(x, z, r, water, y) {
    const k = this._in(x, z);
    if (!k) return this.w.isBlocked(x, z, r, water, y) || !!(this.rooms.G.plateau && this.rooms.G.plateau.footAt(x, z));      // (in the building, though not near one of its walls)
    if (r >= 0.5) return true;                       // (the near plane: drawn in)
    if (k === 2) { const lx = x - this.E.ax, lz = z - this.E.az, d = doorAt(this.E, lx, lz); if (d && d.leaf === 1 && d.open < 0.4 && Math.abs(ahead(d, lx, lz)) < 0.2) return true; }
    return false;
  }
  roofY(x, z, y) {
    const E = this.E, lx = x - E.ax, lz = z - E.az;
    if (within(E, lx, lz) > 0) return E.seat + E.R.v + E.R.h;
    const d = doorAt(E, lx, lz);
    return d && ahead(d, lx, lz) < 0.15 ? E.seat + d.foot + d.h : this.w.roofY(x, z, y);
  }
  wallAt(x, z, r, y) {
    if (!this._in(x, z)) return this.w.wallAt(x, z, r, y);
    const E = this.E, S = E.R.solids, lx = x - E.ax, lz = z - E.az;
    for (let o = 0; o < S.length; o += SOLID_N) {
      if (E.seat + S[o + 6] < y + 0.05 && S[o + 6] - E.R.v < HIGH) continue;       // (the lens itself is a hand higher than the boom)
      const dx = lx - S[o], dz = lz - S[o + 1];
      if (Math.abs(dx * S[o + 2] + dz * S[o + 3]) < S[o + 4] + r * 0.7 && Math.abs(-dx * S[o + 3] + dz * S[o + 2]) < S[o + 5] + r * 0.7) return true;
    }
    return false;
  }
  floorY(x, z, y) { const E = this.E, f = floorAt(E.R, x - E.ax, z - E.az); return f === f ? f + E.seat : this.w.floorY(x, z, y); }
  /** The highest place for a lens that wants to be at height y: a hand below the ceiling, or below the head of a door. */
  under(x, z, y) { const E = this.E, lx = x - E.ax, lz = z - E.az; return within(E, lx, lz) > -0.3 || doorAt(E, lx, lz, 0, 0.3) ? Math.min(y, this.roofY(x, z, y) - 0.15) : y; }
  /** The boom has to get shorter, from cur to lim. When he has gone through a door and the camera has not, it follows him through the door in a moment; else at once. */
  draw(cur, lim, dt) {
    const c = this.rooms.G.camera.position, E = this.E;
    const lens = within(E, c.x - E.ax, c.z - E.az) > 0, he = this.rooms.at === E && this.rooms.inner, held = this.isBlocked(c.x, c.z, 0.1, false, this.rooms.G.player.terrainY);
    if (lens !== he && !held) this.cross = CROSS; else this.cross = Math.max(0, this.cross - dt);
    return this.cross > 0 ? Math.max(lim, cur + (lim - cur) * (1 - Math.exp((held ? -22 : -9) * dt)) - 0.4 * dt) : lim;
  }
}

export class Rooms {
  constructor(G, holder) {
    this.G = G; this.holder = holder; this.shown = true;
    this.list = [];                // E, all rooms of the tiles on screen
    this.at = null; this.inner = false;      // the room he is in, or in whose door he stands; and is he past its front?
    this.lost = null;              // { id, x, z, y, heading }: his room has been taken away: a place in front of its door
    this.eyes = undefined; this._eyes = new Eyes(this);
    this.tick = 0; this.near = 0; this.turn = 0; this.built = -1; this.dirty = false; this.org = null;
    this.stats = { rooms: 0, drawn: 0, tris: 0, shut: 0, bytes: 0, placedMs: 0, updateMs: 0 };
    const [a, b] = both(), U8 = Uint8Array, F = Float32Array;
    this.walls = new Store('dense-rooms', a, [['position', F, 3], ['twNrm', Int8Array, 4, true], ['twCol', U8, 4, true], ['twPat', F, 4]], 0);
    this.panes = new Store('dense-panes', b, [['position', F, 3], ['twNrm', Int8Array, 4, true], ['twCol', U8, 4, true], ['twLeaf', U8, 1]], 1);
    holder.add(this.walls.mesh, this.panes.mesh);
  }
  materials() { return both(); }
  setQuality() { this.near = 0; }

  // ---- they come and go with their building
  /** The rooms of a tile have come on screen. They are copied and opened by update(), a few in a frame; the one he stands in at once. */
  placed(t, D) {
    const t0 = performance.now();
    if (this.list.some((E) => E.t === t)) this._drop(t);
    for (const R of D.rooms || []) {
      if (R.bit > 29 || !D.recs[R.rec]) continue;
      const E = entry(t, D, R);
      if (!this.org) { this.org = [Math.round(E.ax), Math.round(E.az)]; for (const S of [this.walls, this.panes]) S.mesh.position.set(this.org[0], 0, this.org[1]); }
      this.list.push(E);
      if (this.lost && this.lost.id === E.id) { this._ready(E); if (!E.shut) { this._open(E); this.at = E; this.inner = true; this.lost = null; } }
    }
    this.near = 0;
    // (room for all of them at once: making the meshes larger for each would copy them again and again)
    for (const [S, n] of [[this.walls, (R) => R.pos.length / 3], [this.panes, (R) => (R.pane && R.pane.pos.length / 3) || 0]]) {
      let more = 0; for (const E of this.list) if (!(S === this.walls ? E.slot : E.pane)) more += n(E.src || E.R);
      S.reserve(more);
    }
    this._time('placedMs', t0);
  }
  cleared(t) { this._drop(t); }
  _drop(t) {
    for (const E of this.list) {
      if (E.t !== t) continue;
      if (this.at === E) this._leave(E);
      this._close(E);
      if (E.slot) this.walls.give(E.slot);
      if (E.pane) this.panes.give(E.pane);
      for (const d of E.doors) for (const l of d.leaves) this._leaf(l.k, true);
      E.slot = E.pane = null;
    }
    this.list = this.list.filter((E) => E.t !== t); this.dirty = true;
    if (this._eyes.E && !this.list.includes(this._eyes.E)) { this._eyes.E = null; this.eyes = undefined; }
  }
  // his room goes, though he is in it: remembered where its door leads to
  _leave(E) { const p = this.G.player.pos, o = this._front(E, p.x - E.ax, p.z - E.az); this.at = null; if (this.inner) this.lost = { id: E.id, ...o }; this.inner = false; }
  /** A free place in front of the nearest door of a room (world). look: 4 m away if there is room, and facing the door */
  _front(E, lx, lz, look) {
    const w = this.G.world;
    let best = E.doors[0], far = Infinity;
    for (const d of E.doors) { const l = Math.hypot(d.x - lx, d.z - lz); if (l < far) { far = l; best = d; } }
    const heading = look ? Math.atan2(-best.nx, best.nz) : Math.atan2(best.nx, -best.nz);
    let first = null;
    for (let k = 0; k < 8; k++) for (const s of [0, -0.8, 0.8]) {
      const n = look ? 4 - k * 0.4 : 1.2 + k * 0.4;
      const x = E.ax + best.x + best.nx * n - best.nz * s, z = E.az + best.z + best.nz * n + best.nx * s, y = w.terrainY(x, z);
      if (!first) first = { x, z, y, heading };
      const c = w.collide(x, z, R0, y);
      if (!c.stop && Math.hypot(c.x - x, c.z - z) < 0.01) return { x, z, y, heading };
    }
    return first;
  }
  _put(o) { this.G.player.teleport(o.x, o.z, o.heading, o.y); if (this.G.followCam) this.G.followCam.snap(); }
  /** Where he would stand without these rooms: { x, z } in front of the door while he is in one, else null. */
  outside(look) { const E = this.at, p = this.G.player.pos; return E && this.inner ? this._front(E, p.x - E.ax, p.z - E.az, look) : null; }
  /** The compare button: false puts the player in front of the nearest door first, looking at it: that is what he wants to compare. */
  show(on) {
    if (!on) { const o = this.outside(true); if (o) { this.at = null; this.inner = false; this.eyes = undefined; this.shown = false; this._put(o); } }
    this.shown = !!on; this.near = 0;
    if (!on) { for (const E of this.list) this._close(E); this.at = null; this.inner = false; this.eyes = undefined; }
  }

  // ---- a room is made ready
  // The ground that is there now against the floor: raised, or shut (E.shut: why). S: what holds for the standing room, R with the heights of now.
  _fit(E) {
    const w = this.G.world, R = E.src || (E.src = E.R), y0 = E.seat, [x0, z0, x1, z1] = E.box;
    let hi = -Infinity;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (within(E, x, z) > -0.05) hi = Math.max(hi, w.terrainY(E.ax + x, E.az + z) - y0);
    for (let i = 0; i < R.poly.length; i += 2) hi = Math.max(hi, w.terrainY(E.ax + R.poly[i], E.az + R.poly[i + 1]) - y0);
    let lift = hi - (R.v - 0.02), why = null; if (lift < 0.003) lift = 0;
    if (lift > LIFT || R.h - lift < LEAST - 1e-3) why = 'the ground in it is ' + (hi - R.v).toFixed(2) + ' m over its floor';
    const S = { ...R, v: R.v + lift, h: R.h - lift, doors: R.doors.slice() };
    E.doors.forEach((d, i) => {
      let a = -Infinity, b = Infinity;
      for (let q = -2; q < 3; q++) { const s = q * d.w * 0.25, y = w.terrainY(E.ax + d.x + d.nx * 0.05 - d.nz * s, E.az + d.z + d.nz * 0.05 + d.nx * s) - y0; a = Math.max(a, y); b = Math.min(b, y); }
      const o = i * DOOR_N, foot = Math.min(a, S.v - 0.01);
      if (!why && a > S.v + 0.01) why = 'the pavement at a door is ' + (a - S.v).toFixed(2) + ' m over its floor';
      if (!why && a + 0.01 - b > STEP) why = 'a step of ' + (a - b).toFixed(2) + ' m at a door';
      if (!why && S.v - a > 0.2 * S.doors[o + 7]) why = 'the floor is ' + (S.v - a).toFixed(2) + ' m over the pavement at a door';
      S.doors[o + 6] = foot; d.foot = R.doors[o + 6];
    });
    E.shut = why; E.ground = true; E.S = S;
    if (why && !E.said) { E.said = true; console.info('[dense]', 'room stays shut:', E.id, why); }
    // the height of a corner, a top: as far up between floor and ceiling as before
    const start = (P, i) => P.doors[i * DOOR_N + 6] + 0.01, top = R.v + R.h;
    E.high = (y, x, z) => {
      if (y >= top - 1e-3 || (!lift && y >= R.v - 1e-3)) return y;
      if (y >= R.v - 1e-3) return S.v + (y - R.v) * S.h / R.h;
      let k = 0, far = Infinity; E.doors.forEach((d, i) => { const l = Math.hypot(d.x - x, d.z - z); if (l < far) { far = l; k = i; } });
      const a = start(R, k), b = start(S, k);
      return y >= a && R.v - a > 1e-3 ? b + (y - a) / (R.v - a) * (S.v - b) : b + y - a;
    };
    if (lift) { const L = R.solids.slice(); for (let o = 0; o < L.length; o += SOLID_N) L[o + 6] = E.high(L[o + 6], L[o], L[o + 1]); S.solids = L; }
    E.R = S;
  }
  // its corners go into the meshes, at their height in the world
  _copy(E) {
    const R = E.src, W = this.walls, P = this.panes, dx = E.ax - this.org[0], dz = E.az - this.org[1], tint = shared.src.value > 0.5;
    const put = (S, V, slot) => {
      const A = S.a, n = V.pos.length / 3, y0 = E.R.v, h = E.R.h;
      for (let i = 0, o = slot.at * 3, q = slot.at * 4; i < n; i++, o += 3, q += 4) {
        const x = V.pos[i * 3], z = V.pos[i * 3 + 2], y = E.high(V.pos[i * 3 + 1], x, z);
        A.position[o] = x + dx; A.position[o + 1] = y + E.seat; A.position[o + 2] = z + dz;
        for (let c = 0; c < 4; c++) { A.twNrm[q + c] = V.nrm[i * 4 + c]; A.twCol[q + c] = V.col[i * 4 + c]; }
        A.twNrm[q + 3] = Math.max(0, Math.min(127, (y - y0) / h * 127));
        if (V.pat) for (let c = 0; c < 4; c++) A.twPat[q + c] = V.pat[i * 4 + c];
        if (tint && V.pat) {                      // where it is known from: floor = depth, door = door, the rest = kind
          const d = within(E, x, z) < -0.01 ? doorAt(E, x, z, -0.1, 0.05) : null, f = d ? d.from : V.nrm[i * 4 + 1] > 100 && y < y0 + 0.01 ? FROM.r : FROM[(R.marks || {}).kind] || 0, c = src(f);
          for (let j = 0; j < 3; j++) A.twCol[q + j] = (A.twCol[q + j] + c[j]) >> 1;
        }
      }
      S.changed(slot);
    };
    if (!E.slot) E.slot = W.take(R.pos.length / 3);
    put(W, R, E.slot);
    if (R.pane && R.pane.index.length) {
      if (!E.pane) {
        E.pane = P.take(R.pane.pos.length / 3);
        const L = R.leaves, own = [0];
        for (let o = 0; o < L.length; o += LEAF_N) { const k = this._leaf(), d = E.doors[L[o]]; own.push(k); if (k && d) d.leaves.push({ k, x: L[o + 1] * L[o + 3], z: L[o + 2] * L[o + 3] }); }
        E.leafOf = own;
      }
      const at = P.a.twLeaf, leaf = R.pane.leaf; for (let i = 0; i < leaf.length; i++) at[E.pane.at + i] = E.leafOf[leaf[i]] || 0;
      put(P, R.pane, E.pane);
      for (const d of E.doors) this._slide(d);
    }
    this.dirty = true;
  }
  _leaf(back, free) { const L = this.leafs || (this.leafs = new Set()); if (free) { L.delete(back); slide.value[back].set(0, 0); return 0; } for (let k = 1; k < LEAVES; k++) if (!L.has(k)) { L.add(k); return k; } return 0; }
  _slide(d) { for (const l of d.leaves) slide.value[l.k].set(l.x * d.open, l.z * d.open); }
  // Is the ground under it there, and before its doors? (Not world.isReadyAt: a "no" of that one makes the game load the map around the place.)
  _land(E) {
    const w = this.G.world, [x0, z0, x1, z1] = E.box, on = (x, z) => !!w.cellAt(E.ax + x, E.az + z);
    return on(x0, z0) && on(x1, z0) && on(x0, z1) && on(x1, z1) && E.doors.every((d) => on(d.x + d.nx, d.z + d.nz));
  }
  _ready(E) {
    const s = E.D.seat[E.R.rec], raised = E.S.v, was = E.src && E.ground ? Array.from(E.S.doors) : null;
    const moved = s !== E.seat;
    E.seat = s; this._fit(E);
    if (E.shut) { if (E.open) { if (this.at === E) { this._leave(E); } this._close(E); } return; }
    if (!E.slot || moved || E.S.v !== raised || !was || was.some((v, i) => v !== E.S.doors[i])) this._copy(E);
  }
  _bits(D) { let m = 0; for (const E of this.list) if (E.D === D && E.open) m |= 1 << E.R.bit; if (D.body) D.body.material.userData.open.value = m; }
  _open(E) { if (E.open) return; E.open = true; this._bits(E.D); this.dirty = true; }
  _close(E) { if (!E.open) return; E.open = false; this._bits(E.D); this.dirty = true; for (const d of E.doors) if (d.open) { d.open = 0; this._slide(d); } }

  // ---- once per frame, before the camera
  update(dt) {
    if (!this.list.length && !this.lost) return;
    const t0 = performance.now(), G = this.G, p = G.player.pos, swaps = G.world.terrainStats ? G.world.terrainStats.rebuilds : 0;
    if (this.shown) {
      let left = G.noRender ? 99 : 2;        // (a second one only if the first was quick)
      for (const E of this.list) {
        if (left <= 0 || (left === 1 && performance.now() - t0 > 1.5) || (left < 99 && performance.now() - t0 > 3)) break;
        if (E.swaps === swaps && E.seat === E.D.seat[E.R.rec]) continue;
        if (!E.ground && !this._land(E)) continue;
        E.swaps = swaps; this._ready(E); this.near = 0; left--;
      }
    }
    if ((this.near -= dt) <= 0) { this.near = 0.25; this._choose(p); }
    if (this.lost) { const o = this.lost; this.lost = null; this._put(o); }
    this._where(p);
    this._doors(dt, p);
    if (this.dirty) this._draw();
    this._look(p);
    if (!G.noRender) this._time('updateMs', t0);
  }
  _choose(p) {
    const far = REACH[CONFIG.quality] || 80;
    let shut = 0;
    for (const E of this.list) {
      if (E.shut) shut++;
      const b = E.box, d = Math.hypot(Math.max(b[0] - p.x + E.ax, 0, p.x - E.ax - b[2]), Math.max(b[1] - p.z + E.az, 0, p.z - E.az - b[3]));
      if (this.shown && E.slot && !E.shut && !E.t.fading && d < far + (E.open ? 4 : 0)) this._open(E); else if (E !== this.at || !this.shown) this._close(E);
    }
    this.stats.rooms = this.list.length; this.stats.shut = shut;
  }
  _draw() {
    const L = this.list.filter((E) => E.open);
    this.stats.tris = this.walls.draw(L.map((E) => [E.slot, E.src.index])) + this.panes.draw(L.filter((E) => E.pane).map((E) => [E.pane, E.src.pane.index]));
    this.stats.drawn = L.length; this.stats.bytes = this.walls.bytes() + this.panes.bytes(); this.dirty = false;
  }
  _where(p) {
    const y = this.G.player.terrainY, E = this._find(p.x, p.z, y);
    this.at = E; this.inner = false;
    if (E) { const x = p.x - E.ax, z = p.z - E.az, d = within(E, x, z) >= 0 ? null : doorAt(E, x, z, 0, 0.1); this.inner = !d || ahead(d, x, z) <= 0; }
  }
  // the leaves slide away when he comes near, and back when he has been gone for a while
  _doors(dt, p) {
    const still = this.G.dense && this.G.dense.still && this.G.dense.still.matches;
    for (const E of this.list) {
      if (!E.open) continue;
      for (const d of E.doors) {
        if (d.leaf !== 1) continue;
        const x = p.x - E.ax, z = p.z - E.az, n = Math.abs(ahead(d, x, z)), s = Math.abs(across(d, x, z)) - d.w / 2;
        d.idle = n < 3 && s < 1.2 ? 0 : d.idle + dt;
        const to = d.idle < 1.5 || (n < 0.6 && s < 0.3) ? 1 : 0;
        if (to === d.open) continue;
        const v = still ? 1 : dt * 1.6 / Math.max(0.3, d.w * 0.46);
        d.open = to > d.open ? Math.min(1, d.open + v) : Math.max(0, d.open - v); this._slide(d);
      }
    }
  }
  // does the camera ask here? (while he is in a room or in its door, and when he has walked out, until the lens has come out after him; elsewhere outside it
  // is the published camera)
  _look(p) {
    let E = this.at;
    if (!E) { const F = this._eyes.E, c = this.G.camera.position; if (F && F.open && Math.hypot(c.x - p.x, c.z - p.z) < 14 && (within(F, c.x - F.ax, c.z - F.az) > 0 || doorAt(F, c.x - F.ax, c.z - F.az))) E = F; }
    if (this._eyes.E !== E) { this._eyes.E = E; this._eyes.cross = 0; }
    this.eyes = E ? this._eyes : undefined;
  }
  _time(key, t0) { const ms = performance.now() - t0; if (ms > this.stats[key]) this.stats[key] = ms; }

  // ---- questions of js/player.js
  _find(x, z, y) {
    for (const E of this.list) {
      if (!E.open) continue;
      const lx = x - E.ax, lz = z - E.az, b = E.box;
      if (lx < b[0] || lx > b[2] || lz < b[1] || lz > b[3]) continue;
      if (y !== undefined && Math.abs(y - E.seat - E.R.v) > TALL) continue;
      if (within(E, lx, lz) >= 0 || doorAt(E, lx, lz, 0, 0.1)) return E;
    }
    return null;
  }
  /** One step of the player → undefined (not the business of a room), { x, z } or null (no way). */
  hop(x, z, sx, sz, r, y) {
    if (!this.shown || !this.list.length) return undefined;
    const E = this._find(x, z, y) || this._find(x + sx, z + sz, y);
    if (!E) return undefined;
    const ax = E.ax, az = E.az, x0 = x - ax, z0 = z - az, gx = x0 + sx, gz = z0 + sz, l = Math.hypot(sx, sz);
    if (deep(E, gx, gz, r) < 1e-4) return { x: x + sx, z: z + sz };
    // in front of the door the street begins
    if (E.doors.some((d) => ahead(d, x0, z0) > 0 && ahead(d, x0, z0) < WAY + 0.3) && within(E, x0, z0) < 0) {
      const w = this.G.world, c = w.collide(x + sx, z + sz, r, y);
      if (c && !c.stop && Math.hypot(c.x - x, c.z - z) <= l * 1.5 + 0.02 && !(w.leaps && w.leaps(x, z, c.x, c.z, y))) return { x: c.x, z: c.z };
    }
    const was = deep(E, x0, z0, r);
    let px = gx, pz = gz;
    for (let i = 0; i < 6; i++) {
      if (toWay(E, px, pz, r) > 1e-5) { px = Q.x; pz = Q.z; }
      if (inThings(E, px, pz, r) > 1e-5) { px += Q.x; pz += Q.z; } else break;
    }
    const m = Math.hypot(px - x0, pz - z0);
    if (deep(E, px, pz, r) < 1e-4 && m <= l * 1.02 + 1e-4) return m > l * 0.01 ? { x: px + ax, z: pz + az } : null;
    // (he is where he cannot be, because floor or furniture changed: any step that does not lead deeper)
    if (was > 1e-4 && deep(E, gx, gz, r) <= was + 1e-6) return { x: x + sx, z: z + sz };
    return null;
  }
  /** The floor under x, z for somebody who comes from height y → a number, or undefined. */
  floor(x, z, y) {
    if (!this.shown || !this.list.length) return undefined;
    const E = this._find(x, z, y);
    if (!E) return undefined;
    let f = floorAt(E.R, x - E.ax, z - E.az);
    // (a hair beside the opening, or between it and a wall that is not quite parallel to it: the floor next to it, not the ground below)
    if (f !== f) { const lx = x - E.ax, lz = z - E.az, d = doorAt(E, lx, lz, 0, 0.1); if (d && ahead(d, lx, lz) <= 0) { const k = d.thick * 0.5 + ahead(d, lx, lz); f = floorAt(E.R, lx - d.nx * k, lz - d.nz * k); } else if (within(E, lx, lz) >= -1e-3) f = E.R.v; }
    if (f !== f) return undefined;
    f += E.seat;
    // (the slope behind a door begins level, the pavement along it is not: the first WEAVE metres lead from the one to the other)
    const lx = x - E.ax, lz = z - E.az;
    for (const d of E.doors) {
      const n = -ahead(d, lx, lz);
      if (n > WEAVE || n < -0.02 || Math.abs(across(d, lx, lz)) > d.w / 2) continue;
      const s = across(d, lx, lz), y0 = this.G.world.terrainY(E.ax + d.x + d.nx * 0.05 - d.nz * s, E.az + d.z + d.nz * 0.05 + d.nx * s), k = Math.max(0, n / WEAVE);
      if (Math.abs(y0 - f) < STEP) f = y0 + (f - y0) * k;
      break;
    }
    return f;
  }
  /** The player is in a room and wedged: puts him on the nearest free place → true when it was the business of a room. */
  loose(p, r, y) {
    if (!this.shown || !this.list.length) return false;
    const E = this._find(p.x, p.z, y);
    if (!E) return false;
    const x = p.x - E.ax, z = p.z - E.az, d = within(E, x, z) < 0 ? doorAt(E, x, z) : null;
    if (d && ahead(d, x, z) > 0.3) return false;              // (on the street already: the published rules)
    if (deep(E, x, z, r) < 1e-4) return true;
    for (let q = 0.1; q < 3; q += 0.1) for (let a = 0; a < 24; a++) {
      const u = x + Math.sin(a * Math.PI / 12) * q, v = z + Math.cos(a * Math.PI / 12) * q;
      if (deep(E, u, v, r) < 1e-4) { p.x = u + E.ax; p.z = v + E.az; return true; }
    }
    const o = this._front(E, x, z); p.x = o.x; p.z = o.z;
    return true;
  }
}
