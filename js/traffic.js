// Moving life of the city: cars (left-hand traffic on the real road polylines), pedestrians on
// sidewalks / footpaths, and trains on surface rail lines. Everything is driven by the road data of
// the currently loaded cells (G.world.cells) and rendered with 9 InstancedMeshes in one re-based Group.
import * as THREE from '../lib/three.module.min.js';
import { QUALITY, CONFIG } from './config.js?v=4';
const WF = CONFIG.WIDTH_SCALE || 1;   // 1 at true scale; lane thresholds and train lengths follow it if the layout is ever compressed

// ---------------------------------------------------------------- constants
const K_VEH = 1, K_WALK = 2, K_RAIL = 4;
const HASH = 2;                 // endpoint hash cell (m)
const JOIN_R2 = 1.5 * 1.5;      // polylines whose vertices are this close are connected
const REBASE = 200;             // re-centre the render group when the player moved this far
const DECK_Y = 9.0;             // elevated motorway deck (see contract)
const ROAD_Y = 0.05;
const SIDEWALK_Y = 0.15;         // raised paving of the world's sidewalk strips
const BRAKE = 7.0, ACCEL = 2.2; // m/s²
const T_SEDAN = 0, T_KEI = 1, T_TAXI = 2, T_TRUCK = 3, T_BUS = 4, NTYPES = 5;
const CAR_LEN = [4.5, 3.4, 4.5, 5.4, 10.6];
const CAR_HALF_W = [0.85, 0.74, 0.85, 0.95, 1.25];
const VEH_SPEED = { motorway: 16.7, trunk: 13.9, primary: 12.5, secondary: 11.1, tertiary: 8.6, minor: 5.6 };
const PED_BOXES = 10, PED_HEADS = 2;
const TRAIN_CAR = 20.0, TRAIN_GAP = 0.6, TRAIN_SPEED = 16.7, MAX_TRAINS = 2, MAX_TRAIN_CARS = 15, CHAIN = 32;
const S_OFF = 0, S_IN = 1, S_ON = 2, S_OUT = 3;

function lin(hex) { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }
const BODY_COLORS = [0xf4f4f2, 0xf4f4f2, 0xe9e9e6, 0xc9ccd0, 0xb4b8bd, 0x8d9299, 0x4b4f55, 0x1c1d20, 0x1c1d20,
  0x23324f, 0x7a1f24, 0x2f5a8c, 0xb9a98a, 0x5b6b4c, 0xd8c7a0, 0x9fb6c9].map(lin);
const KEI_COLORS = [0xf4f4f2, 0xf2ead8, 0xc9ccd0, 0xf3c9d1, 0xbfe0d2, 0xf6e27a, 0x9cc3e6, 0x6b4a3a, 0x1c1d20, 0xd9644a].map(lin);
const TAXI_COLORS = [0x1b2748, 0x1b2748, 0x1b2748, 0x15161a, 0x15161a, 0xf0c010, 0x2f8f4e, 0xf28a1c].map(lin); // 深藍 (JPN TAXI), 黒, 黄, 緑, オレンジ
const TRUCK_COLORS = [0xf4f4f2, 0x2f5a8c, 0x2c8c5a, 0xc9ccd0, 0x23324f, 0xd9b21a, 0xb5372e].map(lin);
const BUS_COLORS = [0x3fa34d, 0x3fa34d, 0x2d6fb7, 0xc8372d, 0xe07b1f, 0x1f8a8a].map(lin); // 都営 green, 京王 blue, 東急 red, 小田急/西武 …
const SHIRT_COLORS = [0xf2f2ee, 0xf2f2ee, 0x20263a, 0x20263a, 0x17181c, 0x55585e, 0x9aa0a8, 0xd9c7a3, 0x6b7a5a, 0x7c3f3a,
  0x3d5f8f, 0xa7c4de, 0xe3b6b0, 0xc2a13a, 0x4e7f76, 0xb9422f, 0xe8e2d2].map(lin);
const PANTS_COLORS = [0x1a1c24, 0x1a1c24, 0x25304a, 0x25304a, 0x3d4048, 0x6a6d73, 0xb9a98a, 0x4a3b30, 0x2d3d57, 0xd8d2c4].map(lin);
const SKIN_COLORS = [0xf0c8a4, 0xe8bc98, 0xf4d2b4, 0xd9a983].map(lin);
const HAIR_COLORS = [0x16130f, 0x16130f, 0x16130f, 0x2a1d14, 0x3a2a1c, 0x5a4634, 0x8a8a8a].map(lin);
const SHOE_COLORS = [0x15151a, 0x2b2118, 0xe8e8e8, 0x5a3a26].map(lin);
const TRAIN_COLORS = [0x9acd32, 0x00b2e5, 0xf15a22, 0xffd400, 0x00ac9b, 0xf68b1e].map(lin); // 山手, 京浜東北, 中央, 総武, 埼京, 東海道
// Real formations of the lines in data/rail.json: [cars per train, car length in m]. Where a line runs several
// formations the commonest one is listed. The car model itself is one generic 20 m commuter car (scaled in length).
const TRAIN_FORMS = {
  'jr-yamanote': [11, 20], 'jr-keihin-tohoku': [10, 20], 'jr-chuo-rapid': [12, 20], 'jr-chuo-sobu': [10, 20], 'jr-sobu-rapid': [15, 20],
  'jr-saikyo': [10, 20], 'jr-shonan-shinjuku': [15, 20], 'jr-ueno-tokyo': [15, 20], 'jr-yokosuka': [15, 20], 'jr-joban-rapid': [15, 20],
  'jr-joban-local': [10, 20], 'jr-keiyo': [10, 20], 'jr-musashino': [8, 20], 'jr-nambu': [6, 20], 'jr-yokohama': [8, 20], 'jr-ome': [10, 20],
  'jr-itsukaichi': [6, 20], 'jr-hachiko': [4, 20],
  'metro-ginza': [6, 16], 'metro-marunouchi': [6, 18], 'metro-marunouchi-branch': [6, 18], 'metro-hibiya': [7, 20], 'metro-tozai': [10, 20],
  'metro-chiyoda': [10, 20], 'metro-yurakucho': [10, 20], 'metro-hanzomon': [10, 20], 'metro-namboku': [6, 20], 'metro-fukutoshin': [10, 20],
  'toei-asakusa': [8, 18], 'toei-mita': [8, 20], 'toei-shinjuku': [10, 20], 'toei-oedo': [8, 16.5],
  'keio-line': [10, 20], 'keio-new': [10, 20], 'keio-sagamihara': [10, 20], 'keio-takao': [10, 20], 'keio-dobutsuen': [4, 20], 'keio-keibajo': [2, 20],
  'keio-inokashira': [5, 20], 'odakyu-odawara': [10, 20], 'odakyu-tama': [10, 20],
  'tokyu-toyoko': [8, 20], 'tokyu-meguro': [8, 20], 'tokyu-denentoshi': [10, 20], 'tokyu-oimachi': [5, 20], 'tokyu-ikegami': [3, 18],
  'tokyu-tamagawa': [3, 18], 'tokyu-setagaya': [2, 12],
  'seibu-ikebukuro': [10, 20], 'seibu-shinjuku': [10, 20], 'seibu-toshima': [8, 20], 'seibu-yurakucho': [10, 20], 'seibu-haijima': [10, 20],
  'seibu-tamako': [4, 20], 'seibu-kokubunji': [6, 20], 'seibu-tamagawa': [4, 20], 'seibu-seibuen': [4, 20], 'tama-monorail': [4, 15],
  'tobu-skytree': [10, 20], 'tobu-kameido': [2, 20], 'tobu-daishi': [2, 20], 'tobu-tojo': [10, 20],
  'keisei-main': [8, 18], 'keisei-oshiage': [8, 18], 'keisei-kanamachi': [4, 18], 'keikyu-main': [8, 18], 'keikyu-airport': [8, 18],
  'tokyo-monorail': [6, 15], 'yurikamome': [6, 9], 'rinkai': [10, 20], 'tsukuba-express': [6, 20], 'nippori-toneri': [5, 9],
  'toden-arakawa': [1, 13], 'hokuso': [8, 18],
};
const TRAIN_FORM_DEFAULT = [10, 20];   // the commonest Tokyo formation, for tracks no listed line can be matched to
function segDist2(px, pz, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
  let t = l2 > 0 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - ax - ex * t, dz = pz - az - ez * t;
  return dx * dx + dz * dz;
}

// ---------------------------------------------------------------- geometry builder (flat shaded, vertex colour + tint flag)
class GB {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; }
  tri(a, b, c, col, tint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) { this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); this.t.push(tint); }
  }
  quad(a, b, c, d, col, tint) { this.tri(a, b, c, col, tint); this.tri(a, c, d, col, tint); }
  // general tapered box: bottom rect (x ±wb, z zb0..zb1) at y0, top rect (x ±wt, z zt0..zt1) at y1, centred on cx
  taper(cx, wb, wt, y0, y1, zb0, zb1, zt0, zt1, col, tint) {
    const b0 = [cx - wb, y0, zb0], b1 = [cx + wb, y0, zb0], b2 = [cx + wb, y0, zb1], b3 = [cx - wb, y0, zb1];
    const t0 = [cx - wt, y1, zt0], t1 = [cx + wt, y1, zt0], t2 = [cx + wt, y1, zt1], t3 = [cx - wt, y1, zt1];
    this.quad(t0, t3, t2, t1, col, tint); this.quad(b0, b1, b2, b3, col, tint);
    this.quad(b3, b2, t2, t3, col, tint); this.quad(b1, b0, t0, t1, col, tint);
    this.quad(b2, b1, t1, t2, col, tint); this.quad(b0, b3, t3, t0, col, tint);
  }
  box(x0, x1, y0, y1, z0, z1, col, tint) { const w = (x1 - x0) / 2; this.taper((x0 + x1) / 2, w, w, y0, y1, z0, z1, z0, z1, col, tint); }
  // wheel: cylinder with its axis along x
  // disc / ring in the plane x = const, facing f (+1 → +x, -1 → -x); r0 = 0 gives a solid disc
  ring(x, cy, cz, r0, r1, f, N, col) {
    for (let i = 0; i < N; i++) {
      const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const o0 = [x, cy + r1 * c0, cz + r1 * s0], o1 = [x, cy + r1 * c1, cz + r1 * s1];
      if (r0 <= 0) { if (f > 0) this.tri([x, cy, cz], o0, o1, col, 0); else this.tri([x, cy, cz], o1, o0, col, 0); continue; }
      const i0 = [x, cy + r0 * c0, cz + r0 * s0], i1 = [x, cy + r0 * c1, cz + r0 * s1];
      if (f > 0) this.quad(i0, o0, o1, i1, col, 0); else this.quad(i0, i1, o1, o0, col, 0);
    }
  }
  // wheel: tyre cylinder with its axis along x, alloy rim + hub cap on the outward face
  wheel(cx, cy, cz, r, w, col) {
    const N = 12, x0 = cx - w / 2, x1 = cx + w / 2, f = cx < 0 ? -1 : 1, xo = f > 0 ? x1 : x0, xi = f > 0 ? x0 : x1;
    for (let i = 0; i < N; i++) {
      const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
      const y0 = cy + r * Math.cos(a0), z0 = cz + r * Math.sin(a0), y1 = cy + r * Math.cos(a1), z1 = cz + r * Math.sin(a1);
      this.quad([x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0], col, 0);
    }
    this.ring(xi, cy, cz, 0, r, -f, N, C_WELL);
    this.ring(xo, cy, cz, r * 0.62, r, f, N, C_WALL);
    this.ring(xo + f * 0.012, cy, cz, r * 0.2, r * 0.62, f, N, C_RIM);
    this.ring(xo + f * 0.03, cy, cz, 0, r * 0.2, f, 6, C_HUB);
  }
  wheels(halfTrack, r, w, zs, col) { for (const z of zs) { this.wheel(-halfTrack, r, z, r, w, col); this.wheel(halfTrack, r, z, r, w, col); } }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.t, 1));
    return g;
  }
}

const C_WHITE = [1, 1, 1], C_GLASS = lin(0x1d2630), C_TYRE = lin(0x2a2a2e), C_WALL = lin(0x34343a), C_WELL = lin(0x1a1a1d), C_RIM = lin(0xa4a8ae), C_HUB = lin(0x5d6168),
  C_DARK = lin(0x26282c), C_UNDER = lin(0x4b4e54), C_BOGIE = lin(0x34363b), C_LAMP = lin(0xfff6d8),
  C_TAIL = lin(0xc21a1a), C_CHROME = lin(0xb9bec4), C_CARGO = lin(0xeeeeea), C_CREAM = lin(0xf3efe2), C_SILVER = lin(0xc9cdd2),
  C_ROOF = lin(0x9a9ea4), C_ANDON = lin(0xffe9a0), C_LED = lin(0xff9a2a), C_PLATE = lin(0xf2f2f2);

// Vehicles: forward = +z, origin at ground centre.
function geoSedan(taxi) {
  const g = new GB(), L = 2.25, W = 0.85;
  g.taper(0, W, W - 0.03, 0.26, 0.56, -L + 0.06, L - 0.06, -L, L, C_WHITE, 1);            // sill
  g.taper(0, W - 0.03, W - 0.08, 0.56, 0.86, -L, L, -L + 0.08, L - 0.22, C_WHITE, 1);     // shoulder / bonnet / boot
  const ch = taxi ? 1.5 : 1.38;
  g.taper(0, W - 0.1, W - 0.2, 0.86, ch, -L + 0.55, L - 1.25, -L + (taxi ? 0.75 : 1.0), L - 1.95, C_GLASS, 0); // glass house
  g.taper(0, W - 0.19, W - 0.24, ch, ch + 0.06, -L + (taxi ? 0.73 : 0.98), L - 1.93, -L + (taxi ? 0.8 : 1.05), L - 2.0, C_WHITE, 1); // roof
  g.box(-W + 0.085, -W + 0.13, 0.86, ch, -0.32, -0.2, C_WHITE, 1); g.box(W - 0.13, W - 0.085, 0.86, ch, -0.32, -0.2, C_WHITE, 1); // B pillars
  g.box(-W + 0.05, -W + 0.4, 0.6, 0.76, L - 0.1, L + 0.015, C_LAMP, 0); g.box(W - 0.4, W - 0.05, 0.6, 0.76, L - 0.1, L + 0.015, C_LAMP, 0);
  g.box(-0.38, 0.38, 0.52, 0.7, L - 0.1, L + 0.012, C_DARK, 0);                            // grille
  g.box(-W + 0.05, -W + 0.42, 0.62, 0.78, -L - 0.015, -L + 0.1, C_TAIL, 0); g.box(W - 0.42, W - 0.05, 0.62, 0.78, -L - 0.015, -L + 0.1, C_TAIL, 0);
  g.box(-0.26, 0.26, 0.36, 0.5, -L + 0.04, -L + 0.07, C_PLATE, 0); g.box(-0.26, 0.26, 0.34, 0.48, L - 0.07, L - 0.03, C_PLATE, 0);
  g.box(-W + 0.04, W - 0.04, 0.2, 0.3, -L + 0.1, L - 0.1, C_DARK, 0);                      // underbody
  g.box(-W - 0.09, -W + 0.02, 0.84, 0.94, 0.72, 0.86, C_WHITE, 1); g.box(W - 0.02, W + 0.09, 0.84, 0.94, 0.72, 0.86, C_WHITE, 1); // mirrors
  if (taxi) { g.box(-0.2, 0.2, ch + 0.06, ch + 0.2, -0.28, -0.1, C_ANDON, 0); g.box(-0.05, 0.05, ch + 0.2, ch + 0.24, -0.24, -0.14, C_ANDON, 0); }
  g.wheels(W - 0.1, 0.32, 0.22, [-1.38, 1.4], C_TYRE);
  return g.build();
}
function geoKei() {
  const g = new GB(), L = 1.7, W = 0.74;
  g.taper(0, W, W, 0.24, 0.95, -L, L, -L, L - 0.12, C_WHITE, 1);
  g.taper(0, W - 0.03, W - 0.08, 0.95, 1.66, -L + 0.03, L - 0.55, -L + 0.1, L - 1.05, C_GLASS, 0);
  g.taper(0, W - 0.07, W - 0.11, 1.66, 1.73, -L + 0.08, L - 1.03, -L + 0.14, L - 1.1, C_WHITE, 1);
  g.box(-W + 0.02, -W + 0.07, 0.95, 1.66, -0.3, -0.19, C_WHITE, 1); g.box(W - 0.07, W - 0.02, 0.95, 1.66, -0.3, -0.19, C_WHITE, 1);
  g.box(-W + 0.03, -W + 0.09, 0.95, 1.66, -L + 0.02, -L + 0.2, C_WHITE, 1); g.box(W - 0.09, W - 0.03, 0.95, 1.66, -L + 0.02, -L + 0.2, C_WHITE, 1);
  g.box(-W + 0.05, -W + 0.34, 0.66, 0.86, L - 0.14, L + 0.012, C_LAMP, 0); g.box(W - 0.34, W - 0.05, 0.66, 0.86, L - 0.14, L + 0.012, C_LAMP, 0);
  g.box(-0.3, 0.3, 0.5, 0.64, L - 0.08, L + 0.012, C_DARK, 0);
  g.box(-W + 0.03, -W + 0.16, 0.7, 1.1, -L - 0.012, -L + 0.08, C_TAIL, 0); g.box(W - 0.16, W - 0.03, 0.7, 1.1, -L - 0.012, -L + 0.08, C_TAIL, 0);
  g.box(-0.2, 0.2, 0.36, 0.52, -L - 0.01, -L + 0.03, C_ANDON, 0); g.box(-0.2, 0.2, 0.3, 0.46, L - 0.03, L + 0.014, C_ANDON, 0); // yellow kei plates
  g.box(-W + 0.04, W - 0.04, 0.18, 0.26, -L + 0.1, L - 0.1, C_DARK, 0);
  g.box(-W - 0.08, -W + 0.02, 0.93, 1.03, 0.6, 0.72, C_WHITE, 1); g.box(W - 0.02, W + 0.08, 0.93, 1.03, 0.6, 0.72, C_WHITE, 1);
  g.wheels(W - 0.09, 0.27, 0.18, [-1.18, 1.2], C_TYRE);
  return g.build();
}
function geoTruck() {
  const g = new GB(), W = 0.95;
  g.box(-0.55, 0.55, 0.42, 0.62, -2.6, 2.2, C_DARK, 0);                                    // chassis
  g.box(-W, W, 0.72, 2.75, -2.7, 1.22, C_CARGO, 0);                                        // cargo box
  g.box(-W - 0.012, W + 0.012, 0.72, 0.8, -2.7, 1.22, C_CHROME, 0);
  g.box(-W - 0.012, W + 0.012, 1.45, 1.75, -2.2, 0.7, C_WHITE, 1);                         // company stripe
  g.box(-W + 0.06, W - 0.06, 0.8, 2.68, -2.715, -2.69, C_SILVER, 0);                       // rear doors
  g.box(-0.02, 0.02, 0.8, 2.68, -2.725, -2.7, C_DARK, 0);
  g.taper(0, W - 0.02, W - 0.02, 0.5, 1.3, 1.32, 2.7, 1.32, 2.7, C_WHITE, 1);              // cab lower
  g.taper(0, W - 0.03, W - 0.1, 1.3, 2.05, 1.32, 2.7, 1.32, 2.52, C_GLASS, 0);             // cab glass
  g.box(-W + 0.03, W - 0.03, 1.3, 2.05, 1.32, 1.6, C_WHITE, 1);                            // cab back wall
  g.taper(0, W - 0.09, W - 0.12, 2.05, 2.12, 1.32, 2.53, 1.32, 2.48, C_WHITE, 1);          // cab roof
  g.box(-W + 0.06, -W + 0.38, 0.62, 0.8, 2.6, 2.712, C_LAMP, 0); g.box(W - 0.38, W - 0.06, 0.62, 0.8, 2.6, 2.712, C_LAMP, 0);
  g.box(-W + 0.02, W - 0.02, 0.4, 0.56, 2.5, 2.72, C_DARK, 0);
  g.box(-W + 0.04, -W + 0.3, 0.5, 0.66, -2.72, -2.6, C_TAIL, 0); g.box(W - 0.3, W - 0.04, 0.5, 0.66, -2.72, -2.6, C_TAIL, 0);
  g.box(-W - 0.14, -W + 0.02, 1.5, 1.8, 2.42, 2.5, C_DARK, 0); g.box(W - 0.02, W + 0.14, 1.5, 1.8, 2.42, 2.5, C_DARK, 0);
  g.wheels(W - 0.13, 0.4, 0.26, [-1.65, 1.95], C_TYRE);
  return g.build();
}
function geoBus() {
  const g = new GB(), L = 5.3, W = 1.25;
  g.box(-W, W, 0.36, 3.02, -L, L, C_CREAM, 0);                                             // body
  g.box(-W - 0.012, W + 0.012, 0.36, 1.08, -L - 0.012, L + 0.012, C_WHITE, 1);             // operator colour skirt
  g.box(-W - 0.014, W + 0.014, 1.18, 1.3, -L - 0.014, L + 0.014, C_WHITE, 1);              // pin stripe
  g.box(-W - 0.016, W + 0.016, 1.5, 2.42, -L + 0.5, L - 0.35, C_GLASS, 0);                 // side windows
  for (let i = 0; i < 6; i++) { const z = -L + 1.6 + i * 1.45; g.box(-W - 0.02, W + 0.02, 1.5, 2.42, z, z + 0.08, C_CREAM, 0); }
  g.box(-W + 0.1, W - 0.1, 1.32, 2.5, L - 0.05, L + 0.02, C_GLASS, 0);                     // windscreen
  g.box(-0.72, 0.72, 2.56, 2.9, L - 0.05, L + 0.022, C_DARK, 0); g.box(-0.6, 0.6, 2.62, 2.84, L, L + 0.03, C_LED, 0); // destination sign
  g.box(-W + 0.14, W - 0.14, 1.7, 2.45, -L - 0.02, -L + 0.05, C_GLASS, 0);                 // rear window
  g.box(-0.4, 0.4, 2.56, 2.84, -L - 0.022, -L + 0.05, C_DARK, 0);
  g.box(-W + 0.1, -W + 0.5, 0.56, 0.78, L - 0.05, L + 0.03, C_LAMP, 0); g.box(W - 0.5, W - 0.1, 0.56, 0.78, L - 0.05, L + 0.03, C_LAMP, 0);
  g.box(-W + 0.08, -W + 0.3, 0.9, 1.4, -L - 0.03, -L + 0.05, C_TAIL, 0); g.box(W - 0.3, W - 0.08, 0.9, 1.4, -L - 0.03, -L + 0.05, C_TAIL, 0);
  g.box(-W - 0.018, -W + 0.05, 0.46, 2.46, L - 1.35, L - 0.45, C_DARK, 0);                 // front door (left side = kerb side in Japan)
  g.box(-W - 0.018, -W + 0.05, 0.46, 2.46, -0.9, 0.3, C_DARK, 0);                          // middle door
  g.box(-0.8, 0.8, 3.02, 3.2, -L + 1.0, -L + 3.2, C_ROOF, 0);                              // air conditioner
  g.box(-W + 0.05, W - 0.05, 0.22, 0.38, -L + 0.2, L - 0.2, C_DARK, 0);
  g.box(-W - 0.2, -W + 0.02, 1.9, 2.3, L - 0.15, L - 0.05, C_DARK, 0); g.box(W - 0.02, W + 0.2, 1.9, 2.3, L - 0.15, L - 0.05, C_DARK, 0);
  g.wheels(W - 0.16, 0.48, 0.3, [-2.9, 2.75], C_TYRE);
  return g.build();
}
// One commuter train car (20 m): stainless body, line-colour bands (tint), dark windows/doors.
function geoTrain() {
  const g = new GB(), L = TRAIN_CAR / 2 - TRAIN_GAP / 2, W = 1.45;
  g.box(-W, W, 1.05, 3.55, -L, L, C_SILVER, 0);
  g.taper(0, W, W - 0.35, 3.55, 3.75, -L, L, -L + 0.1, L - 0.1, C_ROOF, 0);
  g.box(-0.7, 0.7, 3.75, 3.98, -3.2, 3.2, C_ROOF, 0);                                      // roof air conditioner
  g.box(-W - 0.014, W + 0.014, 1.62, 1.86, -L, L, C_WHITE, 1);                             // waist band
  g.box(-W - 0.014, W + 0.014, 3.3, 3.5, -L, L, C_WHITE, 1);                               // roof-line band
  for (let d = 0; d < 4; d++) {                                                            // four doors per side
    const z = -L + 2.45 + d * 4.83;
    g.box(-W - 0.02, W + 0.02, 1.12, 3.2, z - 0.68, z + 0.68, C_CHROME, 0);
    g.box(-W - 0.026, W + 0.026, 2.05, 3.0, z - 0.56, z - 0.06, C_GLASS, 0); g.box(-W - 0.026, W + 0.026, 2.05, 3.0, z + 0.06, z + 0.56, C_GLASS, 0);
    if (d < 3) g.box(-W - 0.02, W + 0.02, 2.0, 3.0, z + 1.05, z + 3.78, C_GLASS, 0);       // windows between doors
  }
  g.box(-W + 0.2, W - 0.2, 1.9, 3.1, L - 0.02, L + 0.02, C_GLASS, 0); g.box(-W + 0.2, W - 0.2, 1.9, 3.1, -L - 0.02, -L + 0.02, C_GLASS, 0); // end windows
  g.box(-W + 0.1, W - 0.1, 1.2, 1.6, L - 0.02, L + 0.024, C_WHITE, 1); g.box(-W + 0.1, W - 0.1, 1.2, 1.6, -L - 0.024, -L + 0.02, C_WHITE, 1);
  g.box(-W + 0.15, W - 0.15, 0.5, 1.05, -L + 0.5, L - 0.5, C_UNDER, 0);                    // underfloor equipment
  g.box(-W + 0.08, W - 0.08, 0.62, 1.0, -3.4, -0.6, C_ROOF, 0); g.box(-W + 0.08, W - 0.08, 0.58, 1.0, 1.2, 3.0, C_CHROME, 0); // equipment cases
  for (const zc of [-L + 2.6, L - 2.6]) {                                                  // bogies: frame, axle boxes, wheels
    g.box(-1.12, 1.12, 0.36, 0.72, zc - 1.55, zc + 1.55, C_BOGIE, 0);
    for (const zw of [zc - 1.05, zc + 1.05]) {
      g.wheel(-0.72, 0.43, zw, 0.43, 0.14, C_BOGIE); g.wheel(0.72, 0.43, zw, 0.43, 0.14, C_BOGIE);
      g.box(-1.16, -1.1, 0.3, 0.56, zw - 0.16, zw + 0.16, C_UNDER, 0); g.box(1.1, 1.16, 0.3, 0.56, zw - 0.16, zw + 0.16, C_UNDER, 0);
    }
  }
  g.box(-0.5, 0.5, 1.0, 3.0, L, L + TRAIN_GAP / 2, C_DARK, 0); g.box(-0.5, 0.5, 1.0, 3.0, -L - TRAIN_GAP / 2, -L, C_DARK, 0); // gangways
  return g.build();
}
// Driving-cab end fitted over the +z end of the first car (and, turned round, over the last car):
// body-coloured front with an inset windscreen, destination display, line-colour band, head / tail lamps, skirt and coupler.
function geoTrainCab() {
  const g = new GB(), L = TRAIN_CAR / 2 - TRAIN_GAP / 2, W = 1.45, D = 0.62, F = L + D;
  g.box(-W, W, 1.05, 3.55, L - 0.01, F, C_SILVER, 0);                                      // cab shell
  g.taper(0, W, W - 0.35, 3.55, 3.75, L - 0.1, F, L - 0.1, F - 0.12, C_ROOF, 0);
  g.box(-W - 0.014, W + 0.014, 1.62, 1.86, L - 0.01, F - 0.04, C_WHITE, 1);                // side bands run on to the front
  g.box(-W - 0.014, W + 0.014, 3.3, 3.5, L - 0.01, F - 0.04, C_WHITE, 1);
  g.box(-W - 0.018, W + 0.018, 2.05, 3.0, L + 0.1, L + 0.46, C_GLASS, 0);                  // cab side windows
  g.box(-W + 0.13, W - 0.13, 1.98, 3.28, F - 0.02, F + 0.02, C_GLASS, 0);                  // windscreen in a body-colour frame
  g.box(-0.035, 0.035, 1.98, 3.28, F, F + 0.028, C_SILVER, 0);                             // centre pillar
  g.box(-0.62, -0.1, 3.02, 3.22, F, F + 0.03, C_LED, 0);                                   // destination display
  g.box(0.14, 0.5, 3.02, 3.22, F, F + 0.03, C_ANDON, 0);                                   // train number
  g.box(-W + 0.06, W - 0.06, 1.42, 1.9, F - 0.02, F + 0.024, C_WHITE, 1);                  // line-colour band under the windscreen
  for (let sd = -1; sd <= 1; sd += 2) {
    g.box(sd > 0 ? 0.78 : -1.16, sd > 0 ? 1.16 : -0.78, 1.14, 1.34, F - 0.02, F + 0.03, C_LAMP, 0);   // head lamps
    g.box(sd > 0 ? 0.5 : -0.72, sd > 0 ? 0.72 : -0.5, 1.16, 1.32, F - 0.02, F + 0.03, C_TAIL, 0);     // tail lamps
  }
  g.taper(0, W - 0.06, W - 0.02, 0.42, 1.05, L + 0.1, F - 0.12, L + 0.1, F - 0.02, C_UNDER, 0);       // skirt
  g.box(-0.16, 0.16, 0.6, 0.86, F - 0.14, F + 0.3, C_BOGIE, 0);                            // coupler
  g.box(-0.24, 0.24, 0.56, 0.9, F + 0.2, F + 0.34, C_UNDER, 0);
  return g.build();
}

function tintMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float tint;\n' + sh.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n\tvColor.xyz = mix( color.rgb, color.rgb * instanceColor.xyz, tint );\n#endif');
  };
  return m;
}

// write T(x,y,z)·Ry(heading: sin=s,cos=c)·Rx(sin=sa,cos=ca)·S(sx,sy,sz) into a[o..o+15]
function wm(a, o, x, y, z, s, c, sa, ca, sx, sy, sz) {
  a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0;
  a[o + 4] = s * sa * sy; a[o + 5] = ca * sy; a[o + 6] = c * sa * sy; a[o + 7] = 0;
  a[o + 8] = s * ca * sz; a[o + 9] = -sa * sz; a[o + 10] = c * ca * sz; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}

function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

// ---------------------------------------------------------------- Traffic
export class Traffic {
  constructor(G) {
    this.G = G;
    this.segs = { veh: [], ped: [], rail: [] };
    this._cellSegs = new Map();
    this._hash = new Map();
    this._candSeg = []; this._candVi = [];
    this._hooked = false; this._inScene = false;
    this._bx = 0; this._bz = 0; this._based = false;
    this._px = 0; this._pz = 0; this._fx = 0; this._fz = -1;   // player position, camera forward (xz)
    this._burst = 5; this._trainTimer = 6; this._time = 0; this._tick = 0;
    this._sx = 0; this._sz = 0;                                  // scratch outputs
    this._oSeg = null; this._oDir = 1; this._oVi = 0; this._oDot = 1;

    let maxCars = 0, maxPeds = 0;
    for (const k in QUALITY) { maxCars = Math.max(maxCars, QUALITY[k].cars | 0); maxPeds = Math.max(maxPeds, QUALITY[k].peds | 0); }
    this.capCars = Math.max(maxCars, 8); this.capPeds = Math.max(maxPeds, 8);
    this.maxCars = this.capCars; this.maxPeds = this.capPeds; this.maxTrains = 1;

    this.cars = []; for (let i = 0; i < this.capCars; i++) this.cars.push({
      id: i, st: S_OFF, seg: null, dir: 1, s: 0, i: 0, type: 0, len: 4.5, hw: 0.85, x: 0, z: 0, y: 0, hx: 0, hz: 1, off: 0, lane: 0, laneSign: 1,
      v: 0, vf: 1, scale: 0, stuck: 0, pit: 0, r: 0, g: 0, b: 0, nPicked: false, nSeg: null, nDir: 1, nVi: 0, nDot: 1,
    });
    this.peds = []; for (let i = 0; i < this.capPeds; i++) this.peds.push({
      id: i, st: S_OFF, seg: null, dir: 1, s: 0, i: 0, off: 0, rnd: 0, x: 0, z: 0, hx: 0, hz: 1, v: 1.3, ph: 0, amp: 0, H: 1, wide: 1, scale: 0,
      idle: 0, phone: false, av: 0, gy: 0, gyT: 0, shirt: SHIRT_COLORS[0], pants: PANTS_COLORS[0], skin: SKIN_COLORS[0], hair: HAIR_COLORS[0], shoe: SHOE_COLORS[0], bob: 0,
    });
    this.trains = []; for (let i = 0; i < MAX_TRAINS; i++) this.trains.push({
      on: false, cSeg: new Array(CHAIN).fill(null), cDir: new Int8Array(CHAIN), cA: new Float64Array(CHAIN), n: 0, t: 0, over: 0, ended: false,
      v: TRAIN_SPEED, ncars: 10, clen: TRAIN_CAR, col: TRAIN_COLORS[0], hx: 0, hz: 0, hhx: 0, hhz: 1,
    });

    // ---- meshes (≤9 draw calls: 5 vehicle types, pedestrian limbs, pedestrian heads, train cars, train cab ends)
    this.group = new THREE.Group(); this.group.name = 'traffic';
    this.carMat = tintMaterial();
    const geos = [geoSedan(false), geoKei(), geoSedan(true), geoTruck(), geoBus()];
    this.carMeshes = geos.map((g) => this._mkMesh(g, this.carMat, this.capCars));
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, -0.5, 0);
    this.pedMat = new THREE.MeshLambertMaterial();
    this.pedBox = this._mkMesh(box, this.pedMat, this.capPeds * PED_BOXES);
    this.pedHead = this._mkMesh(new THREE.IcosahedronGeometry(1, 1), this.pedMat, this.capPeds * PED_HEADS);
    this.trainMesh = this._mkMesh(geoTrain(), this.carMat, MAX_TRAINS * MAX_TRAIN_CARS);
    this.cabMesh = this._mkMesh(geoTrainCab(), this.carMat, MAX_TRAINS * 2);
    this.applyQuality();
  }

  _mkMesh(geo, mat, cap) {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.count = 0; m.castShadow = true; m.receiveShadow = false; m.matrixAutoUpdate = true;
    this.group.add(m);
    return m;
  }

  async init() { this._hook(); }

  applyQuality() {
    const q = (this.G.config && this.G.config.q) || QUALITY.mid;
    this.maxCars = Math.min(this.capCars, Math.max(0, q.cars | 0));
    this.maxPeds = Math.min(this.capPeds, Math.max(0, q.peds | 0));
    this.maxTrains = q.viewRadius >= 450 ? 2 : 1;
    const sh = !!q.shadow;
    for (const m of this.carMeshes) m.castShadow = sh;
    this.pedBox.castShadow = sh; this.pedHead.castShadow = sh; this.trainMesh.castShadow = sh; this.cabMesh.castShadow = sh;
    // entities above the new limit leave gracefully
    let n = 0; for (const c of this.cars) if (c.st !== S_OFF) { if (++n > this.maxCars && c.st !== S_OUT) c.st = S_OUT; }
    n = 0; for (const p of this.peds) if (p.st !== S_OFF) { if (++n > this.maxPeds && p.st !== S_OUT) p.st = S_OUT; }
  }

  // drop everything and repopulate quickly around the (new) player position
  reset() {
    for (const c of this.cars) { c.st = S_OFF; c.seg = null; c.nSeg = null; }
    for (const p of this.peds) { p.st = S_OFF; p.seg = null; }
    for (const t of this.trains) this._killTrain(t);
    this._burst = 5; this._trainTimer = 5 + Math.random() * 6; this._based = false;
    for (const m of this.carMeshes) m.count = 0;
    this.pedBox.count = 0; this.pedHead.count = 0; this.trainMesh.count = 0; this.cabMesh.count = 0;
  }

  dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    for (const m of this.carMeshes) m.geometry.dispose();
    this.pedBox.geometry.dispose(); this.pedHead.geometry.dispose(); this.trainMesh.geometry.dispose(); this.cabMesh.geometry.dispose();
    this.carMat.dispose(); this.pedMat.dispose();
  }

  // ------------------------------------------------------------ world data
  _hook() {
    if (this._hooked) return;
    const w = this.G.world; if (!w) return;
    this._hooked = true;
    if (typeof w.onCellBuilt === 'function') w.onCellBuilt((c) => this._addCell(c));
    if (typeof w.onCellDisposed === 'function') w.onCellDisposed((c) => this._removeCell(c));
    if (w.cells && typeof w.cells.forEach === 'function') w.cells.forEach((c) => this._addCell(c));
  }

  _hkey(ix, iz) { return (ix + 60000) * 131072 + (iz + 60000); }

  _addCell(cell) {
    if (!cell || this._cellSegs.has(cell.key)) return;
    const list = [], roads = cell.roads || [];
    for (let r = 0; r < roads.length; r++) { const s = this._mkSeg(roads[r], cell); if (s) list.push(s); }
    this._cellSegs.set(cell.key, list);
    for (const s of list) {
      if (s.kind & K_VEH) this.segs.veh.push(s);
      if (s.pedW > 0) this.segs.ped.push(s);
      if (s.kind & K_RAIL) this.segs.rail.push(s);
      for (let v = 0; v < s.n; v++) {
        const k = this._hkey(Math.floor(s.px[v] / HASH), Math.floor(s.pz[v] / HASH));
        let b = this._hash.get(k); if (!b) { b = []; this._hash.set(k, b); }
        b.push(s, v);
      }
    }
    // signal stop points: major intersections lying on a vehicle polyline vertex
    const nodes = cell.nodes || [];
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i]; if (!nd || !nd.major) continue;
      let rad = 6; if (nd.arms) for (const a of nd.arms) rad = Math.max(rad, (a.width || 0) * 0.5 + (a.sidewalk || 0) + 2.5);
      for (const s of list) {
        if (!(s.kind & K_VEH) || s.ey || s.y > 1) continue;
        for (let v = 0; v < s.n; v++) {
          const dx = s.px[v] - nd.x, dz = s.pz[v] - nd.z;
          if (dx * dx + dz * dz < 2.25) { (s.stops || (s.stops = [])).push(s.cum[v], nd.x, nd.z, rad); break; }
        }
      }
    }
  }

  _removeCell(cell) {
    if (!cell) return;
    const list = this._cellSegs.get(cell.key); if (!list) return;
    this._cellSegs.delete(cell.key);
    for (const s of list) {
      s.alive = false;
      for (let v = 0; v < s.n; v++) {
        const k = this._hkey(Math.floor(s.px[v] / HASH), Math.floor(s.pz[v] / HASH));
        const b = this._hash.get(k); if (!b) continue;
        for (let j = b.length - 2; j >= 0; j -= 2) if (b[j] === s) b.splice(j, 2);
        if (!b.length) this._hash.delete(k);
      }
    }
    const alive = (s) => s.alive;
    this.segs.veh = this.segs.veh.filter(alive); this.segs.ped = this.segs.ped.filter(alive); this.segs.rail = this.segs.rail.filter(alive);
  }

  _mkSeg(road, cell) {
    if (!road || road.tunnel || !road.pts || road.pts.length < 4) return null;
    const cls = road.cls, sub = road.sub || '';
    let kind = 0, pedW = 0, y = ROAD_Y;
    const width = +road.width || 4, sidewalk = +road.sidewalk || 0;
    if (cls === 'rail') { if (sub === 'subway' || sub === 'platform') return null; kind = K_RAIL; }
    else if (cls === 'motorway') { kind = K_VEH; if (road.bridge) y = DECK_Y; }
    else if (cls === 'trunk' || cls === 'primary' || cls === 'secondary' || cls === 'tertiary') { kind = K_VEH | K_WALK; pedW = sidewalk > 0 ? 1 : 0.25; }
    else if (cls === 'minor') { kind = width >= 3 * WF ? K_VEH | K_WALK : K_WALK; pedW = 0.5; }   // a back street narrower than 3 m takes no cars
    else if (cls === 'service') { kind = K_WALK; pedW = 0.12; }
    else if (cls === 'path') { if (sub === 'platform') return null; kind = K_WALK; pedW = sub === 'cycleway' ? 0.3 : 0.9; }
    else return null;
    // compact copy without duplicate / non-finite points
    const src = road.pts, m = src.length >> 1;
    let n = 0; const px = new Float64Array(m), pz = new Float64Array(m);
    const el = (kind & K_VEH) && road.elev && road.elev.length >= m ? road.elev : null, ey = el ? new Float32Array(m) : null;
    const rl = el && road.elevRel && road.elevRel.length >= m ? road.elevRel : el, er = el ? new Float32Array(m) : null;   // height above the ground
    const bridge = road.ey && road.on && road.ey.length >= m, by = bridge ? new Float32Array(m) : null, on = bridge ? new Uint8Array(m) : null;   // deck of a bridge: height per point, 1 for a piece on it
    for (let i = 0; i < m; i++) {
      const x = src[i * 2], z = src[i * 2 + 1];
      if (!(x === x && z === z) || !isFinite(x) || !isFinite(z)) continue;
      if (n && Math.abs(x - px[n - 1]) < 1e-3 && Math.abs(z - pz[n - 1]) < 1e-3) { if (on && road.on[i]) { on[n - 1] = 1; by[n - 1] = road.ey[i]; } continue; }
      if (on) { on[n] = road.on[i]; by[n] = road.ey[i]; }
      if (ey) { ey[n] = +el[i] || 0; er[n] = +rl[i] || 0; }
      px[n] = x; pz[n] = z; n++;
    }
    if (n < 2) return null;
    const cum = new Float64Array(n), dx = new Float32Array(n - 1), dz = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      const ex = px[i + 1] - px[i], ez = pz[i + 1] - pz[i], l = Math.hypot(ex, ez);
      dx[i] = ex / l; dz[i] = ez / l; cum[i + 1] = cum[i] + l;
    }
    const len = cum[n - 1]; if (!(len > 0.05)) return null;
    const ow = road.oneway === -1 || road.oneway === '-1' ? -1 : (road.oneway ? 1 : 0);
    return {
      road, cell, cls, sub, kind, pedW, width, sidewalk, ow, y, ey, er, by, on, n, px, pz, cum, dx, dz, len, alive: true, stops: null,
      swSide: sidewalk > 0 && (road.swSide | 0) === 1 ? 1 : 0,   // 1: divided-road half, sidewalk on the left of the polyline only
      major: cls !== 'minor' && (kind & K_VEH) !== 0, speed: VEH_SPEED[cls] || 5.6,
    };
  }

  // candidates (seg, vertex) connected to point (x,z); result in _candSeg/_candVi, returns count
  _query(x, z, mask, excl) {
    let cn = 0; const ix = Math.floor(x / HASH), iz = Math.floor(z / HASH);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const bk = this._hash.get(this._hkey(ix + a, iz + b)); if (!bk) continue;
      for (let k = 0; k < bk.length; k += 2) {
        const s = bk[k]; if (s === excl || !(s.kind & mask) || !s.alive) continue;
        const v = bk[k + 1], ddx = s.px[v] - x, ddz = s.pz[v] - z;
        if (ddx * ddx + ddz * ddz <= JOIN_R2) { this._candSeg[cn] = s; this._candVi[cn] = v; cn++; }
      }
    }
    return cn;
  }

  _sample(seg, i, s) { const t = s - seg.cum[i]; this._sx = seg.px[i] + seg.dx[i] * t; this._sz = seg.pz[i] + seg.dz[i] * t; }

  // terrain height under a point (the world's surface; 0 while there is none)
  _gy(x, z) {
    const w = this.G.world;
    if (w && typeof w.terrainY === 'function') { const g = w.terrainY(x, z); if (g === g) return g; }
    return 0;
  }
  // what a way lies on at parameter s of its piece i: the deck of a bridge, else the ground under (x, z)
  _floorAt(seg, i, s, x, z) {
    if (!seg.on || !seg.on[i]) return this._gy(x, z);
    const l = seg.cum[i + 1] - seg.cum[i], t = l > 1e-6 ? (s - seg.cum[i]) / l : 0;
    return seg.by[i] + (seg.by[i + 1] - seg.by[i]) * (t < 0 ? 0 : t > 1 ? 1 : t);
  }
  // road surface height at parameter s of piece i (elevated expressways follow the deck profile of the world mesh)
  _segY(seg, i, s) {
    const e = seg.ey; if (!e) return seg.y;
    const l = seg.cum[i + 1] - seg.cum[i], t = l > 1e-6 ? (s - seg.cum[i]) / l : 0;
    return e[i] + (e[i + 1] - e[i]) * (t < 0 ? 0 : t > 1 ? 1 : t);
  }

  _pieceAt(seg, s) {   // binary search for the piece containing parameter s
    let lo = 0, hi = seg.n - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (seg.cum[mid] <= s) lo = mid; else hi = mid - 1; }
    return lo;
  }

  // Choose the continuation at the end of `seg` travelling `dir`. mode: K_VEH / K_WALK / K_RAIL. Result in _oSeg/_oDir/_oVi/_oDot.
  _pickNext(seg, dir, mode, heavy) {
    const e = dir > 0 ? seg.n - 1 : 0, pi = dir > 0 ? seg.n - 2 : 0;
    const ex = seg.px[e], ez = seg.pz[e], tx = seg.dx[pi] * dir, tz = seg.dz[pi] * dir;
    const cn = this._query(ex, ez, mode, seg);
    let tot = 0, best = -2; this._oSeg = null;
    for (let k = 0; k < cn; k++) {
      const b = this._candSeg[k], vi = this._candVi[k];
      for (let d = 1; d >= -1; d -= 2) {
        if (d > 0 ? (vi >= b.n - 1 || b.len - b.cum[vi] < 1.5) : (vi <= 0 || b.cum[vi] < 1.5)) continue;
        const q = d > 0 ? vi : vi - 1, dot = (b.dx[q] * tx + b.dz[q] * tz) * d;
        let w;
        if (mode === K_VEH) {
          if (b.ow && b.ow !== d) continue;
          if (dot < -0.5) continue;
          if (dot < 0.5 && Math.abs((seg.er ? seg.er[e] : seg.y) - (b.er ? b.er[vi] : b.y)) > 1) continue;
          w = (dot > 0.8 ? 3.5 : 1) * (b.major ? 1.6 : 1) * (heavy && !b.major ? 0.1 : 1);
        } else if (mode === K_RAIL) {
          if (dot < 0.75) continue;
          if (dot > best) { best = dot; this._oSeg = b; this._oDir = d; this._oVi = vi; this._oDot = dot; }
          continue;
        } else {
          w = (dot < -0.8 ? 0.15 : 1) * (b.pedW + 0.1);
        }
        tot += w;
        if (Math.random() * tot < w) { this._oSeg = b; this._oDir = d; this._oVi = vi; this._oDot = dot; }
      }
    }
    return this._oSeg !== null;
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (!this._inScene) { if (this.G.scene) { this.G.scene.add(this.group); this._inScene = true; } else return; }
    this._hook();
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    this._time += dt; this._tick = (this._tick + 1) & 1023;
    const G = this.G, pl = G.player, cam = G.camera;
    if (pl && pl.pos) { this._px = pl.pos.x; this._pz = pl.pos.z; }
    else if (cam) { this._px = cam.position.x; this._pz = cam.position.z; }
    if (cam && cam.matrixWorld) {
      const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz);
      if (l > 1e-4) { this._fx = fx / l; this._fz = fz / l; }
    }
    if (!this._based || Math.abs(this._px - this._bx) > REBASE || Math.abs(this._pz - this._bz) > REBASE) {
      this._bx = Math.round(this._px); this._bz = Math.round(this._pz); this._based = true;
      this.group.position.set(this._bx, 0, this._bz);
    }
    const q = (G.config && G.config.q) || QUALITY.mid;
    this._view = q.viewRadius || 340;
    const pr = G.props;
    this._isRed = pr ? (typeof pr.isRed === 'function' ? pr.isRed : (typeof pr.signalIsRed === 'function' ? pr.signalIsRed : null)) : null;

    if (this._burst > 0 && this.segs.veh.length + this.segs.ped.length > 0) this._burst -= dt;
    const burst = this._burst > 0;
    this._spawn(burst);
    this._updCars(dt);
    this._updPeds(dt);
    this._updTrains(dt);
    this._write();
  }

  _spawn(burst) {
    let nc = 0, np = 0;
    for (let i = 0; i < this.cars.length; i++) if (this.cars[i].st !== S_OFF) nc++;
    for (let i = 0; i < this.peds.length; i++) if (this.peds[i].st !== S_OFF) np++;
    if (this.segs.veh.length) {
      let tries = burst ? 24 : 6, add = burst ? 4 : 1;
      while (nc < this.maxCars && add > 0 && tries-- > 0) if (this._spawnCar(burst)) { nc++; add--; }
    }
    if (this.segs.ped.length) {
      let tries = burst ? 30 : 6, add = burst ? 6 : 1;
      while (np < this.maxPeds && add > 0 && tries-- > 0) if (this._spawnPed(burst)) { np++; add--; }
    }
  }

  // visible-pop guard: positions in front of the camera must be further away than those behind it
  _spawnOk(x, z, minBack, minFront, maxR) {
    const dx = x - this._px, dz = z - this._pz, d = Math.hypot(dx, dz);
    if (d > maxR || d < minBack) return false;
    if (d < minFront && (dx * this._fx + dz * this._fz) > 0.25 * d) return false;
    return true;
  }

  // ------------------------------------------------------------ cars
  // signed left offset (travel frame) for this car on seg. The lanes are the ones the world mesher paints on a
  // carriageway of this width (≈ 3 m each); lane 0 is the kerb lane (left-hand traffic keeps left).
  _carLane(c, seg) {
    const w = seg.width, hw = w * 0.5;
    if (seg.ow) {
      const lanes = Math.min(6, Math.max(1, Math.floor((w - 0.45 * WF) / (3 * WF))));
      if (lanes === 1) return 0;
      const k = ((c.laneSign > 0 ? 0 : 1) + c.lane * 2) % lanes;
      return hw - 0.35 - (w - 0.7) / lanes * (k + 0.5);
    }
    if (w < 3.8 * WF) return Math.max(0, hw - 1.0);      // single-track street: keep left as far as the width allows
    const per = w >= 5.5 * WF ? Math.min(4, Math.max(1, Math.floor((hw - 0.2 * WF) / (2.9 * WF)))) : 1;
    return (hw - 0.35) * (per - 0.5 - (c.lane % per)) / per;
  }

  _spawnCar(burst) {
    const list = this.segs.veh, seg = list[(Math.random() * list.length) | 0];
    if (!seg || !seg.alive) return false;
    if (Math.random() > (seg.major ? 1 : 0.4) * Math.min(1, seg.len / 30)) return false;
    const s = Math.random() * seg.len, i = this._pieceAt(seg, s);
    this._sample(seg, i, s);
    const x = this._sx, z = this._sz, maxR = Math.min(this._view * 0.92, 300);
    if (burst ? !this._spawnOk(x, z, 28, 28, maxR) : !this._spawnOk(x, z, 60, Math.max(110, maxR * 0.55), maxR)) return false;
    for (let k = 0; k < this.cars.length; k++) {
      const o = this.cars[k]; if (o.st === S_OFF) continue;
      if (Math.abs(o.x - x) + Math.abs(o.z - z) < 20) return false;
    }
    let c = null; for (let k = 0; k < this.cars.length; k++) if (this.cars[k].st === S_OFF) { c = this.cars[k]; break; }
    if (!c) return false;
    const r = Math.random();
    let type = r < 0.34 ? T_SEDAN : r < 0.56 ? T_KEI : r < 0.75 ? T_TAXI : r < 0.92 ? T_TRUCK : T_BUS;
    if (type === T_BUS && (!seg.major || seg.width < 8 * WF || seg.cls === 'motorway')) type = T_SEDAN;
    if (type === T_TRUCK && seg.width < 5 * WF) type = T_KEI;
    const col = type === T_SEDAN ? pick(BODY_COLORS) : type === T_KEI ? pick(KEI_COLORS) : type === T_TAXI ? pick(TAXI_COLORS) : type === T_TRUCK ? pick(TRUCK_COLORS) : pick(BUS_COLORS);
    c.type = type; c.len = CAR_LEN[type]; c.hw = CAR_HALF_W[type]; c.r = col[0]; c.g = col[1]; c.b = col[2];
    c.seg = seg; c.dir = seg.ow ? seg.ow : (Math.random() < 0.5 ? 1 : -1); c.s = s; c.i = i;
    c.lane = Math.random() < 0.5 ? 0 : 1; c.laneSign = Math.random() < 0.5 ? -1 : 1;
    if (type === T_BUS) { c.lane = 0; c.laneSign = 1; }     // buses keep to the kerb lane
    c.off = this._carLane(c, seg);
    c.hx = seg.dx[i] * c.dir; c.hz = seg.dz[i] * c.dir;
    c.x = x + c.hz * c.off; c.z = z - c.hx * c.off; c.ry = seg.ey ? 0 : seg.y; c.y = seg.ey ? this._segY(seg, i, s) : c.ry + this._floorAt(seg, i, s, c.x, c.z); c.pit = 0;
    c.vf = (type === T_BUS ? 0.8 : type === T_TRUCK ? 0.88 : 0.9 + Math.random() * 0.2);
    c.v = seg.speed * c.vf * 0.8; c.stuck = 0; c.nPicked = false; c.nSeg = null;
    c.st = burst ? S_ON : S_IN; c.scale = burst ? 1 : 0.02;
    return true;
  }

  // is B inside A's forward conflict cone (crossing traffic)?
  _inCone(a, b) {
    const rx = b.x - a.x, rz = b.z - a.z, ah = rx * a.hx + rz * a.hz;
    if (ah < 0.5 || ah > 9 + a.len * 0.5 + b.len * 0.5) return false;
    return Math.abs(rx * a.hz - rz * a.hx) < 2.0 + b.len * 0.5;
  }

  _updCars(dt) {
    const cars = this.cars, px = this._px, pz = this._pz, despR = Math.min(this._view * 0.92, 300) + 70;
    const isRed = this._isRed, props = this.G.props;
    for (let n = 0; n < cars.length; n++) {
      const c = cars[n]; if (c.st === S_OFF) continue;
      let seg = c.seg;
      if (!seg || !seg.alive) { c.st = S_OFF; c.seg = null; continue; }
      if (c.st === S_IN) { c.scale += dt * 2.5; if (c.scale >= 1) { c.scale = 1; c.st = S_ON; } }
      else if (c.st === S_OUT) {
        c.scale -= dt * 3; if (c.scale <= 0.02) { c.st = S_OFF; c.seg = null; continue; }
        c.x += c.hx * c.v * dt; c.z += c.hz * c.v * dt; continue;
      }
      if (Math.abs(c.x - px) > despR || Math.abs(c.z - pz) > despR) { c.st = S_OUT; continue; }

      // ---- desired speed
      let vmax = seg.speed * c.vf, blockedByCar = false;
      const dEnd = c.dir > 0 ? seg.len - c.s : c.s;
      if (dEnd < 30 && (!c.nPicked || (c.nSeg && !c.nSeg.alive))) {
        c.nPicked = true;
        if (this._pickNext(seg, c.dir, K_VEH, c.type >= T_TRUCK)) { c.nSeg = this._oSeg; c.nDir = this._oDir; c.nVi = this._oVi; c.nDot = this._oDot; }
        else c.nSeg = null;
      }
      if (c.nPicked && c.nSeg && c.nDot < 0.75) { const lim = 3.2 + dEnd * 0.55; if (lim < vmax) vmax = lim; }
      const j = c.i + c.dir;                                    // bend inside the polyline
      if (j >= 0 && j < seg.n - 1) {
        const cosb = seg.dx[c.i] * seg.dx[j] + seg.dz[c.i] * seg.dz[j];
        if (cosb < 0.8) { const dv = c.dir > 0 ? seg.cum[c.i + 1] - c.s : c.s - seg.cum[c.i], lim = 3.2 + dv * 0.55; if (lim < vmax) vmax = lim; }
      }
      // player ahead in lane → stop
      {
        const rx = px - c.x, rz = pz - c.z, ah = rx * c.hx + rz * c.hz;
        if (ah > -0.5 && ah < 26 && Math.abs(rx * c.hz - rz * c.hx) < c.hw + 0.95) {
          const gap = ah - c.len * 0.5 - 2.6, lim = gap > 0 ? Math.sqrt(2 * BRAKE * gap) : 0;
          if (lim < vmax) vmax = lim;
        }
      }
      // other vehicles
      for (let m = 0; m < cars.length; m++) {
        if (m === n) continue; const o = cars[m]; if (o.st === S_OFF || o.scale < 0.5) continue;
        const rx = o.x - c.x, rz = o.z - c.z;
        if (rx > 40 || rx < -40 || rz > 40 || rz < -40 || Math.abs(o.y - c.y) > 2) continue;
        const ah = rx * c.hx + rz * c.hz; if (ah < 0.5) continue;
        const hd = c.hx * o.hx + c.hz * o.hz;
        if (hd > 0.5) {
          if (ah > 34 || Math.abs(rx * c.hz - rz * c.hx) > c.hw + o.hw - 0.25) continue;
          const gap = ah - (c.len + o.len) * 0.5 - 2.2;
          const lim = gap > 0 ? Math.sqrt(o.v * o.v * 0.8 + 2 * BRAKE * 0.6 * gap) : 0;
          if (lim < vmax) vmax = lim;
        } else if (hd > -0.5) {
          if (!this._inCone(c, o)) continue;
          if (this._inCone(o, c) && c.id < o.id) continue;       // mutual: lower id goes first
          const gap = ah - c.len * 0.5 - o.len * 0.5 - 1.5, lim = gap > 0 ? Math.sqrt(2 * BRAKE * gap) : 0;
          if (lim < vmax) { vmax = lim; if (lim < 0.5) blockedByCar = true; }
        }
      }
      // red signal at the next major intersection (only if Props exposes a phase helper)
      if (isRed && seg.stops) {
        const st = seg.stops;
        for (let k = 0; k < st.length; k += 4) {
          const ahead = (st[k] - c.s) * c.dir; if (ahead < 0 || ahead > 60) continue;
          const gap = ahead - st[k + 3] - c.len * 0.5;
          if (gap < -2.5) continue;                              // already inside the junction: clear it
          let red = false; try { red = !!isRed.call(props, st[k + 1], st[k + 2], c.hx, c.hz); } catch (e) { red = false; }
          if (red) { const lim = gap > 0 ? Math.sqrt(2 * BRAKE * 0.5 * gap) : 0; if (lim < vmax) vmax = lim; }
        }
      }
      if (c.v > vmax) c.v = vmax; else { c.v += ACCEL * dt; if (c.v > vmax) c.v = vmax; }
      if (blockedByCar && c.v < 0.2) { c.stuck += dt; if (c.stuck > 7) { c.st = S_OUT; continue; } } else c.stuck = 0;

      // ---- advance along the polyline, stitching into the next one
      c.s += c.dir * c.v * dt;
      let guard = 0;
      while (guard++ < 6) {
        if (c.dir > 0) {
          while (c.i < seg.n - 2 && c.s > seg.cum[c.i + 1]) c.i++;
          if (c.s <= seg.len) break;
        } else {
          while (c.i > 0 && c.s < seg.cum[c.i]) c.i--;
          if (c.s >= 0) break;
        }
        const over = c.dir > 0 ? c.s - seg.len : -c.s;
        if (!c.nPicked || (c.nSeg && !c.nSeg.alive)) {
          if (this._pickNext(seg, c.dir, K_VEH, c.type >= T_TRUCK)) { c.nSeg = this._oSeg; c.nDir = this._oDir; c.nVi = this._oVi; } else c.nSeg = null;
        }
        if (!c.nSeg) { c.s = c.dir > 0 ? seg.len : 0; c.st = S_OUT; break; }
        seg = c.seg = c.nSeg; c.dir = c.nDir;
        c.i = c.dir > 0 ? c.nVi : c.nVi - 1; c.s = seg.cum[c.nVi] + c.dir * over;
        c.nPicked = false; c.nSeg = null;
      }
      if (c.st === S_OUT) continue;
      // ---- pose: smoothed heading, lane offset to the LEFT of travel
      const tx = seg.dx[c.i] * c.dir, tz = seg.dz[c.i] * c.dir;
      const k = Math.min(1, dt * (0.6 + c.v * 0.55));
      let hx = c.hx + (tx - c.hx) * k, hz = c.hz + (tz - c.hz) * k; const hl = Math.hypot(hx, hz);
      if (hl > 1e-5) { c.hx = hx / hl; c.hz = hz / hl; } else { c.hx = tx; c.hz = tz; }
      c.off += (this._carLane(c, seg) - c.off) * Math.min(1, dt * 1.5);
      this._sample(seg, c.i, c.s);
      c.x = this._sx + c.hz * c.off; c.z = this._sz - c.hx * c.off;
      if (seg.ey) {                                             // viaduct / ramp: follow the deck and pitch with its slope
        c.y += (this._segY(seg, c.i, c.s) - c.y) * Math.min(1, dt * 8); c.ry = NaN;
        const l = seg.cum[c.i + 1] - seg.cum[c.i], sl = l > 1e-3 ? (seg.ey[c.i + 1] - seg.ey[c.i]) / l * c.dir : 0;
        c.pit += (sl - c.pit) * Math.min(1, dt * 3);
      } else {                                                  // at grade: on the terrain or a bridge, pitched with the slope under the wheels
        const g = this._floorAt(seg, c.i, c.s, c.x, c.z), up = seg.on && seg.on[c.i], l = up ? seg.cum[c.i + 1] - seg.cum[c.i] : 0;
        const sl = up ? (l > 1e-3 ? (seg.by[c.i + 1] - seg.by[c.i]) / l * c.dir : 0) : (this._gy(c.x + c.hx * 1.4, c.z + c.hz * 1.4) - this._gy(c.x - c.hx * 1.4, c.z - c.hz * 1.4)) / 2.8;
        if (!(c.ry === c.ry)) c.ry = c.y - g;
        c.ry += (seg.y - c.ry) * Math.min(1, dt * 1.2); c.y = g + c.ry;
        c.pit += (sl - c.pit) * Math.min(1, dt * 5);
      }
    }
  }

  // ------------------------------------------------------------ pedestrians
  _pedOff(seg, rnd, sign) {
    if (seg.sidewalk > 0) return sign * (seg.width * 0.5 + seg.sidewalk * (0.28 + 0.44 * rnd));
    if (seg.cls === 'path') return sign * (0.15 + rnd * Math.max(0.2, Math.min(seg.width, 3) * 0.5 - 0.6));
    return sign * Math.max(0.3, seg.width * 0.5 - 0.4 - 0.3 * rnd);
  }

  // height of the paving under a walker: the world's own ground query when it has one, otherwise the raised
  // sidewalk strip (0.15 m, see the world mesher) beside the carriageway of the street being followed
  _pedGround(p, seg, i) {
    const w = this.G.world;
    if (w && typeof w.groundY === 'function') {
      // (from the height he walks at, so that he stays on, or under, a bridge)
      let g = NaN; try { g = +w.groundY(p.x, p.z, seg.on && seg.on[i] ? this._floorAt(seg, i, p.s, p.x, p.z) : p.gy); } catch (e) { g = NaN; }
      if (g === g) return g;
    }
    if (!(seg.sidewalk > 0)) return 0;
    const t = (p.x - seg.px[i]) * seg.dx[i] + (p.z - seg.pz[i]) * seg.dz[i];
    const lat = (p.x - seg.px[i]) * seg.dz[i] - (p.z - seg.pz[i]) * seg.dx[i], al = lat < 0 ? -lat : lat;
    if (seg.swSide && lat < 0) return 0;
    if (t < -0.5 || t > seg.cum[i + 1] - seg.cum[i] + 0.5) return p.gyT;         // rounding a corner: keep the last level
    return al >= seg.width * 0.5 && al <= seg.width * 0.5 + seg.sidewalk + 0.3 ? SIDEWALK_Y : 0;
  }

  _spawnPed(burst) {
    const list = this.segs.ped, seg = list[(Math.random() * list.length) | 0];
    if (!seg || !seg.alive) return false;
    if (Math.random() > seg.pedW * Math.min(1, seg.len / 12)) return false;
    let s = Math.random() * seg.len, sign = seg.swSide ? 1 : (Math.random() < 0.5 ? -1 : 1);
    const idle = Math.random() < 0.18;
    if (idle && seg.cell && seg.cell.pois && seg.cell.pois.length) {     // stand near a real POI entrance if one is close to this street
      const poi = seg.cell.pois[(Math.random() * seg.cell.pois.length) | 0];
      let bd = 40 * 40, bv = -1;
      for (let v = 0; v < seg.n; v++) { const ddx = seg.px[v] - poi.x, ddz = seg.pz[v] - poi.z, d2 = ddx * ddx + ddz * ddz; if (d2 < bd) { bd = d2; bv = v; } }
      if (bv >= 0) {
        s = Math.min(seg.len - 0.01, Math.max(0.01, seg.cum[bv] + (Math.random() - 0.5) * 6));
        const q = Math.min(bv, seg.n - 2);
        sign = seg.swSide || ((poi.x - seg.px[bv]) * seg.dz[q] - (poi.z - seg.pz[bv]) * seg.dx[q]) >= 0 ? 1 : -1;
      }
    }
    const i = this._pieceAt(seg, s), rnd = Math.random();
    let off = this._pedOff(seg, idle ? 0.9 + rnd * 0.2 : rnd, sign);
    if (idle && seg.sidewalk <= 0 && seg.cls !== 'path') off = sign * Math.max(0.3, seg.width * 0.5 - 0.25);
    this._sample(seg, i, s);
    const x = this._sx + seg.dz[i] * off, z = this._sz - seg.dx[i] * off;
    if (burst ? !this._spawnOk(x, z, 7, 7, 130) : !this._spawnOk(x, z, 22, 55, 135)) return false;
    const w = this.G.world;
    if (w && typeof w.isBlocked === 'function') { try { if (w.isBlocked(x, z, 0.3, true)) return false; } catch (e) { /* world not ready */ } }
    for (let k = 0; k < this.peds.length; k++) {
      const o = this.peds[k]; if (o.st !== S_OFF && Math.abs(o.x - x) + Math.abs(o.z - z) < 1.6) return false;
    }
    let p = null; for (let k = 0; k < this.peds.length; k++) if (this.peds[k].st === S_OFF) { p = this.peds[k]; break; }
    if (!p) return false;
    p.seg = seg; p.s = s; p.i = i; p.off = off; p.rnd = rnd; p.dir = Math.random() < 0.5 ? 1 : -1;
    p.x = x; p.z = z; p.gy = this._floorAt(seg, i, s, x, z); p.gyT = p.gy = this._pedGround(p, seg, i); p.v = 1.1 + Math.random() * 0.4; p.ph = Math.random() * 6.28; p.amp = 0; p.av = 0; p.bob = 0;
    p.H = 0.88 + Math.random() * 0.2; p.wide = 0.9 + Math.random() * 0.25;
    p.shirt = pick(SHIRT_COLORS); p.pants = pick(PANTS_COLORS); p.skin = pick(SKIN_COLORS); p.hair = pick(HAIR_COLORS); p.shoe = pick(SHOE_COLORS);
    if (idle) {
      p.idle = 12 + Math.random() * 40; p.phone = Math.random() < 0.6;
      const f = off >= 0 ? -1 : 1;                                       // face the street
      p.hx = seg.dz[i] * f; p.hz = -seg.dx[i] * f;
      if (Math.random() < 0.35) { p.hx = seg.dx[i]; p.hz = seg.dz[i]; }
    } else { p.idle = 0; p.phone = false; p.hx = seg.dx[i] * p.dir; p.hz = seg.dz[i] * p.dir; }
    p.st = burst ? S_ON : S_IN; p.scale = burst ? 1 : 0.02;
    return true;
  }

  _updPeds(dt) {
    const peds = this.peds, px = this._px, pz = this._pz;
    for (let n = 0; n < peds.length; n++) {
      const p = peds[n]; if (p.st === S_OFF) continue;
      let seg = p.seg;
      if (!seg || !seg.alive) { p.st = S_OFF; p.seg = null; continue; }
      if (p.st === S_IN) { p.scale += dt * 2.5; if (p.scale >= 1) { p.scale = 1; p.st = S_ON; } }
      else if (p.st === S_OUT) { p.scale -= dt * 3; if (p.scale <= 0.02) { p.st = S_OFF; p.seg = null; } continue; }
      const rpx = px - p.x, rpz = pz - p.z, pd = Math.hypot(rpx, rpz);
      if (pd > 180) { p.st = S_OUT; continue; }

      if (((this._tick + p.id) & 3) === 0) {
        p.gyT = this._pedGround(p, seg, p.i);
        // where the pavement is narrower beside a river than the street's own width says: nearer to the street
        const w = this.G.world;
        if (p.off && w && w.isWater && w.isWater(p.x, p.z)) p.off -= Math.sign(p.off) * Math.min(Math.abs(p.off), 0.3);
      }
      p.gy += (p.gyT - p.gy) * Math.min(1, dt * 12);
      if (p.idle > 0) {                                                  // standing around
        p.idle -= dt; p.amp += (0 - p.amp) * Math.min(1, dt * 6);
        if (p.idle <= 0) { p.phone = false; p.off = this._pedOff(seg, p.rnd, p.off >= 0 ? 1 : -1); }
        continue;
      }
      // ---- player avoidance: slow down, sidestep, never walk through
      let sf = 1, avT = 0;
      if (pd < 2.2) {
        const ah = rpx * p.hx + rpz * p.hz;
        if (ah > -0.1) {
          const side = rpx * p.hz - rpz * p.hx;                          // >0: player is on the walker's left
          avT = side > 0 ? -0.9 : 0.9; sf = pd < 0.95 ? 0 : 0.55;
        }
      }
      p.av += (avT - p.av) * Math.min(1, dt * 3.5);
      // ---- advance the path parameter (only while the body keeps up with it)
      this._sample(seg, p.i, p.s);
      let tx = this._sx + seg.dz[p.i] * p.off, tz = this._sz - seg.dx[p.i] * p.off;
      let lag = Math.hypot(tx - p.x, tz - p.z);
      if (lag < 1.2) {
        p.s += p.dir * p.v * sf * dt;
        let guard = 0;
        while (guard++ < 4) {
          if (p.dir > 0) { while (p.i < seg.n - 2 && p.s > seg.cum[p.i + 1]) p.i++; if (p.s <= seg.len) break; }
          else { while (p.i > 0 && p.s < seg.cum[p.i]) p.i--; if (p.s >= 0) break; }
          const over = p.dir > 0 ? p.s - seg.len : -p.s;
          if (Math.random() > 0.1 && this._pickNext(seg, p.dir, K_WALK, false)) {
            const b = this._oSeg, d = this._oDir, vi = this._oVi, q = d > 0 ? vi : vi - 1;
            // keep to the side of the new street that is nearest to where we are (sometimes cross over)
            const mag = Math.abs(this._pedOff(b, p.rnd, 1));
            const ax = b.px[vi] + b.dz[q] * mag - p.x, az = b.pz[vi] - b.dx[q] * mag - p.z;
            const bx = b.px[vi] - b.dz[q] * mag - p.x, bz = b.pz[vi] + b.dx[q] * mag - p.z;
            let sign = (ax * ax + az * az) <= (bx * bx + bz * bz) ? 1 : -1;
            if (Math.random() < 0.12) sign = -sign;
            if (b.swSide) sign = 1;                                      // divided road: the only sidewalk is on the left of the polyline
            seg = p.seg = b; p.dir = d; p.i = q; p.s = b.cum[vi] + d * Math.min(over, 1); p.off = sign * mag;
          } else {                                                       // dead end / unloaded edge: turn around
            p.dir = -p.dir; p.s = p.dir > 0 ? Math.min(over, seg.len) : Math.max(seg.len - over, 0);
          }
        }
        this._sample(seg, p.i, p.s);
        tx = this._sx + seg.dz[p.i] * p.off; tz = this._sz - seg.dx[p.i] * p.off;
      }
      // sidestep is applied to the left of the travel direction
      const ddx = seg.dx[p.i] * p.dir, ddz = seg.dz[p.i] * p.dir;
      tx += ddz * p.av; tz -= ddx * p.av;
      // ---- body chases the path target at walking pace
      let mx = tx - p.x, mz = tz - p.z; lag = Math.hypot(mx, mz);
      let moved = 0;
      if (lag > 1e-4) {
        const step = Math.min(lag, p.v * (lag > 0.6 ? 1.25 : 1.0) * dt * (sf > 0 ? 1 : 0.6));
        const nx = p.x + mx / lag * step, nz = p.z + mz / lag * step;
        const nd = Math.hypot(px - nx, pz - nz);
        if (!(nd < 0.8 && nd < pd)) { p.x = nx; p.z = nz; moved = step; }
        if (moved > 1e-5) {
          const k = Math.min(1, dt * 7); let hx = p.hx + (mx / lag - p.hx) * k, hz = p.hz + (mz / lag - p.hz) * k; const hl = Math.hypot(hx, hz);
          if (hl > 1e-4) { p.hx = hx / hl; p.hz = hz / hl; }
        }
      }
      const sp = moved / dt;
      p.amp += ((sp > 0.25 ? 1 : 0) - p.amp) * Math.min(1, dt * 8);
      p.ph += moved * 4.3 / p.H;                                         // ≈ 0.73 m per step
      if (p.ph > 6283.18) p.ph -= 6283.18;
    }
  }

  // ------------------------------------------------------------ trains
  _killTrain(t) { t.on = false; t.n = 0; for (let i = 0; i < CHAIN; i++) t.cSeg[i] = null; }

  _spawnTrain() {
    const list = this.segs.rail; if (!list.length) return false;
    let t = null, on = 0; for (const tr of this.trains) { if (tr.on) on++; else if (!t) t = tr; }
    if (!t || on >= this.maxTrains) return false;
    for (let a = 0; a < 14; a++) {
      const seg = list[(Math.random() * list.length) | 0]; if (!seg.alive || seg.len < 8) continue;
      // an "open" end = edge of the loaded world: the train enters from there
      let dir = 0;
      if (this._query(seg.px[0], seg.pz[0], K_RAIL, seg) === 0) dir = 1;
      else if (this._query(seg.px[seg.n - 1], seg.pz[seg.n - 1], K_RAIL, seg) === 0) dir = -1;
      if (!dir) continue;
      const e = dir > 0 ? 0 : seg.n - 1, x = seg.px[e], z = seg.pz[e];
      if (Math.hypot(x - this._px, z - this._pz) < 110) continue;
      let busy = false; for (const tr of this.trains) if (tr.on && tr.cSeg[tr.n - 1] === seg) busy = true;
      if (busy) continue;
      t.on = true; t.n = 1; t.cSeg[0] = seg; t.cDir[0] = dir; t.cA[0] = dir > 0 ? 0 : seg.len; t.t = 0; t.over = 0; t.ended = false;
      t.v = TRAIN_SPEED;
      const q = dir > 0 ? 0 : seg.n - 2; t.hhx = seg.dx[q] * dir; t.hhz = seg.dz[q] * dir; t.hx = x; t.hz = z;
      // the real line this track most likely belongs to gives the train its colour and its formation
      const line = this._lineAt(x, z), form = (line && TRAIN_FORMS[line.id]) || TRAIN_FORM_DEFAULT;
      let cars = form[0];
      if (line && line.id === 'jr-ome') { const ome = this.G.rail.byId('ome'); if (ome && x < ome.x - 300) cars = 4; }   // 青梅〜奥多摩 runs 4-car sets
      t.ncars = Math.max(1, Math.min(MAX_TRAIN_CARS, Math.round(cars * WF))); t.clen = form[1];
      t.col = line && line.color ? lin(line.color) : pick(TRAIN_COLORS);
      return true;
    }
    return false;
  }

  // The line of the rail database whose course passes nearest to (x,z). A line's course is taken as the straight
  // chords between its consecutive stations; lines sharing a corridor (within 60 m of the best) are equally likely.
  // Underground lines only win where no surface line is near (their open-air sections).
  _lineAt(x, z) {
    try {
      const rail = this.G.rail;
      if (!rail || typeof rail.stationsNear !== 'function' || typeof rail.linesAt !== 'function') return null;
      const near = rail.stationsNear(x, z, 2500), seen = new Set(), cand = [];
      let best = Infinity;
      for (let i = 0; i < near.length && i < 8; i++) for (const l of rail.linesAt(near[i].station)) {
        if (!l || seen.has(l.id)) continue;
        seen.add(l.id);
        const ids = l.stations, m = ids.length - (l.loop ? 0 : 1);
        let d2 = Infinity;
        for (let k = 0; k < m; k++) {
          const a = rail.byId(ids[k]), b = rail.byId(ids[(k + 1) % ids.length]);
          if (a && b) d2 = Math.min(d2, segDist2(x, z, a.x, a.z, b.x, b.z));
        }
        const d = Math.sqrt(d2) + (l.underground ? 150 : 0);
        if (d < 1200) { cand.push(l, d); if (d < best) best = d; }
      }
      const ok = [];
      for (let i = 0; i < cand.length; i += 2) if (cand[i + 1] <= best + 60) ok.push(cand[i]);
      return ok.length ? pick(ok) : null;
    } catch (e) { return null; }
  }

  _updTrains(dt) {
    this._trainTimer -= dt;
    if (this._trainTimer <= 0) { this._trainTimer = this._spawnTrain() ? 22 + Math.random() * 28 : 3; }
    for (const t of this.trains) {
      if (!t.on) continue;
      let dead = false; for (let i = 0; i < t.n; i++) if (!t.cSeg[i].alive) { dead = true; break; }
      if (dead) { this._killTrain(t); continue; }
      // brake for a player standing on the track ahead
      let vmax = TRAIN_SPEED;
      if (!t.ended) {
        const rx = this._px - t.hx, rz = this._pz - t.hz, ah = rx * t.hhx + rz * t.hhz;
        if (ah > -1 && ah < 130 && Math.abs(rx * t.hhz - rz * t.hhx) < 2.6) { const gap = ah - 5; vmax = gap > 0 ? Math.sqrt(2 * 1.4 * gap) : 0; }
      }
      if (t.v > vmax) t.v = vmax; else { t.v += 0.9 * dt; if (t.v > vmax) t.v = vmax; }
      const mv = t.v * dt;
      if (t.ended) { t.over += mv; if (t.over > t.ncars * t.clen + 2) this._killTrain(t); continue; }
      t.t += mv;
      let guard = 0;
      while (guard++ < 8) {
        const li = t.n - 1, seg = t.cSeg[li], dir = t.cDir[li], L = dir > 0 ? seg.len - t.cA[li] : t.cA[li];
        if (t.t <= L) break;
        if (this._pickNext(seg, dir, K_RAIL, false)) {
          if (t.n === CHAIN) { for (let i = 1; i < CHAIN; i++) { t.cSeg[i - 1] = t.cSeg[i]; t.cDir[i - 1] = t.cDir[i]; t.cA[i - 1] = t.cA[i]; } t.n--; }
          t.cSeg[t.n] = this._oSeg; t.cDir[t.n] = this._oDir; t.cA[t.n] = this._oSeg.cum[this._oVi]; t.n++;
          t.t -= L;
        } else { t.over = t.t - L; t.t = L; t.ended = true; break; }
      }
      const li = t.n - 1, seg = t.cSeg[li], dir = t.cDir[li], s = Math.min(seg.len, Math.max(0, t.cA[li] + dir * t.t)), i = this._pieceAt(seg, s);
      this._sample(seg, i, s); t.hx = this._sx; t.hz = this._sz; t.hhx = seg.dx[i] * dir; t.hhz = seg.dz[i] * dir;
    }
  }

  _trackY(seg, s) { const i = this._pieceAt(seg, s); this._sample(seg, i, s); return this._floorAt(seg, i, s, this._sx, this._sz); }

  // ------------------------------------------------------------ instance buffers
  _write() {
    const bx = this._bx, bz = this._bz, time = this._time;
    // cars
    const cm = this.carMeshes;
    let c0 = 0, c1 = 0, c2 = 0, c3 = 0, c4 = 0;
    for (let n = 0; n < this.cars.length; n++) {
      const c = this.cars[n]; if (c.st === S_OFF) continue;
      const mesh = cm[c.type];
      let idx; if (c.type === 0) idx = c0++; else if (c.type === 1) idx = c1++; else if (c.type === 2) idx = c2++; else if (c.type === 3) idx = c3++; else idx = c4++;
      const pl = 1 / Math.sqrt(1 + c.pit * c.pit);
      wm(mesh.instanceMatrix.array, idx * 16, c.x - bx, c.y, c.z - bz, c.hx, c.hz, -c.pit * pl, pl, c.scale, c.scale, c.scale);
      const ca = mesh.instanceColor.array, o = idx * 3; ca[o] = c.r; ca[o + 1] = c.g; ca[o + 2] = c.b;
    }
    cm[0].count = c0; cm[1].count = c1; cm[2].count = c2; cm[3].count = c3; cm[4].count = c4;
    for (let k = 0; k < NTYPES; k++) if (cm[k].count) { cm[k].instanceMatrix.needsUpdate = true; cm[k].instanceColor.needsUpdate = true; }

    // pedestrians
    const ba = this.pedBox.instanceMatrix.array, bc = this.pedBox.instanceColor.array;
    const ha = this.pedHead.instanceMatrix.array, hc = this.pedHead.instanceColor.array;
    let nb = 0, nh = 0;
    for (let n = 0; n < this.peds.length; n++) {
      const p = this.peds[n]; if (p.st === S_OFF) continue;
      const S = p.H * p.scale, W = S * p.wide, s = p.hx, c = p.hz, x = p.x - bx, z = p.z - bz;
      const sw = Math.sin(p.ph) * p.amp, idleK = 1 - p.amp;
      const legA = sw * 0.6, armA = -sw * 0.5;
      const breathe = Math.sin(time * 1.6 + p.id) * 0.012 * idleK;
      const y0 = p.gy + Math.abs(Math.cos(p.ph)) * 0.035 * p.amp * S;
      const lean = 0.06 * p.amp + breathe;
      const sl = Math.sin(lean), cl = Math.cos(lean);
      // torso (leans slightly forward when walking)
      wm(ba, nb * 16, x, y0 + 1.43 * S, z, s, c, -sl, cl, 0.38 * W, 0.62 * S, 0.21 * W); this._col(bc, nb++, p.shirt);
      for (let side = -1; side <= 1; side += 2) {
        // leg + shoe
        const a = legA * side, sa = Math.sin(a), ca = Math.cos(a), jx = 0.095 * W * side;
        wm(ba, nb * 16, x + c * jx, y0 + 0.83 * S, z - s * jx, s, c, sa, ca, 0.155 * W, 0.78 * S, 0.165 * W); this._col(bc, nb++, p.pants);
        const fy = (-0.78 * ca - 0.045 * sa) * S, fz = (-0.78 * sa + 0.045 * ca) * S;
        wm(ba, nb * 16, x + c * jx + s * fz, y0 + 0.83 * S + fy, z - s * jx + c * fz, s, c, sa, ca, 0.15 * W, 0.075 * S, 0.27 * S); this._col(bc, nb++, p.shoe);
        // arm + hand (right arm raised when looking at a phone)
        let b = armA * side + Math.sin(time * 1.1 + p.id * 2 + side) * 0.04 * idleK;
        if (p.phone && side > 0) b = -1.15 * idleK + b * p.amp;
        const sb = Math.sin(b), cb = Math.cos(b), ax = 0.245 * W * side;
        wm(ba, nb * 16, x + c * ax, y0 + 1.41 * S, z - s * ax, s, c, sb, cb, 0.105 * W, 0.56 * S, 0.115 * W); this._col(bc, nb++, p.shirt);
        const hy = -0.56 * cb * S, hz2 = -0.56 * sb * S;
        wm(ba, nb * 16, x + c * ax + s * hz2, y0 + 1.41 * S + hy, z - s * ax + c * hz2, s, c, sb, cb, 0.085 * W, 0.1 * S, 0.095 * W); this._col(bc, nb++, p.skin);
      }
      // neck
      wm(ba, nb * 16, x, y0 + 1.5 * S, z, s, c, 0, 1, 0.1 * S, 0.09 * S, 0.1 * S); this._col(bc, nb++, p.skin);
      // head + hair cap
      const hd = p.phone ? 0.3 * idleK : 0, shd = Math.sin(hd), chd = Math.cos(hd), fwd = 0.02 * S + sl * 0.2 * S + shd * 0.05 * S;
      wm(ha, nh * 16, x + s * fwd, y0 + 1.6 * S, z + c * fwd, s, c, shd, chd, 0.105 * S, 0.122 * S, 0.112 * S); this._col(hc, nh++, p.skin);
      const hb = fwd - 0.022 * S;
      wm(ha, nh * 16, x + s * hb, y0 + 1.632 * S, z + c * hb, s, c, shd, chd, 0.113 * S, 0.108 * S, 0.118 * S); this._col(hc, nh++, p.hair);
    }
    this.pedBox.count = nb; this.pedHead.count = nh;
    if (nb) { this.pedBox.instanceMatrix.needsUpdate = true; this.pedBox.instanceColor.needsUpdate = true; }
    if (nh) { this.pedHead.instanceMatrix.needsUpdate = true; this.pedHead.instanceColor.needsUpdate = true; }

    // trains
    const ta = this.trainMesh.instanceMatrix.array, tc = this.trainMesh.instanceColor.array;
    const ka = this.cabMesh.instanceMatrix.array, kc = this.cabMesh.instanceColor.array;
    let nt = 0, nk = 0;
    for (const t of this.trains) {
      if (!t.on) continue;
      const cl = t.clen, ls = cl / TRAIN_CAR;                              // car length of this formation; the 20 m model is scaled along the track
      for (let k = 0; k < t.ncars; k++) {
        let d = k * cl + cl * 0.5 - t.over; if (d < 0) continue;
        let j = t.n - 1, avail = t.t;
        while (j >= 0 && d > avail) { d -= avail; j--; if (j >= 0) avail = t.cDir[j] > 0 ? t.cSeg[j].len - t.cA[j] : t.cA[j]; }
        if (j < 0) continue;
        const seg = t.cSeg[j], dir = t.cDir[j];
        let s = t.cA[j] + dir * (avail - d); if (s < 0) s = 0; else if (s > seg.len) s = seg.len;
        const i = this._pieceAt(seg, s);
        // each car stands on the track under its two bogies
        const s1 = Math.min(seg.len, s + 0.35 * cl), s0 = Math.max(0, s - 0.35 * cl), y1 = this._trackY(seg, s1), y0 = this._trackY(seg, s0);
        this._sample(seg, i, s);
        const hx = seg.dx[i] * dir, hz = seg.dz[i] * dir, y = 0.12 + (s1 > s0 ? y0 + (y1 - y0) * (s - s0) / (s1 - s0) : y0), pit = s1 - s0 > 1 ? (y1 - y0) / (s1 - s0) * dir : 0, pl = 1 / Math.sqrt(1 + pit * pit);
        wm(ta, nt * 16, this._sx - bx, y, this._sz - bz, hx, hz, -pit * pl, pl, 1, 1, ls);
        this._col(tc, nt++, t.col);
        if (k === 0) { wm(ka, nk * 16, this._sx - bx, y, this._sz - bz, hx, hz, -pit * pl, pl, 1, 1, ls); this._col(kc, nk++, t.col); }
        if (k === t.ncars - 1) { wm(ka, nk * 16, this._sx - bx, y, this._sz - bz, -hx, -hz, pit * pl, pl, 1, 1, ls); this._col(kc, nk++, t.col); }
      }
    }
    this.trainMesh.count = nt; this.cabMesh.count = nk;
    if (nt) { this.trainMesh.instanceMatrix.needsUpdate = true; this.trainMesh.instanceColor.needsUpdate = true; }
    if (nk) { this.cabMesh.instanceMatrix.needsUpdate = true; this.cabMesh.instanceColor.needsUpdate = true; }
  }

  _col(arr, idx, col) { const o = idx * 3; arr[o] = col[0]; arr[o + 1] = col[1]; arr[o + 2] = col[2]; }
}
