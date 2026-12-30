// Moving life of the city: cars (left-hand traffic on the real road polylines), pedestrians on
// sidewalks / footpaths, and trains on surface rail lines. Everything is driven by the road data of
// the currently loaded cells (G.world.cells) and rendered with 9 InstancedMeshes in one re-based Group.
//
// Heights. Nothing here has a height of its own. A car stands on its four wheels: every frame the road under each of them
// is looked up, and height, pitch and roll follow from that. A walker stands on the floor of the place he is at. Each car
// of a train is carried by its two bogies, which run on the rails as they are drawn (rd.line: js/world.js). On a bridge the
// height comes from the bridge the way itself leads over (rd.ey), never from another one that passes above or
// below. When a cell is built anew because better elevation data has come, all that moves in it goes on where it was, at the
// new height (_moveOver).
import * as THREE from '../lib/three.module.min.js';
import { QUALITY, CONFIG } from './config.js?v=12';
import { ROAD_Y, Y_PATH, Y_RAIL, Y_FLUSH } from './levels.js?v=12';
const WF = CONFIG.WIDTH_SCALE || 1;   // 1 at true scale; lane thresholds and train lengths follow it if the layout is ever compressed

// ---------------------------------------------------------------- constants
const K_VEH = 1, K_WALK = 2, K_RAIL = 4;
const HEAD = 1.7;             // room that a walker needs under a bridge (m)
const HASH = 2;                 // endpoint hash cell (m)
const JOIN_R2 = 1.5 * 1.5;      // polylines whose vertices are this close are connected
const REBASE = 200;             // re-centre the render group when the player moved this far
const BRAKE = 7.0, ACCEL = 2.2; // m/s²
const T_SEDAN = 0, T_KEI = 1, T_TAXI = 2, T_TRUCK = 3, T_BUS = 4, NTYPES = 5;
const CAR_LEN = [4.5, 3.4, 4.5, 5.4, 10.6];
const CAR_HALF_W = [0.85, 0.74, 0.85, 0.95, 1.25];
const CAR_TOP = [1.35, 1.5, 1.35, 2.2, 2.9];        // height that counts for being seen (a little below the roof)
const AXLE_F = [1.4, 1.2, 1.4, 1.95, 2.75], AXLE_R = [1.38, 1.18, 1.38, 1.65, 2.9], TRACK = [0.75, 0.65, 0.75, 0.82, 1.09];   // front and rear axle from the middle, wheels from the centre line (see the models)
const CAR_R = 220;              // cars begin at most this far from the player (m)
const TILT = 0.033, LEAN = 0.6;   // most a body tilts from one frame to the next, and at all (rise per metre: 1.9°, 31°)
const VEH_SPEED = { motorway: 16.7, trunk: 13.9, primary: 12.5, secondary: 11.1, tertiary: 8.6, minor: 5.6 };
const PED_BOXES = 10, PED_HEADS = 2;
const TRAIN_CAR = 20.0, TRAIN_GAP = 0.6, TRAIN_SPEED = 16.7, MAX_TRAINS = 2, MAX_TRAIN_CARS = 15, CHAIN = 64;
const BOGIE = 7.1;              // … from the middle of the car (see geoTrain)
const STOP_R = 1.7, STOP_BRAKE = 0.9, FOLLOW = 25;     // a platform's track is the drawn one that lies so near to its middle line (m); braking there (m/s²); room behind the train in front (m)
const AHEAD = 30, LOOK = 170, GRADE = 0.25; // a train chooses its way this far ahead (m); steeper than this no drawn track is followed
const S_OFF = 0, S_IN = 1, S_ON = 2, S_OUT = 3, S_DARK = 4;       // (S_DARK: a car on its way behind the black of a portal, js/lowways.js)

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
// Which of these lines a track can belong to, by what the map calls it; and the two kinds of cars that do not run on rails: astride a
// beam (1), and on tyres between the side walls of a guideway (2)
const UNDER_LINE = /^(metro|toei)-/, BEAM_LINE = /monorail$/, WAY_LINE = /^(yurikamome|nippori-toneri)$/, STREET_LINE = /^(toden-arakawa|tokyu-setagaya)$/;
const lineFits = (id, sub, cls) => (sub === 'monorail' ? BEAM_LINE.test(id) : sub === 'subway' ? UNDER_LINE.test(id) : cls === 'transit' ? WAY_LINE.test(id) || STREET_LINE.test(id) : !BEAM_LINE.test(id) && !WAY_LINE.test(id) && !STREET_LINE.test(id));
const carKind = (id) => (BEAM_LINE.test(id) ? 1 : WAY_LINE.test(id) ? 2 : 0);
const BEAM_CAR = 15, WAY_CAR = 9;      // length of these cars (m)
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

// A car of a monorail: its sides reach down beside the beam it rides on (the top of the beam is where the rails of others are).
// Both ends are drawn as fronts: between two cars one does not see them.
function geoBeamCar() {
  const g = new GB(), L = BEAM_CAR / 2 - 0.25, W = 1.45;
  g.box(-W, W, 1.02, 3.35, -L, L, C_SILVER, 0);
  g.taper(0, W, W - 0.4, 3.35, 3.62, -L, L, -L + 0.2, L - 0.2, C_ROOF, 0);
  for (const s of [-1, 1]) {
    g.box(s > 0 ? 0.62 : -W + 0.04, s > 0 ? W - 0.04 : -0.62, -0.95, 1.02, -L + 0.3, L - 0.3, C_SILVER, 0);      // skirts: the guide wheels are behind them
    g.box(s > 0 ? W - 0.05 : -W + 0.02, s > 0 ? W - 0.02 : -W + 0.05, -0.5, -0.1, -L + 0.3, L - 0.3, C_WHITE, 1);
  }
  g.box(-W - 0.014, W + 0.014, 1.2, 1.62, -L, L, C_WHITE, 1);
  for (const z of [-L * 0.5, L * 0.5]) {                                                   // two doors per side
    g.box(-W - 0.02, W + 0.02, 1.06, 3.1, z - 0.65, z + 0.65, C_CHROME, 0);
    g.box(-W - 0.026, W + 0.026, 1.9, 2.95, z - 0.55, z - 0.05, C_GLASS, 0); g.box(-W - 0.026, W + 0.026, 1.9, 2.95, z + 0.05, z + 0.55, C_GLASS, 0);
  }
  for (const [a, b] of [[-L + 0.5, -L * 0.5 - 0.85], [-L * 0.5 + 0.85, L * 0.5 - 0.85], [L * 0.5 + 0.85, L - 0.5]]) g.box(-W - 0.02, W + 0.02, 1.85, 2.95, a, b, C_GLASS, 0);
  for (const s of [-1, 1]) {
    const z = s * L, a = Math.min(z, z + s * 0.03), b = Math.max(z, z + s * 0.03);
    g.box(-W + 0.12, W - 0.12, 1.75, 3.15, a, b, C_GLASS, 0); g.box(-W + 0.1, W - 0.1, 1.15, 1.6, a, b, C_WHITE, 1);
    g.box(-1.2, -0.8, 1.22, 1.4, a - 0.01, b + 0.01, C_LAMP, 0); g.box(0.8, 1.2, 1.22, 1.4, a - 0.01, b + 0.01, C_LAMP, 0);
  }
  return g.build();
}
// A car of the lines on rubber tyres: short, narrow and low.
function geoWayCar() {
  const g = new GB(), L = WAY_CAR / 2 - 0.2, W = 1.22;
  g.box(-W, W, 0.95, 3.1, -L, L, C_SILVER, 0);
  g.taper(0, W, W - 0.3, 3.1, 3.3, -L, L, -L + 0.12, L - 0.12, C_ROOF, 0);
  g.box(-W + 0.12, W - 0.12, 0.35, 0.95, -L + 0.4, L - 0.4, C_UNDER, 0);
  g.box(-W - 0.014, W + 0.014, 1.15, 1.6, -L, L, C_WHITE, 1);
  g.box(-W - 0.014, W + 0.014, 2.92, 3.04, -L, L, C_WHITE, 1);
  g.box(-W - 0.02, W + 0.02, 1.0, 2.85, -0.75, 0.75, C_CHROME, 0);                         // one double door per side
  g.box(-W - 0.026, W + 0.026, 1.7, 2.75, -0.65, -0.05, C_GLASS, 0); g.box(-W - 0.026, W + 0.026, 1.7, 2.75, 0.05, 0.65, C_GLASS, 0);
  g.box(-W - 0.02, W + 0.02, 1.7, 2.75, -L + 0.4, -0.95, C_GLASS, 0); g.box(-W - 0.02, W + 0.02, 1.7, 2.75, 0.95, L - 0.4, C_GLASS, 0);
  for (const zw of [-2.4, 2.4]) { g.wheel(-0.85, 0.43, zw, 0.43, 0.26, C_BOGIE); g.wheel(0.85, 0.43, zw, 0.43, 0.26, C_BOGIE); }
  for (const s of [-1, 1]) {
    const z = s * L, a = Math.min(z, z + s * 0.03), b = Math.max(z, z + s * 0.03);
    g.box(-W + 0.12, W - 0.12, 1.65, 2.85, a, b, C_GLASS, 0); g.box(-W + 0.1, W - 0.1, 1.15, 1.55, a, b, C_WHITE, 1);
    g.box(-1.0, -0.7, 1.2, 1.36, a - 0.01, b + 0.01, C_LAMP, 0); g.box(0.7, 1.0, 1.2, 1.36, a - 0.01, b + 0.01, C_LAMP, 0);
  }
  return g.build();
}

// A car of a train is drawn between two planes across the track (attribute `ends`, along the car): it slides out of a tunnel
// or from beyond the loaded world instead of appearing in one piece. What lies outside is pressed flat against the plane.
// (Geometries without that attribute read 0, 0 there, which leaves them whole.)
const ENDS = (sh) => { sh.vertexShader = 'attribute vec2 ends;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tif ( ends.x != ends.y ) transformed.z = clamp( transformed.z, ends.x, ends.y );'); };
function tintMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    ENDS(sh);
    sh.vertexShader = 'attribute float tint;\n' + sh.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n\tvColor.xyz = mix( color.rgb, color.rgb * instanceColor.xyz, tint );\n#endif');
  };
  m.customProgramCacheKey = () => 'tw-tint';
  return m;
}

// write T(x,y,z)·Ry(heading: sin=s,cos=c)·Rx(sin=sa,cos=ca)·S(sx,sy,sz) into a[o..o+15]
function wm(a, o, x, y, z, s, c, sa, ca, sx, sy, sz) {
  a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0;
  a[o + 4] = s * sa * sy; a[o + 5] = ca * sy; a[o + 6] = c * sa * sy; a[o + 7] = 0;
  a[o + 8] = s * ca * sz; a[o + 9] = -sa * sz; a[o + 10] = c * ca * sz; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}

// the same for a body whose front rises by `pit` and whose left side rises by `rol` (metres per metre), of size k
function wmr(a, o, x, y, z, hx, hz, pit, rol, k) {
  const cp = 1 / Math.sqrt(1 + pit * pit), sp = pit * cp, cr = 1 / Math.sqrt(1 + rol * rol), sr = rol * cr, ux = -hx * sp, uz = -hz * sp;
  a[o] = (cr * hz + sr * ux) * k; a[o + 1] = sr * cp * k; a[o + 2] = (sr * uz - cr * hx) * k; a[o + 3] = 0;
  a[o + 4] = (cr * ux - sr * hz) * k; a[o + 5] = cr * cp * k; a[o + 6] = (cr * uz + sr * hx) * k; a[o + 7] = 0;
  a[o + 8] = hx * cp * k; a[o + 9] = sp * k; a[o + 10] = hz * cp * k; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}

// The boxes of a walker: joint (index into the sines and cosines of _write); place of the joint sideways (× width) and up
// (× height); the box from there down and forward, swinging with it; its size across (× width, × height), long, deep (× width,
// × height); colour (0 shirt, 1 trousers, 2 shoes, 3 skin)
const BODY = new Float64Array([
  0, 0, 1.43, 0, 0, 0.38, 0, 0.62, 0.21, 0, 0,                                                                             // torso
  2, -0.095, 0.83, 0, 0, 0.155, 0, 0.78, 0.165, 0, 1, 2, -0.095, 0.83, -0.78, 0.045, 0.15, 0, 0.075, 0, 0.27, 2,             // leg and shoe
  6, -0.245, 1.41, 0, 0, 0.105, 0, 0.56, 0.115, 0, 0, 6, -0.245, 1.41, -0.56, 0, 0.085, 0, 0.1, 0.095, 0, 3,                 // arm and hand
  4, 0.095, 0.83, 0, 0, 0.155, 0, 0.78, 0.165, 0, 1, 4, 0.095, 0.83, -0.78, 0.045, 0.15, 0, 0.075, 0, 0.27, 2,
  8, 0.245, 1.41, 0, 0, 0.105, 0, 0.56, 0.115, 0, 0, 8, 0.245, 1.41, -0.56, 0, 0.085, 0, 0.1, 0.095, 0, 3,
  10, 0, 1.5, 0, 0, 0, 0.1, 0.09, 0, 0.1, 3,                                                                               // neck
]), J = new Float64Array([0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);

const len2 = (x, z) => Math.sqrt(x * x + z * z);
function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// value at s of a line given by its values h at the ascending places p (level beyond its ends)
function along(p, h, s) {
  let lo = 0, hi = h.length - 1;
  if (s <= p[0]) return h[0];
  if (s >= p[hi]) return h[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m] <= s) lo = m; else hi = m; }
  const l = p[hi] - p[lo];
  return l > 1e-9 ? h[lo] + (h[hi] - h[lo]) * (s - p[lo]) / l : h[lo];
}
// The course of the wheels along a track, as { p: places along it, h: heights }. They run on the rail heads as they are
// drawn. Where the rails are let into a carriageway they are drawn 10 cm lower: the wheels follow half of that, softly, so
// that no train nods at a crossing (at most 5 cm off the rail). Where a drawn track all but jumps to another height, they
// take the middle between the line that just clears the step and the one that just stays below it.
const HALF = (Y_RAIL - Y_FLUSH) / 2;
function railCourse(L) {
  const P = L.paved, S = L.s, end = S[S.length - 1], at = Array.from(S);
  let rough = false;
  for (let i = 1; i < S.length && !rough; i++) rough = Math.abs(L.y[i] - L.y[i - 1]) > GRADE * (S[i] - S[i - 1]) + 0.01;
  if (rough) for (let s = 2; s < end; s += 2) at.push(s);
  for (let q = 0; q < P.length; q += 4) for (const d of [-4, -3, -2, -1, 0, 2, 4, 7, 10]) for (const s of [P[q] + d, P[q + 1] - d]) if (s > 0 && s < end) at.push(s);
  at.sort((a, b) => a - b);
  const p = at.filter((s, i) => i === 0 || s - at[i - 1] > 0.01), h = p.map((s) => {
    let o = 0;
    for (let q = 0; q < P.length; q += 4) { const d = Math.max(P[q] - s, s - P[q + 1]); o = Math.max(o, d > 0 ? HALF * (1 - smooth(d / 4)) : HALF * (1 + smooth(-d / 10))); }
    return along(S, L.y, s) + Y_RAIL - o;
  });
  if (rough) {
    const n = p.length, up = h.slice(), lo = h.slice();
    for (let i = 1; i < n; i++) { const d = GRADE * (p[i] - p[i - 1]); up[i] = Math.max(up[i], up[i - 1] - d); lo[i] = Math.min(lo[i], lo[i - 1] + d); }
    for (let i = n - 2; i >= 0; i--) { const d = GRADE * (p[i + 1] - p[i]); up[i] = Math.max(up[i], up[i + 1] - d); lo[i] = Math.min(lo[i], lo[i + 1] + d); }
    for (let i = 0; i < n; i++) h[i] = (up[i] + lo[i]) / 2;
  }
  return { p: Float64Array.from(p), h: Float32Array.from(h) };
}

// ---------------------------------------------------------------- Traffic
export class Traffic {
  constructor(G) {
    this.G = G;
    this.segs = { veh: [], ped: [], rail: [], dark: [] };
    this._rev = 0;                                   // counts the cells that have come and gone
    this._cellSegs = new Map();
    this._hash = new Map();
    this._candSeg = []; this._candVi = [];
    this._hooked = false; this._inScene = false;
    this._bx = 0; this._bz = 0; this._based = false;
    this._px = 0; this._pz = 0; this._fx = 0; this._fz = -1;   // player position, camera forward (xz)
    this._cam = null; this._cx = 0; this._cy = 0; this._cz = 0; this._haze2 = Infinity; this._tx = 1; this._ty = 1;             // camera, where it is, how far it sees (squared), half its picture per metre of depth
    this._moreCars = 0; this._morePeds = 0; this._looks = 0;                                   // how many are above the limit; how many more places may be looked at in this frame
    // where the next one begins: a walker 0 anywhere, 1 where the player is looking, 2 in a house there; a car anywhere, or where it soon comes into view. Places tried in vain
    this._wish = 0; this._vain = 0; this._into = false; this._vainCar = 0;
    this._burst = false; this._trainTimer = 6; this._time = 0; this._tick = 0; this._roof = Infinity;
    this._sx = 0; this._sz = 0; this._sy = 0; this._sj = 0; this._hl = 0; this._hr = 0;   // scratch outputs
    this._py = 0; this._from = null;
    this._oSeg = null; this._oDir = 1; this._oVi = 0; this._oDot = 1;

    let maxCars = 0, maxPeds = 0;
    for (const k in QUALITY) { maxCars = Math.max(maxCars, QUALITY[k].cars | 0); maxPeds = Math.max(maxPeds, QUALITY[k].peds | 0); }
    this.capCars = Math.max(maxCars, 8); this.capPeds = Math.max(maxPeds, 8);
    this.maxCars = this.capCars; this.maxPeds = this.capPeds; this.maxTrains = 1;

    this.cars = []; for (let i = 0; i < this.capCars; i++) this.cars.push({
      id: i, st: S_OFF, seg: null, dir: 1, s: 0, i: 0, type: 0, len: 4.5, hw: 0.85, x: 0, z: 0, y: 0, hx: 0, hz: 1, off: 0, lane: 0, laneSign: 1,
      v: 0, vf: 1, scale: 0, stuck: 0, r: 0, g: 0, b: 0, nPicked: false, nSeg: null, nDir: 1, nVi: 0, nDot: 1,
      pSeg: null, pDir: 1, pS: 0, ent: 0,       // the way it came from, where it left that one and where it entered this one
      jx: 0, jz: 0,                             // what is left of the distance by which the two do not meet
      pit: 0, rol: 0, ty: NaN, res: 0, seen: -1, seenY: 0, on: { x: 0, z: 0, hx: 0, hz: 0, fl: 0, fr: 0, rl: 0, rr: 0, rev: -1 },          // tilt (rise per metre); height of the road under it, what is left of a step in the road
    });
    this.peds = []; for (let i = 0; i < this.capPeds; i++) this.peds.push({
      id: i, st: S_OFF, seg: null, dir: 1, s: 0, i: 0, off: 0, rnd: 0, x: 0, z: 0, hx: 0, hz: 1, v: 1.3, ph: 0, amp: 0, H: 1, wide: 1, scale: 0,
      idle: 0, phone: false, av: 0, gy: 0, fy: NaN, k: 0, kT: 0, res: 0, tt: 0, tn: 0, shirt: SHIRT_COLORS[0], pants: PANTS_COLORS[0], skin: SKIN_COLORS[0], hair: HAIR_COLORS[0], shoe: SHOE_COLORS[0], bob: 0,
    });
    this.trains = []; for (let i = 0; i < MAX_TRAINS; i++) this.trains.push({
      // the ways under it, one after the other: direction, where each is entered, how far that is from the beginning (m), and by how much the rails miss each other there
      on: false, cSeg: new Array(CHAIN).fill(null), cDir: new Int8Array(CHAIN), cA: new Float64Array(CHAIN), cD: new Float64Array(CHAIN), cX: new Float64Array(CHAIN), cH: new Float64Array(CHAIN), cZ: new Float64Array(CHAIN), n: 0,
      T: 0, B: 0, ended: false, E: 0,           // its head; where the track begins; does it end, and where
      halt: Infinity, stay: 0, dwell: 0, eSeg: null, eRev: -1, eStop: false, left: -Infinity,   // where it stops because the track ends in the open, how long it has stood there and will
      v: TRAIN_SPEED, kind: 0, ncars: 10, clen: TRAIN_CAR, col: TRAIN_COLORS[0], hx: 0, hy: 0, hz: 0, hhx: 0, hhz: 1,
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
    this.beamMesh = this._mkMesh(geoBeamCar(), this.carMat, MAX_TRAINS * MAX_TRAIN_CARS); this.beamMesh.base = BEAM_CAR;
    this.wayMesh = this._mkMesh(geoWayCar(), this.carMat, MAX_TRAINS * MAX_TRAIN_CARS); this.wayMesh.base = WAY_CAR;
    this.trainShade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.trainShade.onBeforeCompile = ENDS; this.trainShade.customProgramCacheKey = () => 'tw-ends';
    for (const m of [this.trainMesh, this.cabMesh, this.beamMesh, this.wayMesh]) {
      const e = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 2), 2);
      e.setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute('ends', e); m.customDepthMaterial = this.trainShade;
    }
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
    this.pedBox.castShadow = sh; this.pedHead.castShadow = sh; this.trainMesh.castShadow = sh; this.cabMesh.castShadow = sh; this.beamMesh.castShadow = sh; this.wayMesh.castShadow = sh;
  }

  // drop everything and repopulate around the (new) player position
  reset() { const g = this.resetSteps(); while (!g.next().done); }
  // (the same bit by bit, for an arrival: 60 steps at most of a few milliseconds each)
  * resetSteps() {
    for (const c of this.cars) { c.st = S_OFF; c.seg = null; c.nSeg = null; }
    for (const p of this.peds) { p.st = S_OFF; p.seg = null; }
    for (const t of this.trains) this._killTrain(t);
    this._trainTimer = 5 + Math.random() * 6; this._based = false;
    for (const m of this.carMeshes) m.count = 0;
    this.pedBox.count = 0; this.pedHead.count = 0; this.trainMesh.count = 0; this.cabMesh.count = 0; this.beamMesh.count = 0; this.wayMesh.count = 0;
    // the place is built and the screen still dark: everybody is there when it opens
    if (this.segs.veh.length + this.segs.ped.length === 0) return;
    if (this.G.camera) this.G.camera.updateMatrixWorld();       // (it has been put in its new place already, but no picture has been drawn from there yet)
    this._burst = true; this._moreCars = this._morePeds = -1;
    for (let k = 0; k < 60 && (this._moreCars < 0 || this._morePeds < 0); k++) { this.update(1 / 60); yield; }
    this._burst = false;
  }

  dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    for (const m of this.carMeshes) m.geometry.dispose();
    this.pedBox.geometry.dispose(); this.pedHead.geometry.dispose(); this.trainMesh.geometry.dispose(); this.cabMesh.geometry.dispose(); this.beamMesh.geometry.dispose(); this.wayMesh.geometry.dispose();
    this.carMat.dispose(); this.pedMat.dispose(); this.trainShade.dispose();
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
    const list = [], roads = cell.roads || [], from = this._from;
    for (let r = 0; r < roads.length; r++) { const s = this._mkSeg(roads[r], cell); if (s) { s.ri = r; list.push(s); } }
    this._cellSegs.set(cell.key, list);
    this._rev++;
    for (const s of list) {
      if ((s.kind & K_VEH) && !s.major && this._banked(s)) s.kind &= ~K_VEH;
      if (s.kind & K_VEH) { this.segs.veh.push(s); if (s.dark) this.segs.dark.push(s); }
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
        if (!(s.kind & K_VEH) || s.cls === 'motorway') continue;
        for (let v = 0; v < s.n; v++) {
          const dx = s.px[v] - nd.x, dz = s.pz[v] - nd.z;
          if (dx * dx + dz * dz < 2.25) { (s.stops || (s.stops = [])).push(s.cum[v], nd.x, nd.z, rad); break; }
        }
      }
    }
    this._from = null;
    if (from && from.next === cell) this._moveOver(from.list, list);
  }

  // A cell has been built anew (better elevation data, a neighbour's map tile): the same ways at other heights. All that is
  // on its way through it goes on from where it is.
  _moveOver(old, now) {
    const by = new Map(); for (const s of now) by.set(s.ri, s);
    for (const s of old) { const q = by.get(s.ri); s.to = q && q.cls === s.cls && Math.abs(q.len - s.len) < 0.5 ? q : null; }
    const gone = (s) => s !== null && !s.alive && s.to !== undefined;
    for (const c of this.cars) {
      if (c.st === S_OFF) continue;
      if (gone(c.pSeg)) c.pSeg = c.pSeg.to;
      if (gone(c.nSeg)) { const q = c.nSeg.to; if (q) c.nVi = this._vertAt(q, c.nSeg.cum[c.nVi]); else c.nPicked = false; c.nSeg = q; }
      if (gone(c.seg) && c.seg.to) { c.seg = c.seg.to; c.i = this._pieceAt(c.seg, c.s); }
      c.ty = NaN; c.res = 0;
    }
    for (const p of this.peds) {
      if (p.st === S_OFF) continue;
      if (gone(p.seg) && p.seg.to) { p.seg = p.seg.to; p.i = this._pieceAt(p.seg, p.s); }
      p.fy = NaN; p.res = 0;
    }
    for (const t of this.trains) if (t.on) { for (let j = 0; j < t.n; j++) if (gone(t.cSeg[j]) && t.cSeg[j].to) t.cSeg[j] = t.cSeg[j].to; for (let j = 1; j < t.n; j++) this._joint(t, j); }
  }
  _vertAt(seg, s) { const i = this._pieceAt(seg, s); return s - seg.cum[i] < seg.cum[i + 1] - s ? i : i + 1; }

  _removeCell(cell) {
    if (!cell) return;
    const list = this._cellSegs.get(cell.key); if (!list) return;
    this._cellSegs.delete(cell.key);
    this._rev++;
    for (const s of list) {
      s.alive = false;
      for (let v = 0; v < s.n; v++) {
        const k = this._hkey(Math.floor(s.px[v] / HASH), Math.floor(s.pz[v] / HASH));
        const b = this._hash.get(k); if (!b) continue;
        for (let j = b.length - 2; j >= 0; j -= 2) if (b[j] === s) b.splice(j, 2);
        if (!b.length) this._hash.delete(k);
      }
    }
    this._from = cell.next ? { next: cell.next, list } : null;      // (it is being built anew: _moveOver)
    const alive = (s) => s.alive;
    this.segs.dark = this.segs.dark.filter(alive); this.segs.veh = this.segs.veh.filter(alive); this.segs.ped = this.segs.ped.filter(alive); this.segs.rail = this.segs.rail.filter(alive);
  }

  _mkSeg(road, cell) {
    if (!road || road.tunnel || !road.pts || road.pts.length < 4) return null;
    const cls = road.cls, sub = road.sub || '';
    let kind = 0, pedW = 0;
    const width = +road.width || 4, sidewalk = +road.sidewalk || 0;
    if (cls === 'rail' || cls === 'transit') { if (sub === 'platform' || sub === 'funicular') return null; kind = K_RAIL; }      // (no train climbs the line of a cable car)
    else if (cls === 'motorway') kind = K_VEH;
    else if (cls === 'trunk' || cls === 'primary' || cls === 'secondary' || cls === 'tertiary') { kind = K_VEH | K_WALK; pedW = sidewalk > 0 ? 1 : 0.25; }
    else if (cls === 'minor') { kind = width >= 3 * WF ? K_VEH | K_WALK : K_WALK; pedW = 0.5; }   // a back street narrower than 3 m takes no cars
    else if (cls === 'service') { kind = K_WALK; pedW = 0.12; }
    else if (cls === 'path') { if (sub === 'platform') return null; kind = K_WALK; pedW = sub === 'cycleway' ? 0.3 : 0.9; }
    else return null;
    if (road.low && (kind & K_WALK) && (kind & K_VEH)) { kind = K_VEH; pedW = 0; }      // (an underpass or a tunnel of a street has a kerb of 0.75 m beside the lanes: nobody walks there)
    // compact copy without duplicate / non-finite points
    const src = road.pts, m = src.length >> 1;
    let n = 0; const px = new Float64Array(m), pz = new Float64Array(m);
    const bridge = road.ey && road.on && road.ey.length >= m, by = bridge ? new Float32Array(m) : null, on = bridge ? new Uint8Array(m) : null;   // deck of a bridge: height per point, 1 for a piece on it
    for (let i = 0; i < m; i++) {
      const x = src[i * 2], z = src[i * 2 + 1];
      if (!(x === x && z === z) || !isFinite(x) || !isFinite(z)) continue;
      if (n && Math.abs(x - px[n - 1]) < 1e-3 && Math.abs(z - pz[n - 1]) < 1e-3) { if (on && road.on[i]) { on[n - 1] = 1; by[n - 1] = road.ey[i]; } continue; }
      if (on) { on[n] = road.on[i]; by[n] = road.ey[i]; }
      px[n] = x; pz[n] = z; n++;
    }
    if (n < 2) return null;
    const cum = new Float64Array(n), dx = new Float32Array(n - 1), dz = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      const ex = px[i + 1] - px[i], ez = pz[i + 1] - pz[i], l = Math.hypot(ex, ez);
      dx[i] = ex / l; dz[i] = ez / l; cum[i + 1] = cum[i] + l;
    }
    const len = cum[n - 1]; if (!(len > 0.05)) return null;
    // the course of the wheels on a track
    let ds = null, dh = null;
    if (kind === K_RAIL && road.line) { const C = railCourse(road.line); ds = C.p; dh = C.h; }
    const ow = road.oneway === -1 || road.oneway === '-1' ? -1 : (road.oneway ? 1 : 0);
    return {
      road, cell, cls, sub, kind, pedW, width, sidewalk, ow, by, on, n, px, pz, cum, dx, dz, len, alive: true, stops: null, ri: -1, to: undefined, rev: -1, dk: false, pRev: -1, plats: null, bars: null, bRev: -1,
      ds, dh, lay: cls === 'path' ? Y_PATH : ROAD_Y[cls] || 0.03,          // … and how high its surface lies on the ground or on a bridge
      dark: road.dark || 0, endRev: -1, known: 0, blind: 0,           // is the way a dead end for cars (_deadEnd)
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

  // height of the ground at a place (0 while there is none): where a railway has been cut into it or raised above it, its bed
  _gy(x, z) {
    const w = this.G.world;
    if (w && typeof w.terrainY === 'function') { const g = w.terrainY(x, z); if (g === g) return g; }
    return 0;
  }
  // … and the surface a street is laid on, which passes below such a railway
  _road(x, z) { const c = this.G.world.cellAt(x, z); return c ? c.lat.heightAt(x, z) : this._gy(x, z); }
  // the deck of a bridge at parameter s of its piece i
  _deck(seg, i, s) {
    const l = seg.cum[i + 1] - seg.cum[i], t = l > 1e-6 ? (s - seg.cum[i]) / l : 0;
    return seg.by[i] + (seg.by[i + 1] - seg.by[i]) * (t < 0 ? 0 : t > 1 ? 1 : t);
  }
  // could a bridge lie on this way somewhere? (looked up again after cells have come or gone)
  _decked(seg) {
    if (seg.rev === this._rev) return seg.dk;
    seg.rev = this._rev; seg.dk = false;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let v = 0; v < seg.n; v++) { const x = seg.px[v], z = seg.pz[v]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const m = seg.width / 2 + seg.sidewalk + 1;
    for (const c of this.G.world.cells.values()) for (const d of c.decks) if (!d.rail && d.x0 < x1 + m && d.x1 > x0 - m && d.z0 < z1 + m && d.z1 > z0 - m) return seg.dk = true;
    return false;
  }
  // What carries somebody at (x, z), beside the place s on piece i of his way, where the ground is at height g: on a bridge its
  // deck, or that of another bridge that joins it there; before and behind it the ground, or the low end of a bridge on it.
  // (more: a walker on a pavement goes up onto a footway that covers it, even one that lies higher than a step)
  // _roof: the underside of the lowest bridge above that floor. _void: the way is said to be up in the air here, but nothing carries it (a stair
  // that was not built, the air beside a deck): h is only a number then.
  _floor(seg, i, s, x, z, g, more) {
    const w = this.G.world, up = seg.on !== null && seg.on[i] === 1; this._roof = Infinity; this._void = false;
    if (!up && (!w._nDecks || !this._decked(seg))) return g;
    if (seg.cls === 'motorway') return up ? this._deck(seg, i, s) : g;                  // (nothing but its own carriageway: walkers do not count it as a floor)
    const h = up ? this._deck(seg, i, s) : g, D = w._decksAt(x, z, up && more ? h + more : h, 0), t = D.top;
    this._roof = D.roof;
    if (more && t > -Infinity && t === D.low && t < g - 0.1 && w.platformAt(x, z)) { this._void = true; return t; }      // (steps down from a platform on the ground: that is one closed slab, js/platforms.js)
    if (t > h - 1) return t >= g || (t === D.low && (up || D.open)) || w._wetAt(x, z) ? t : g;       // (low: a tunnel, a cutting, steps in the ground; js/lowways.js)
    if (!up || (Math.abs(g - h) < 1 && !w._wetAt(x, z))) return g;
    this._void = true;
    return h;
  }
  // Is what carries a walker there hidden under the roof of a real model that lies a little higher? Nobody walks where that would swallow him.
  _sunk(x, z, f, g) {
    const P = this.G.plateau; if (!(f > g + 0.5) || !P || !P.enabled) return false;
    return P.wades(x, z, f) || P.wades(x + 0.4, z, f) || P.wades(x - 0.4, z, f) || P.wades(x, z + 0.4, f) || P.wades(x, z - 0.4, f);      // (as wide as he is)
  }
  // at the very edge of a raised way, where its railing stands?
  _brink(seg, i, x, z, f, g) { return f !== g && seg.on !== null && seg.on[i] === 1 && this.G.world._decksAt(x, z, f, 0.35).top === -Infinity; }
  // height at which a way passes its point v
  _levelAt(seg, v) {
    if (seg.dh !== null) return along(seg.ds, seg.dh, seg.cum[v]);
    if (seg.on !== null && ((v > 0 && seg.on[v - 1]) || (v < seg.n - 1 && seg.on[v]))) return seg.by[v];
    return this._road(seg.px[v], seg.pz[v]);
  }
  // a back street in the hills that the surface tilts sideways more than any car could stand (nobody drives there)
  _banked(seg) {
    for (let t = 2; t < seg.len - 1; t += 4) {
      const i = this._pieceAt(seg, t); if (seg.on !== null && seg.on[i]) continue;
      const q = t - seg.cum[i], x = seg.px[i] + seg.dx[i] * q, z = seg.pz[i] + seg.dz[i] * q, ox = seg.dz[i] * 0.75, oz = -seg.dx[i] * 0.75;
      if (Math.abs(this._road(x + ox, z + oz) - this._road(x - ox, z - oz)) > 0.35 * 1.5) return true;
    }
    return false;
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
    const lv = cn ? this._levelAt(seg, e) : 0;
    for (let k = 0; k < cn; k++) {
      const b = this._candSeg[k], vi = this._candVi[k], up = Math.abs(this._levelAt(b, vi) - lv);
      if (up > (mode === K_RAIL ? 2 : 1.2)) continue;                     // passes above or below, with no way across
      for (let d = 1; d >= -1; d -= 2) {
        if (d > 0 ? (vi >= b.n - 1 || b.len - b.cum[vi] < 1.5) : (vi <= 0 || b.cum[vi] < 1.5)) continue;
        const q = d > 0 ? vi : vi - 1, dot = (b.dx[q] * tx + b.dz[q] * tz) * d;
        let w;
        if (mode === K_VEH) {
          if (b.ow && b.ow !== d) continue;
          if (dot < -0.5) continue;
          w = (dot > 0.8 ? 3.5 : 1) * (b.major ? 1.6 : 1) * (heavy && !b.major ? 0.1 : 1) * (this._deadEnd(b, d) ? 0.02 : 1);
        } else if (mode === K_RAIL) {
          if (dot < 0.75 || dot - up * 0.15 <= best) continue;           // (rather the track at the same level)
          best = dot - up * 0.15; this._oSeg = b; this._oDir = d; this._oVi = vi; this._oDot = dot;
          continue;
        } else {
          if (this._shut(b, vi, d, lv)) continue;
          w = (dot < -0.8 ? 0.15 : 1) * (b.pedW + 0.1);
        }
        tot += w;
        if (Math.random() * tot < w) { this._oSeg = b; this._oDir = d; this._oVi = vi; this._oDot = dot; }
      }
    }
    return this._oSeg !== null;
  }

  // Does a way lead up or down a wall, or into the low end of a bridge, right at its point v in direction d? (y: the height there)
  _shut(seg, v, d, y) {
    const s = seg.cum[v] + d * 0.5, i = this._pieceAt(seg, s); this._sample(seg, i, s);
    const f = this._floor(seg, i, s, this._sx, this._sz, this._gy(this._sx, this._sz), 0.5);
    return this._roof < f + HEAD || Math.abs(f - y) > 1.1;
  }
  // Is there no way on for cars at the end of `seg` in direction d, although the world goes on there?
  _deadEnd(seg, d) {
    const k = d > 0 ? 1 : 2;
    if (seg.dark & k) return false;                                    // (into a tunnel that goes on out of sight)
    if (seg.endRev !== this._rev) { seg.endRev = this._rev; seg.known = seg.blind = 0; }
    if ((seg.known & k) === 0) {
      seg.known |= k;
      const e = d > 0 ? seg.n - 1 : 0, q = d > 0 ? seg.n - 2 : 0, x = seg.px[e], z = seg.pz[e];
      if (this.G.world.cellAt(x + seg.dx[q] * d * 5, z + seg.dz[q] * d * 5) && !this._leadsOn(x, z, seg)) seg.blind |= k;
    }
    return (seg.blind & k) !== 0;
  }
  _leadsOn(x, z, seg) {
    const ix = Math.floor(x / HASH), iz = Math.floor(z / HASH);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const bk = this._hash.get(this._hkey(ix + a, iz + b)); if (!bk) continue;
      for (let k = 0; k < bk.length; k += 2) {
        const s = bk[k], v = bk[k + 1]; if (s === seg || !(s.kind & K_VEH) || !s.alive) continue;
        const ddx = s.px[v] - x, ddz = s.pz[v] - z; if (ddx * ddx + ddz * ddz > JOIN_R2) continue;
        if ((s.ow >= 0 && s.len - s.cum[v] >= 1.5) || (s.ow <= 0 && s.cum[v] >= 1.5)) return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (!this._inScene) { if (this.G.scene) { this.G.scene.add(this.group); this._inScene = true; } else return; }
    this._hook();
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    this._time += dt; this._tick = (this._tick + 1) & 1023;
    const G = this.G, pl = G.player, cam = G.camera;
    if (pl && pl.pos) { this._px = pl.pos.x; this._py = pl.groundY || 0; this._pz = pl.pos.z; }
    else if (cam) { this._px = cam.position.x; this._py = cam.position.y - 1.6; this._pz = cam.position.z; }
    if (cam && cam.matrixWorld) {
      const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz);
      if (l > 1e-4) { this._fx = fx / l; this._fz = fz / l; }
      const f = G.scene.fog, r = f ? f.near + (f.far - f.near) * 0.9 : Infinity, P = cam.projectionMatrix.elements;
      this._cam = e; this._cx = e[12]; this._cy = e[13]; this._cz = e[14]; this._haze2 = r * r; this._tx = 1 / P[0]; this._ty = 1 / P[5];
    }
    if (!this._based || Math.abs(this._px - this._bx) > REBASE || Math.abs(this._pz - this._bz) > REBASE) {
      this._bx = Math.round(this._px); this._bz = Math.round(this._pz); this._based = true;
      this.group.position.set(this._bx, 0, this._bz);
    }
    const q = (G.config && G.config.q) || QUALITY.mid;
    this._view = q.viewRadius || 340;
    const pr = G.props;
    this._isRed = pr ? (typeof pr.isRed === 'function' ? pr.isRed : (typeof pr.signalIsRed === 'function' ? pr.signalIsRed : null)) : null;

    this._spawn(this._burst);
    this._updCars(dt);
    this._updPeds(dt);
    this._updTrains(dt);
    this._write();
  }

  _spawn(burst) {
    let nc = 0, np = 0;
    for (let i = 0; i < this.cars.length; i++) if (this.cars[i].st !== S_OFF) nc++;
    for (let i = 0; i < this.peds.length; i++) if (this.peds[i].st !== S_OFF) np++;
    this._moreCars = nc - this.maxCars; this._morePeds = np - this.maxPeds;
    if (this.segs.veh.length) {
      let tries = burst ? 24 : 20, add = burst ? 4 : 1; this._looks = 2;
      while (nc < this.maxCars && add > 0 && this._looks > 0 && tries-- > 0) if (this._spawnCar(burst)) { nc++; add--; }
    }
    if (this.segs.ped.length) {
      let tries = burst ? 100 : 40, add = burst ? 6 : 1; this._looks = 2;
      while (np < this.maxPeds && add > 0 && this._looks > 0 && tries-- > 0) if (this._spawnPed(burst)) { np++; add--; }
    }
  }

  _spawnOk(x, z, minR, maxR) { const dx = x - this._px, dz = z - this._pz, d2 = dx * dx + dz * dz; return d2 <= maxR * maxR && d2 >= minR * minR; }
  // Does the camera see something whose top is at (x, y, z): in its picture or within 4 m of it (shadows, a turn of the head), on
  // this side of the haze, with neither ground nor a building in between? Whoever comes or goes does so only where it does not.
  _seen(x, y, z) {
    const e = this._cam, dx = x - this._cx, dy = y - this._cy, dz = z - this._cz;
    if (e === null || dx * dx + dz * dz > this._haze2) return false;
    const d = -(dx * e[8] + dy * e[9] + dz * e[10]);
    if (d < -4 || Math.abs(dx * e[0] + dy * e[1] + dz * e[2]) > d * this._tx + 4 || Math.abs(dx * e[4] + dy * e[5] + dz * e[6]) > d * this._ty + 4) return false;
    return !this.G.world.hides(this._cx, this._cy, this._cz, x, y, z);
  }
  _seenCar(c) {
    const a = c.len * 0.5, h = c.y + CAR_TOP[c.type];
    return this._seen(c.x + c.hx * a, h + c.pit * a, c.z + c.hz * a) || this._seen(c.x - c.hx * a, h - c.pit * a, c.z - c.hz * a);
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
    const list = this.segs.veh, dk = !burst && Math.random() < 0.25 && this.segs.dark.length > 0, from = dk ? this.segs.dark : list, seg = from[(Math.random() * from.length) | 0];
    if (!seg || !seg.alive) return false;
    if (dk) return this._emerge(seg);
    if (Math.random() > (seg.major ? 1 : 0.4) * Math.min(1, seg.len / 30)) return false;
    const s = Math.random() * seg.len, i = this._pieceAt(seg, s);
    this._sample(seg, i, s);
    const x = this._sx, z = this._sz;
    if (++this._vainCar > 200) { this._vainCar = 0; this._into = false; }
    if (!this._spawnOk(x, z, burst ? 28 : 60, Math.min(this._view * 0.92, CAR_R))) return false;
    let dir = seg.ow ? seg.ow : (Math.random() < 0.5 ? 1 : -1);
    if (this._deadEnd(seg, dir)) { if (seg.ow || this._deadEnd(seg, -dir)) return false; dir = -dir; }
    if (this._into && !burst) {                                  // every other one: straight on, some seconds before a place in sight
      const l = dir * (40 + Math.random() * 60), ax = x + seg.dx[i] * l, az = z + seg.dz[i] * l;
      if (!this._seen(ax, this._gy(ax, az) + 1.2, az)) return false;
    }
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
    c.seg = seg; c.dir = dir; c.s = s; c.i = i;
    c.lane = Math.random() < 0.5 ? 0 : 1; c.laneSign = Math.random() < 0.5 ? -1 : 1;
    if (type === T_BUS) { c.lane = 0; c.laneSign = 1; }     // buses keep to the kerb lane
    c.off = this._carLane(c, seg);
    c.hx = seg.dx[i] * c.dir; c.hz = seg.dz[i] * c.dir;
    c.x = x + c.hz * c.off; c.z = z - c.hx * c.off; c.pSeg = null; c.ent = c.dir > 0 ? 0 : seg.len; c.jx = c.jz = 0;
    c.vf = (type === T_BUS ? 0.8 : type === T_TRUCK ? 0.88 : 0.9 + Math.random() * 0.2);
    c.v = seg.speed * c.vf * 0.8; c.stuck = 0; c.shy = 0; c.seen = -1; c.nPicked = false; c.nSeg = null;
    c.ty = NaN; this._pose(c, 0, 0);
    if (!burst) { this._looks--; if (this._seenCar(c)) { this._off(c); return false; } }
    this._into = !this._into; this._vainCar = 0;
    c.st = burst ? S_ON : S_IN; c.scale = burst ? 1 : 0.02;
    return true;
  }

  // a car comes out of a tunnel that goes on out of sight
  _emerge(seg) {
    const d = seg.dark & 2 && seg.ow >= 0 ? 1 : seg.dark & 1 && seg.ow <= 0 ? -1 : 0, r = Math.random(), type = r < 0.5 ? T_SEDAN : r < 0.7 ? T_TAXI : r < 0.85 ? T_KEI : T_TRUCK;
    if (!d) return false;
    const i = d > 0 ? 0 : seg.n - 2, s = d > 0 ? -CAR_LEN[type] * 0.5 - 0.6 : seg.len + CAR_LEN[type] * 0.5 + 0.6; this._sample(seg, i, s);
    const x = this._sx, z = this._sz; let c = null;
    if (Math.max(Math.abs(x - this._px), Math.abs(z - this._pz)) > Math.min(this._view * 0.92, CAR_R)) return false;
    for (const o of this.cars) if (o.st === S_OFF) c = c || o; else if (Math.abs(o.x - x) + Math.abs(o.z - z) < 24) return false;
    if (!c) return false;
    const col = pick(type === T_SEDAN ? BODY_COLORS : type === T_KEI ? KEI_COLORS : type === T_TAXI ? TAXI_COLORS : TRUCK_COLORS);
    c.type = type; c.len = CAR_LEN[type]; c.hw = CAR_HALF_W[type]; c.r = col[0]; c.g = col[1]; c.b = col[2];
    c.seg = seg; c.dir = d; c.s = s; c.i = i; c.lane = Math.random() < 0.5 ? 0 : 1; c.laneSign = Math.random() < 0.5 ? -1 : 1; c.off = this._carLane(c, seg);
    c.hx = seg.dx[i] * d; c.hz = seg.dz[i] * d; c.x = x + c.hz * c.off; c.z = z - c.hx * c.off; c.pSeg = null; c.ent = d > 0 ? 0 : seg.len; c.jx = c.jz = 0;
    c.vf = 0.9 + Math.random() * 0.2; c.v = seg.speed * c.vf * 0.8; c.stuck = 0; c.shy = 0; c.seen = -1; c.nPicked = false; c.nSeg = null; c.ty = NaN; c.st = S_ON; c.scale = 1; this._pose(c, 0, 0);
    return true;
  }

  // does anything stand near the piece i of a way that could bar it to a car (as far as the breadth of the way to both sides, and the car itself)?
  _narrow(seg, i) {
    const W = this.G.world;
    if (seg.bRev !== W._bars) { seg.bRev = W._bars; if (seg.bars) seg.bars.fill(0); else seg.bars = new Uint8Array(seg.n); }
    if (seg.bars[i] === 0) {
      const m = seg.width + 2, ax = seg.px[i], az = seg.pz[i], bx = seg.px[i + 1], bz = seg.pz[i + 1];
      seg.bars[i] = W.anyBar(Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m) ? 1 : 2;
    }
    return seg.bars[i] === 1;
  }

  // By how much a car keeps off its lane, to the left or (negative) to the right, because a pier or a wall stands in it: as little as
  // will do for its whole length and some way ahead.
  _dodge(c, seg) {
    // (where no pier and no wall stands anywhere near his lane there is nothing to look for)
    const W = this.G.world, lane = this._carLane(c, seg), near = -c.len * 0.45, far = c.len * 0.5 + 2 + c.v * 1.1;
    // how much of the way is barred at the offset o, what is near counting more; given up as soon as it is no better than `most`
    const bad = (o, most) => {
      let n = 0;
      for (let a = near; a <= far && n < most; a += 2.3) {
        let s = c.s + c.dir * a, g = seg, d = c.dir;
        if (s < 0 || s > seg.len) {                          // (his next way, as far as it is known already)
          const on = c.dir > 0 ? s - seg.len : -s; if (a < 0 || on < 0 || c.nSeg === null || !c.nSeg.alive) continue;
          g = c.nSeg; d = c.nDir; s = g.cum[c.nVi] + d * on; if (s < 0 || s > g.len) continue;
        }
        const i = this._pieceAt(g, s); if (o <= g.width && o >= -g.width && !this._narrow(g, i)) continue;
        this._sample(g, i, s); const q = d * o; if (W.barred(this._sx + g.dz[i] * q, this._sz - g.dx[i] * q, c.hw + 0.12, c.y)) n += a < c.len * 0.5 + 2 ? 3 : 1;
      }
      return n;
    };
    let most = bad(lane, 1e9), best = 0;
    if (most === 0) return 0;
    // (on his own half of the street, all of it where the traffic goes one way)
    const hi = Math.max(lane, seg.width * 0.5 - c.hw - 0.1), lo = Math.min(lane, seg.ow ? -hi : c.hw * 0.5);
    for (let k = 1; k <= 12 && most > 0; k++) for (let e = c.shy < 0 ? -1 : 1, m = 0; m < 2; m++, e = -e) {
      const o = lane + e * k * 0.3; if (k > 3 && (o < lo || o > hi)) continue;
      const b = bad(o, most); if (b < most) { most = b; best = e * k * 0.3; }
    }
    return best;
  }

  // Height of the road under an axle `a` metres before the middle of a car (behind it: negative), w: from the centre line to
  // a wheel. Left wheel in _hl, right wheel in _hr. The axle may already be on the next way, or still on the last one.
  _axle(c, a, w) {
    let seg = c.seg, s = c.s + c.dir * a;
    if (a > 0) {
      const on = c.dir > 0 ? s - seg.len : -s;
      if (on > 0 && c.nSeg !== null && c.nSeg.alive) { seg = c.nSeg; s = seg.cum[c.nVi] + c.nDir * on; }
    } else if (c.pSeg !== null && c.pSeg.alive) {
      const on = (c.ent - s) * c.dir;
      if (on > 0) { seg = c.pSeg; s = c.pS - c.pDir * on; }
    }
    if (seg.dh !== null) { this._hl = this._hr = along(seg.ds, seg.dh, s) + seg.lay; return; }
    const q = s < 0 ? 0 : s > seg.len ? seg.len : s, i = this._pieceAt(seg, q), ox = c.hz * w, oz = -c.hx * w, x = c.x + c.hx * a, z = c.z + c.hz * a;
    this._hl = this._floor(seg, i, q, x + ox, z + oz, this._road(x + ox, z + oz)) + seg.lay;
    this._hr = this._floor(seg, i, q, x - ox, z - oz, this._road(x - ox, z - oz)) + seg.lay;
  }
  // Height, pitch and roll of a car that has moved on by `way` metres, from the road under its wheels. A step in the road
  // (the end of a bridge lies a little above the ground beside it) is taken within a tenth of a second.
  _pose(c, dt, way) {
    const f = AXLE_F[c.type], r = AXLE_R[c.type], w = TRACK[c.type];
    // (the ground under a car that waits is looked at now and then only: it may be built anew, or its bridge)
    const on = c.on;
    if (way > 0 || c.ty !== c.ty || on.rev !== this._rev || ((this._tick + c.id) & 15) === 0 || Math.abs(c.x - on.x) + Math.abs(c.z - on.z) > 0.004 || Math.abs(c.hx - on.hx) + Math.abs(c.hz - on.hz) > 0.001) {
      this._axle(c, f, w); on.fl = this._hl; on.fr = this._hr;
      this._axle(c, -r, w); on.rl = this._hl; on.rr = this._hr;
      on.x = c.x; on.z = c.z; on.hx = c.hx; on.hz = c.hz; on.rev = this._rev;
    }
    const fl = on.fl, fr = on.fr, rl = on.rl, rr = on.rr;
    const pit = (fl + fr - rl - rr) / (2 * (f + r)), rol = (fl + rl - fr - rr) / (4 * w), y = (rl + rr) / 2 + pit * r;
    if (c.ty === c.ty) {
      const step = y - c.ty - way * c.pit;
      if (Math.abs(step) > 0.03 + 0.12 * way && Math.abs(step) < 1.2) c.res -= step;
      c.res *= Math.max(0, 1 - dt * 12);
      const m = Math.min(TILT, 0.004 + 1.2 * dt), a = pit - c.pit, b = rol - c.rol;
      c.pit += a > m ? m : a < -m ? -m : a; c.rol += b > m ? m : b < -m ? -m : b;
    } else { c.pit = pit; c.rol = rol; c.res = 0; }
    c.pit = c.pit > LEAN ? LEAN : c.pit < -LEAN ? -LEAN : c.pit; c.rol = c.rol > LEAN ? LEAN : c.rol < -LEAN ? -LEAN : c.rol;
    c.ty = y; c.y = y + c.res;
  }

  // is B inside A's forward conflict cone (crossing traffic)?
  _inCone(a, b) {
    const rx = b.x - a.x, rz = b.z - a.z, ah = rx * a.hx + rz * a.hz;
    if (ah < 0.5 || ah > 9 + a.len * 0.5 + b.len * 0.5) return false;
    return Math.abs(rx * a.hz - rz * a.hx) < 2.0 + b.len * 0.5;
  }

  _off(c) { c.st = S_OFF; c.seg = c.pSeg = c.nSeg = null; }

  _updCars(dt) {
    const cars = this.cars, px = this._px, pz = this._pz, despR = Math.min(this._view * 0.92, CAR_R) + 70;
    const isRed = this._isRed, props = this.G.props;
    for (let n = 0; n < cars.length; n++) {
      const c = cars[n]; if (c.st === S_OFF) continue;
      let seg = c.seg;
      if (!seg || !seg.alive) { this._off(c); continue; }
      if (c.st === S_IN) { c.scale += dt * 2.5; if (c.scale >= 1) { c.scale = 1; c.st = S_ON; } }
      else if (c.st === S_DARK) { const way = Math.max(3, c.v) * dt; c.x += c.hx * way; c.z += c.hz * way; c.gone -= way; if (c.gone <= 0) this._off(c); continue; }
      else if (c.st === S_OUT) {
        c.scale -= dt * 3; if (c.scale <= 0.02) { this._off(c); continue; }
        const way = c.v * dt; c.x += c.hx * way; c.z += c.hz * way; c.s += c.dir * way; this._pose(c, dt, way); continue;
      }
      // too far away, too many, stuck, at the end of a dead end: it goes as soon as nobody sees it (looked at every eighth frame)
      const dEnd = c.dir > 0 ? seg.len - c.s : c.s, look = ((this._tick + n) & 7) === 0, lost = c.nPicked && !c.nSeg;
      if (look) {
        if ((Math.abs(c.x - px) > despR || Math.abs(c.z - pz) > despR || this._moreCars > 0 || c.stuck > 7 || (lost && dEnd < 25)) && !this._seenCar(c)) { this._moreCars--; c.st = S_OUT; continue; }
        if (lost) c.nPicked = false;                             // (perhaps the way goes on by now)
      }

      // ---- desired speed
      let vmax = seg.speed * c.vf, blockedByCar = false;
      if (dEnd < 30 && (!c.nPicked || (c.nSeg && !c.nSeg.alive))) {
        c.nPicked = true;
        if (this._pickNext(seg, c.dir, K_VEH, c.type >= T_TRUCK)) { c.nSeg = this._oSeg; c.nDir = this._oDir; c.nVi = this._oVi; c.nDot = this._oDot; }
        else c.nSeg = null;
      }
      if (c.nPicked && !c.nSeg && !(seg.dark & (c.dir > 0 ? 1 : 2))) { const gap = dEnd - c.len * 0.5 - 0.5, lim = gap > 0 ? Math.sqrt(BRAKE * gap) : 0; if (lim < vmax) vmax = lim; }      // nothing to drive on: it stops there
      if (c.nPicked && c.nSeg && c.nDot < 0.75) { const lim = 3.2 + dEnd * 0.55; if (lim < vmax) vmax = lim; }
      const j = c.i + c.dir;                                    // bend inside the polyline
      if (j >= 0 && j < seg.n - 1) {
        const cosb = seg.dx[c.i] * seg.dx[j] + seg.dz[c.i] * seg.dz[j];
        if (cosb < 0.8) { const dv = c.dir > 0 ? seg.cum[c.i + 1] - c.s : c.s - seg.cum[c.i], lim = 3.2 + dv * 0.55; if (lim < vmax) vmax = lim; }
      }
      // player ahead in lane → stop
      {
        const rx = px - c.x, rz = pz - c.z, ah = rx * c.hx + rz * c.hz;
        if (ah > -0.5 && ah < 26 && Math.abs(rx * c.hz - rz * c.hx) < c.hw + 0.95 && Math.abs(this._py - c.y - c.pit * ah) < 2.5) {      // (not on a bridge above)
          const gap = ah - c.len * 0.5 - 2.6, lim = gap > 0 ? Math.sqrt(2 * BRAKE * gap) : 0;
          if (lim < vmax) vmax = lim;
        }
      }
      // other vehicles
      for (let m = 0; m < cars.length; m++) {
        if (m === n) continue; const o = cars[m]; if (o.st === S_OFF || o.scale < 0.5) continue;
        const rx = o.x - c.x, rz = o.z - c.z;
        if (rx > 40 || rx < -40 || rz > 40 || rz < -40) continue;
        const ah = rx * c.hx + rz * c.hz; if (ah < 0.5 || Math.abs(o.y - c.y - c.pit * ah) > 2 + ah * 0.08) continue;      // (on the same level, uphill and downhill)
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
      if (blockedByCar && c.v < 0.2) c.stuck += dt; else c.stuck = 0;

      // ---- advance along the polyline, stitching into the next one
      const way = c.v * dt;
      c.s += c.dir * way;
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
        if (!c.nSeg && seg.dark & (c.dir > 0 ? 1 : 2)) { c.st = S_DARK; c.gone = c.len + 1; c.s = c.dir > 0 ? seg.len : 0; break; }
        if (!c.nSeg) { c.s = c.dir > 0 ? seg.len : 0; c.v = 0; break; }
        const e = c.dir > 0 ? seg.n - 1 : 0;
        c.pSeg = seg; c.pDir = c.dir; c.pS = seg.cum[e];
        c.jx += seg.px[e] - c.nSeg.px[c.nVi]; c.jz += seg.pz[e] - c.nSeg.pz[c.nVi];
        seg = c.seg = c.nSeg; c.dir = c.nDir;
        c.i = c.dir > 0 ? c.nVi : c.nVi - 1; c.ent = seg.cum[c.nVi]; c.s = c.ent + c.dir * over;
        c.nPicked = false; c.nSeg = null;
      }
      // ---- pose: smoothed heading, lane offset to the LEFT of travel
      const tx = seg.dx[c.i] * c.dir, tz = seg.dz[c.i] * c.dir;
      const k = Math.min(1, dt * (0.6 + c.v * 0.55));
      let hx = c.hx + (tx - c.hx) * k, hz = c.hz + (tz - c.hz) * k; const hl = len2(hx, hz);
      if (hl > 1e-5) { c.hx = hx / hl; c.hz = hz / hl; } else { c.hx = tx; c.hz = tz; }
      // (nothing new for a car that waits, unless a pier or a wall comes or goes or it settles at another height; one that stops looks once more, now that it does not move)
      if (((this._tick + n) & 3) === 0 && (way > 0 || c.seen !== this.G.world._bars || c.seenY !== c.y)) { c.shy = this._dodge(c, seg); c.seen = way > 0 ? -1 : this.G.world._bars; c.seenY = c.y; }
      c.off += (this._carLane(c, seg) + c.shy - c.off) * Math.min(1, dt * (c.shy ? 2.5 : 1.5));
      this._sample(seg, c.i, c.s);
      const l = Math.max(0, 1 - way / 5); c.jx *= l; c.jz *= l;      // (on the move: a waiting car does not slide)
      c.x = this._sx + c.hz * c.off + c.jx; c.z = this._sz - c.hx * c.off + c.jz;
      this._pose(c, dt, way);
    }
  }

  // ------------------------------------------------------------ pedestrians
  _pedOff(seg, rnd, sign) {
    if (seg.sidewalk > 0) return sign * (seg.width * 0.5 + seg.sidewalk * (0.28 + 0.44 * rnd));
    if (seg.cls === 'path') return sign * (0.15 + rnd * Math.max(0.2, Math.min(seg.width, 3) * 0.5 - 0.6));
    return sign * Math.max(0.3, seg.width * 0.5 - 0.4 - 0.3 * rnd);
  }

  // what lies on the floor under a walker: a raised pavement, a platform, the surface of the way
  _pedLayer(seg, x, z, y) { return this.G.world.kerbAt(x, z, y) || seg.lay; }
  // A walker has moved on by `way` metres. Steps in the floor and kerbs are taken within a tenth of a second. False where the
  // way leads up or down a wall: nobody goes there.
  _stand(p, dt, way) {
    const f = this._floor(p.seg, p.i, p.s, p.x, p.z, this._gy(p.x, p.z), 0.5);
    if (p.fy === p.fy) {
      const step = f - p.fy;
      if (way > 0 && Math.abs(step) > 0.6 + way) return false;
      if (Math.abs(step) > 0.02 + 0.8 * way) p.res -= step;
      const k = Math.min(1, dt * 12); p.res -= p.res * k; p.k += (p.kT - p.k) * k;
    } else { p.res = 0; p.k = p.kT = this._pedLayer(p.seg, p.x, p.z, f); }
    p.fy = f; p.gy = f + p.k + p.res;
    return true;
  }

  // A walker turns round where he is; somebody who cannot get anywhere stands about, and leaves when nobody sees him.
  _turn(p) {
    const seg = p.seg, i = p.i, q = (p.x - seg.px[i]) * seg.dx[i] + (p.z - seg.pz[i]) * seg.dz[i];
    p.dir = -p.dir;
    p.s = Math.min(seg.len, Math.max(0, seg.cum[i] + q + p.dir * 0.4)); p.i = this._pieceAt(seg, p.s);
    if (this._time - p.tt < 6) { if (++p.tn > 3) { if (this._seen(p.x, p.gy + 1.5, p.z)) { p.idle = 8 + Math.random() * 12; p.tn = 0; } else p.st = S_OUT; } } else p.tn = 0;
    p.tt = this._time;
  }

  // Somebody on the pavement `off` metres beside the place s of a way, on ground at height y, comes out of a house: is there a wall
  // next to him, with level ground up to it? The place behind the wall in _sx, _sz.
  _door(seg, i, s, off, y) {
    const w = this.G.world, g = off < 0 ? -1 : 1, ux = seg.dz[i] * g, uz = -seg.dx[i] * g;
    this._sample(seg, i, s);
    const x = this._sx, z = this._sz, a0 = Math.abs(off);
    for (let a = a0 + 0.5; a < a0 + 9; a += 0.5) {
      const px = x + ux * a, pz = z + uz * a;
      if (w.isBlocked(px, pz, 0.05)) {
        const X = this._sx = px + ux * 1.4, Z = this._sz = pz + uz * 1.4;             // (and walls on no side of him nearer than 0.7 m)
        return Math.abs(this._gy(X, Z) - y) < 0.9 && w.isBlocked(X, Z, 0.05) && w.isBlocked(X - ux * 0.7, Z - uz * 0.7, 0.05) && w.isBlocked(X + ux * 0.7, Z + uz * 0.7, 0.05)
          && w.isBlocked(X + uz * 0.7, Z - ux * 0.7, 0.05) && w.isBlocked(X - uz * 0.7, Z + ux * 0.7, 0.05);
      }
      const h = this._gy(px, pz); if (Math.abs(h - y) > 0.45 || w.isWater(px, pz)) return false;
      y = h;
    }
    return false;
  }

  _spawnPed(burst) {
    const list = this.segs.ped, seg = list[(Math.random() * list.length) | 0];
    if (!seg || !seg.alive) return false;
    if (Math.random() > seg.pedW * Math.min(1, seg.len / 12)) return false;
    let s = Math.random() * seg.len, sign = seg.swSide ? 1 : (Math.random() < 0.5 ? -1 : 1);
    // half of them where the player is looking (every other one of these out of a house), the others all around him
    this._sample(seg, this._pieceAt(seg, s), s);
    const wish = this._wish, dx = this._sx - this._px, dz = this._sz - this._pz, d2 = dx * dx + dz * dz;
    if (++this._vain > 300) this._wish = this._vain = 0;
    if (d2 > 145 * 145 || (wish > 0 && dx * this._fx + dz * this._fz < 0.88 * Math.sqrt(d2))) return false;
    let idle = Math.random() < 0.18;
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
    if (!this._spawnOk(x, z, burst ? 7 : 22, burst ? 130 : 135)) return false;
    const g = this._gy(x, z), fy = this._floor(seg, i, s, x, z, g, 0.5);
    if (this._void || this._roof < fy + HEAD || this.G.world.isBlocked(x, z, 0.3, true, fy) || (fy === g && Math.abs(g - this._road(x, z)) > 0.3) || this._brink(seg, i, x, z, fy, g) || this._sunk(x, z, fy, g)) return false;      // (nor on the tracks of a railway)
    for (let k = 0; k < this.peds.length; k++) {
      const o = this.peds[k]; if (o.st !== S_OFF && Math.abs(o.x - x) + Math.abs(o.z - z) < 1.6) return false;
    }
    let p = null; for (let k = 0; k < this.peds.length; k++) if (this.peds[k].st === S_OFF) { p = this.peds[k]; break; }
    if (!p) return false;
    // in view nobody appears out of nothing: he comes out of a house, not too near
    let door = false, hx = x, hz = z;
    if (!burst) {
      this._looks--;
      if (this._seen(x, fy + 1.6, z)) { if (!this._spawnOk(x, z, 30, 135) || !this._door(seg, i, s, off, fy)) return false; door = true; idle = false; hx = this._sx; hz = this._sz; }
      else if (wish === 2) return false;
    }
    const r = Math.random(); this._wish = r < 0.5 ? 0 : r < 0.75 ? 1 : 2; this._vain = 0;
    p.seg = seg; p.s = s; p.i = i; p.off = off; p.rnd = rnd; p.dir = Math.random() < 0.5 ? 1 : -1;
    p.x = hx; p.z = hz; p.fy = NaN; p.tt = -9; p.tn = 0; this._stand(p, 0, 0); p.v = 1.1 + Math.random() * 0.4; p.ph = Math.random() * 6.28; p.amp = 0; p.av = 0; p.bob = 0;
    p.H = 0.88 + Math.random() * 0.2; p.wide = 0.9 + Math.random() * 0.25;
    p.shirt = pick(SHIRT_COLORS); p.pants = pick(PANTS_COLORS); p.skin = pick(SKIN_COLORS); p.hair = pick(HAIR_COLORS); p.shoe = pick(SHOE_COLORS);
    if (idle) {
      p.idle = 12 + Math.random() * 40; p.phone = Math.random() < 0.6;
      const f = off >= 0 ? -1 : 1;                                       // face the street
      p.hx = seg.dz[i] * f; p.hz = -seg.dx[i] * f;
      if (Math.random() < 0.35) { p.hx = seg.dx[i]; p.hz = seg.dz[i]; }
    } else { p.idle = 0; p.phone = false; p.hx = seg.dx[i] * p.dir; p.hz = seg.dz[i] * p.dir; }
    if (door) { const l = len2(x - hx, z - hz); p.hx = (x - hx) / l; p.hz = (z - hz) / l; }
    p.st = burst || door ? S_ON : S_IN; p.scale = burst || door ? 1 : 0.02;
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
      const rpx = px - p.x, rpz = pz - p.z; let pd = len2(rpx, rpz);
      if ((pd > (rpx * this._fx + rpz * this._fz > 0 ? 100 : 150) || this._morePeds > 0) && ((this._tick + p.id) & 7) === 0 && !this._seen(p.x, p.gy + 1.5, p.z)) { this._morePeds--; p.st = S_OUT; continue; }
      if (Math.abs(this._py - p.gy) > 2) pd = 99;                         // (the player is on a bridge above, or below one)

      if (((this._tick + p.id) & 3) === 0) {
        p.kT = this._pedLayer(seg, p.x, p.z, p.fy);
        // where the pavement is narrower beside a river than the street's own width says: nearer to the street
        if (p.off && this.G.world.isWater(p.x, p.z)) p.off -= Math.sign(p.off) * Math.min(Math.abs(p.off), 0.3);
        // the way ends half a metre on, at a wall, at a drop or under the low end of a bridge (a stair that ends at a closed gate, the mouth of a tunnel)
        if (!(p.idle > 0)) {
          const a = Math.min(seg.len, Math.max(0, p.s + p.dir * 0.5)), i = this._pieceAt(seg, a); this._sample(seg, i, a);
          const x = this._sx + seg.dz[i] * p.off, z = this._sz - seg.dx[i] * p.off, g = this._gy(x, z), f = this._floor(seg, i, a, x, z, g, 0.5);
          // (at the very edge of a deck stands its railing: nearer to the middle)
          if (Math.abs(p.off) > 0.2 && this._brink(seg, i, x, z, f, g)) p.off *= 0.6;
          else if (this._void || this._roof < f + HEAD || Math.abs(f - p.fy) > 0.6 + len2(x - p.x, z - p.z) || this._sunk(x, z, f, g)) {
            if (this._sunk(p.x, p.z, p.fy, this._gy(p.x, p.z))) { p.st = S_OUT; continue; }      // (the model has come only now)
            this._turn(p);
          }
          else if (this.G.world.barred(x, z, 0.24, f, true)) {           // a pier, a wall or a house before him: round it, on the side nearer to where he walks, else back
            const half = Math.max(0.6, seg.width / 2 + seg.sidewalk - 0.25); let to = NaN;
            for (let k = 1; k <= 8 && to !== to; k++) for (let e = -1; e <= 1; e += 2) {
              const o = p.off + (p.off > 0 ? e : -e) * k * 0.35; if (Math.abs(o) > half) continue;
              if (!this.G.world.barred(this._sx + seg.dz[i] * o, this._sz - seg.dx[i] * o, 0.26, f, true)) { to = o; break; }
            }
            if (to === to) p.off = to; else this._turn(p);
          }
        }
      }
      if (p.idle > 0) {                                                  // standing around
        p.idle -= dt; p.amp += (0 - p.amp) * Math.min(1, dt * 6);
        if (p.idle <= 0) { p.phone = false; p.off = this._pedOff(seg, p.rnd, p.off >= 0 ? 1 : -1); }
        if (((this._tick + p.id) & 7) === 0 || p.fy !== p.fy || Math.abs(p.res) > 0.001 || Math.abs(p.kT - p.k) > 0.001 || p.st !== S_ON) this._stand(p, dt, 0);      // (where he stands nothing moves)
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
      let lag = len2(tx - p.x, tz - p.z);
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
      let mx = tx - p.x, mz = tz - p.z; lag = len2(mx, mz);
      let moved = 0;
      if (lag > 1e-4) {
        const step = Math.min(lag, p.v * (lag > 0.6 ? 1.25 : 1.0) * dt * (sf > 0 ? 1 : 0.6));
        const nx = p.x + mx / lag * step, nz = p.z + mz / lag * step;
        const nd = len2(px - nx, pz - nz), ox = p.x, oz = p.z;
        if (!(nd < 0.8 && nd < pd)) {
          p.x = nx; p.z = nz; moved = step;
          if (!this._stand(p, dt, moved)) { p.x = ox; p.z = oz; moved = 0; this._turn(p); }
        }
        if (moved > 1e-5) {
          const k = Math.min(1, dt * 7); let hx = p.hx + (mx / lag - p.hx) * k, hz = p.hz + (mz / lag - p.hz) * k; const hl = len2(hx, hz);
          if (hl > 1e-4) { p.hx = hx / hl; p.hz = hz / hl; }
        }
      }
      if (moved === 0) this._stand(p, dt, 0);
      const sp = moved / dt;
      p.amp += ((sp > 0.25 ? 1 : 0) - p.amp) * Math.min(1, dt * 8);
      p.ph += moved * 4.3 / p.H;                                         // ≈ 0.73 m per step
      if (p.ph > 6283.18) p.ph -= 6283.18;
    }
  }

  // ------------------------------------------------------------ trains
  _killTrain(t) { t.on = false; t.n = 0; t.eSeg = null; for (let i = 0; i < CHAIN; i++) t.cSeg[i] = null; }
  // The first k ways of the chain are left out.
  _shift(t, k) {
    for (let i = k; i < t.n; i++) { const j = i - k; t.cSeg[j] = t.cSeg[i]; t.cDir[j] = t.cDir[i]; t.cA[j] = t.cA[i]; t.cD[j] = t.cD[i]; t.cX[j] = t.cX[i]; t.cH[j] = t.cH[i]; t.cZ[j] = t.cZ[i]; }
    for (let i = t.n - k; i < t.n; i++) t.cSeg[i] = null;
    t.n -= k;
  }
  // A cell far away has been let go, and the ways in it: what is on them is out of sight, the rest of the train goes on.
  _cut(t) {
    for (let i = t.n - 1; i >= 0; i--) {
      if (t.cSeg[i].alive) continue;
      if (i + 1 < t.n && t.cD[i + 1] < t.T) { this._shift(t, i + 1); t.B = t.cD[0]; return; }      // behind: the rest of it comes in from there
      if (i === 0) { this._killTrain(t); return; }
      for (let j = i; j < t.n; j++) t.cSeg[j] = null;
      t.n = i; t.ended = t.cD[i] <= t.T; t.E = t.cD[i]; t.halt = Infinity; t.eSeg = null;           // in front of it, or under its head
    }
  }
  // The track ends in the open: the train goes back the way it has come, its last car first.
  _turnBack(t) {
    const n = t.n, D = Array.from(t.cD.subarray(0, n)), A = Array.from(t.cA.subarray(0, n)), R = Array.from(t.cDir.subarray(0, n)), S = t.cSeg.slice(0, n), from = t.T;
    let i = n - 1, k = 0; while (i > 0 && D[i] >= from) i--;
    for (let j = i, to = from; j >= 0; to = D[j--], k++) { t.cSeg[k] = S[j]; t.cDir[k] = -R[j]; t.cA[k] = A[j] + R[j] * (to - D[j]); t.cD[k] = from - to; }
    for (let j = k; j < n; j++) t.cSeg[j] = null;
    t.n = k; t.cX[0] = t.cH[0] = t.cZ[0] = 0; for (let j = 1; j < k; j++) this._joint(t, j);
    t.T = t.ncars * t.clen; t.B = 0; t.ended = false; t.E = 0; t.halt = Infinity; t.stay = 0; t.v = 0; t.eSeg = null; t.left = t.T + 30;
  }

  _spawnTrain() {
    const list = this.segs.rail; if (!list.length) return false;
    let t = null, on = 0; for (const tr of this.trains) { if (tr.on) on++; else if (!t) t = tr; }
    if (!t || on >= this.maxTrains) return false;
    for (let a = 0; a < 14; a++) {
      const seg = list[(Math.random() * list.length) | 0]; if (!seg.alive || seg.len < 8) continue;
      // the train comes in where the track leaves the loaded world or comes out of a tunnel
      const dir = this._comesIn(seg, 0) ? 1 : this._comesIn(seg, seg.n - 1) ? -1 : 0;
      if (!dir) continue;
      const e = dir > 0 ? 0 : seg.n - 1, x = seg.px[e], z = seg.pz[e];
      if (Math.hypot(x - this._px, z - this._pz) < 110) continue;
      const way = this._route(seg, dir, []);
      let busy = false; for (const tr of this.trains) if (tr.on && (tr.cSeg[tr.n - 1] === seg || this._meets(tr, way))) busy = true;
      if (busy) continue;
      // the real line this track most likely belongs to gives the train its colour, its kind of cars and its formation
      const line = this._lineAt(x, z, seg);
      if (!line && seg.sub === 'monorail') continue;                      // (a line that is not in the list)
      t.on = true; t.kind = line ? carKind(line.id) : 0; t.n = 1; t.cSeg[0] = seg; t.cDir[0] = dir; t.cA[0] = dir > 0 ? 0 : seg.len; t.cD[0] = t.cX[0] = t.cH[0] = t.cZ[0] = 0; t.T = 0; t.B = 0; t.ended = false; t.E = 0; t.halt = Infinity; t.stay = 0; t.eSeg = null; t.left = -Infinity;
      t.v = TRAIN_SPEED;
      const q = dir > 0 ? 0 : seg.n - 2; t.hhx = seg.dx[q] * dir; t.hhz = seg.dz[q] * dir; this._onRails(t, 0); t.hx = this._sx; t.hy = this._sy; t.hz = this._sz;
      const form = (line && TRAIN_FORMS[line.id]) || TRAIN_FORM_DEFAULT;
      let cars = form[0];
      if (line && line.id === 'jr-ome') { const ome = this.G.rail.byId('ome'); if (ome && x < ome.x - 300) cars = 4; }   // 青梅〜奥多摩 runs 4-car sets
      t.ncars = Math.max(1, Math.min(MAX_TRAIN_CARS, Math.round(cars * WF))); t.clen = form[1];
      t.col = line && line.color ? lin(line.color) : pick(TRAIN_COLORS);
      return true;
    }
    return false;
  }

  // The ways that a train on `seg` still has before it, each with its direction: up to where it gets out of sight, or to an end
  // of the track in the open and back again.
  _route(seg, dir, out) {
    for (let k = 0, back = false; k < CHAIN; k++) {
      out.push(seg, dir);
      if (this._pickNext(seg, dir, K_RAIL, false)) { seg = this._oSeg; dir = this._oDir; }
      else if (!back && !this._comesIn(seg, dir > 0 ? seg.n - 1 : 0)) { back = true; dir = -dir; } else break;
    }
    return out;
  }
  // Would train t and one on this route run towards each other on the same track?
  _meets(t, way) {
    const R = this._route(t.cSeg[t.n - 1], t.cDir[t.n - 1], []);
    for (let i = 0; i < t.n; i++) R.push(t.cSeg[i], t.cDir[i]);
    for (let i = 0; i < R.length; i += 2) for (let j = 0; j < way.length; j += 2) if (R[i] === way[j] && R[i + 1] !== way[j + 1]) return true;
    return false;
  }

  // Does a track go on beyond its end at vertex v, out of sight: in a tunnel, or where nothing is loaded? (Not so at a buffer stop.)
  _comesIn(seg, v) {
    const x = seg.px[v], z = seg.pz[v], q = v ? v - 1 : 0, d = v ? 5 : -5;
    if (this._query(x, z, K_RAIL, seg) !== 0) return false;
    if (!this.G.world.cellAt(x + seg.dx[q] * d, z + seg.dz[q] * d)) return true;
    for (const r of seg.cell.roads) {
      if (!r.tunnel || (r.cls !== 'rail' && r.cls !== 'transit')) continue;
      const p = r.pts, n = p.length;
      if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < JOIN_R2 || (p[n - 2] - x) ** 2 + (p[n - 1] - z) ** 2 < JOIN_R2) return true;
    }
    return false;
  }

  // The line of the rail database whose course passes nearest to (x,z). A line's course is taken as the straight
  // chords between its consecutive stations; lines sharing a corridor (within 60 m of the best) are equally likely.
  // Underground lines only win where no surface line is near (their open-air sections).
  _lineAt(x, z, seg) {
    try {
      const rail = this.G.rail;
      if (!rail || typeof rail.stationsNear !== 'function' || typeof rail.linesAt !== 'function') return null;
      const near = rail.stationsNear(x, z, 2500), seen = new Set(), cand = [];
      let best = Infinity;
      for (let i = 0; i < near.length && i < 8; i++) for (const l of rail.linesAt(near[i].station)) {
        if (!l || seen.has(l.id) || !lineFits(l.id, seg.sub, seg.cls)) continue;
        seen.add(l.id);
        const ids = l.stations, m = ids.length - (l.loop ? 0 : 1);
        let d2 = Infinity;
        for (let k = 0; k < m; k++) {
          const a = rail.byId(ids[k]), b = rail.byId(ids[(k + 1) % ids.length]);
          if (a && b) d2 = Math.min(d2, segDist2(x, z, a.x, a.z, b.x, b.z));
        }
        const d = Math.sqrt(d2) + (l.underground && seg.sub !== 'subway' ? 150 : 0);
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
      // (the ways it has left behind do not matter any more)
      while (t.n > 1 && t.cD[1] < t.T - t.ncars * t.clen - AHEAD) this._shift(t, 1);
      for (let i = 0; i < t.n; i++) if (!t.cSeg[i].alive) { this._cut(t); break; }
      if (!t.on) continue;
      // brake for a player standing on the track ahead
      let vmax = TRAIN_SPEED;
      if (!t.ended || t.T < t.E) {
        const rx = this._px - t.hx, rz = this._pz - t.hz, ah = rx * t.hhx + rz * t.hhz;
        if (ah > -1 && ah < 130 && Math.abs(rx * t.hhz - rz * t.hhx) < 2.6 && Math.abs(this._py - t.hy) < 3 + ah * 0.04) { const gap = ah - 5; vmax = gap > 0 ? Math.sqrt(2 * 1.4 * gap) : 0; }
      }
      if (t.halt < Infinity) {                                           // the end of the track, in the open: it stops, and goes back after a while
        const gap = t.halt - t.T, lim = gap > 0.05 ? Math.sqrt(1.8 * gap) : 0; if (lim < vmax) vmax = lim;
        if (lim < 0.5) { if (t.stay === 0) t.dwell = 18 + Math.random() * 22; t.stay += dt; if (t.stay > t.dwell) { this._turnBack(t); vmax = TRAIN_SPEED; } }
      }
      vmax = Math.min(vmax, this._gapAhead(t));
      const at = this._platform(t);                                      // a platform: the middle of the train stops at its middle
      if (at < Infinity) {
        const gap = at - t.T, lim = gap > 0.05 ? Math.sqrt(2 * STOP_BRAKE * gap) : 0; if (lim < vmax) vmax = lim;
        if (lim < 0.4) {
          vmax = 0; if (t.stay === 0) t.dwell = 20 + Math.random() * 15; t.stay += dt;
          if (t.stay > t.dwell) { if (t.halt < t.T + 90) this._turnBack(t); else { t.stay = 0; t.left = t.T + 30; } }      // (a terminus: back the way it came)
        }
      }
      if (t.v > vmax) t.v = vmax; else { t.v += 0.9 * dt; if (t.v > vmax) t.v = vmax; }
      t.T += t.v * dt;
      if (t.ended && t.T >= t.E) { if (t.T - t.ncars * t.clen > t.E + 1) this._killTrain(t); continue; }
      let guard = 0;
      t.ended = false; t.halt = Infinity;                                 // (asked anew: the way may go on by now)
      while (!t.ended && guard++ < 8) {
        const li = t.n - 1, seg = t.cSeg[li], dir = t.cDir[li], end = t.cD[li] + (dir > 0 ? seg.len - t.cA[li] : t.cA[li]);
        if (t.T + LOOK <= end) break;
        if (t.n < CHAIN && this._pickNext(seg, dir, K_RAIL, false)) {
          t.cSeg[t.n] = this._oSeg; t.cDir[t.n] = this._oDir; t.cA[t.n] = this._oSeg.cum[this._oVi]; t.cD[t.n] = end;
          this._joint(t, t.n++);
        } else {
          t.ended = true; t.E = end;
          if (t.eSeg !== seg || t.eRev !== this._rev) { t.eSeg = seg; t.eRev = this._rev; t.eStop = !this._comesIn(seg, dir > 0 ? seg.n - 1 : 0); }
          if (t.eStop) t.halt = end - 3;
        }
      }
      const i = this._onRails(t, t.T), j = this._sj, seg = t.cSeg[j], dir = t.cDir[j];
      t.hx = this._sx; t.hy = this._sy; t.hz = this._sz; t.hhx = seg.dx[i] * dir; t.hhz = seg.dz[i] * dir;
    }
  }

  // The platforms beside a way: where on it their middles lie (m), of those whose track it is.
  _platsOf(seg) {
    if (seg.pRev === this._rev) return seg.plats;
    seg.pRev = this._rev; seg.plats = null;
    const G = 8;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < seg.n; i++) { x0 = Math.min(x0, seg.px[i]); x1 = Math.max(x1, seg.px[i]); z0 = Math.min(z0, seg.pz[i]); z1 = Math.max(z1, seg.pz[i]); }
    for (const cell of this.G.world.cells.values()) {
      if (!cell.stops || !cell.stops.length || cell.x0 - G > x1 || cell.x1 + G < x0 || cell.z0 - G > z1 || cell.z1 + G < z0) continue;
      for (const o of cell.stops) {
        let best = STOP_R * STOP_R, at = -1;
        for (let i = 0; i + 1 < seg.n; i++) {
          const l = seg.cum[i + 1] - seg.cum[i], u = (o.x - seg.px[i]) * seg.dx[i] + (o.z - seg.pz[i]) * seg.dz[i];
          if (u < -0.01 || u > l + 0.01) continue;
          const v = (o.x - seg.px[i]) * seg.dz[i] - (o.z - seg.pz[i]) * seg.dx[i];
          if (v * v < best) { best = v * v; at = seg.cum[i] + u; }
        }
        if (at < 0) continue;
        this._sample(seg, this._pieceAt(seg, at), at);
        const y = seg.dh ? along(seg.ds, seg.dh, at) : this._gy(this._sx, this._sz) + Y_RAIL;
        if (Math.abs(y - o.y) < 2.5) (seg.plats || (seg.plats = [])).push(at);
      }
    }
    return seg.plats;
  }
  // How far the head of a train may go to the next platform (as t.T): its middle stands at the middle of it. Infinity: none in reach.
  _platform(t) {
    const L = t.ncars * t.clen / 2; let to = Infinity;
    for (let j = 0; j < t.n; j++) {
      const P = this._platsOf(t.cSeg[j]); if (!P) continue;
      const hi = j + 1 < t.n ? t.cD[j + 1] : Infinity;
      for (const s of P) {
        const d = t.cD[j] + t.cDir[j] * (s - t.cA[j]), at = d + L;
        if (d < t.cD[j] - 0.5 || d > hi + 0.5 || at < t.left || at < t.T - 1 || at >= to) continue;
        if (t.stay === 0 && t.v * t.v > 2 * (STOP_BRAKE + 0.5) * (at - t.T) + 0.5) continue;      // (come into sight too late to brake for it: it passes)
        to = at;
      }
    }
    return to;
  }
  // The speed at which a train still stops behind the one in front of it on its way.
  _gapAhead(t) {
    let lim = Infinity;
    for (const u of this.trains) {
      if (u === t || !u.on) continue;
      const tail = u.T - u.ncars * u.clen;
      let k = u.n - 1; while (k > 0 && u.cD[k] > tail) k--;
      for (let found = false; k < u.n && !found; k++) for (let j = 0; j < t.n; j++) {
        if (t.cSeg[j] !== u.cSeg[k] || t.cDir[j] !== u.cDir[k]) continue;
        const s = u.cA[k] + u.cDir[k] * (Math.max(tail, u.cD[k]) - u.cD[k]), gap = t.cD[j] + t.cDir[j] * (s - t.cA[j]) - t.T;
        if (gap < -5) break;                                             // (beside or behind: that one looks out for this)
        found = true; lim = Math.min(lim, gap > FOLLOW ? Math.sqrt(2 * (gap - FOLLOW)) : 0); break;
      }
    }
    return lim;
  }

  // by how much the rails miss each other where a train passes on to way j (m)
  _joint(t, j) {
    const a = t.cSeg[j - 1], b = t.cSeg[j], s = t.cA[j - 1] + t.cDir[j - 1] * (t.cD[j] - t.cD[j - 1]);      // (where it leaves the way before: at a switch not at its end)
    this._sample(a, this._pieceAt(a, s), s); const x = this._sx, z = this._sz;
    this._sample(b, this._pieceAt(b, t.cA[j]), t.cA[j]);
    t.cX[j] = this._sx - x; t.cZ[j] = this._sz - z;
    t.cH[j] = a.dh && b.dh ? along(b.ds, b.dh, t.cA[j]) - along(a.ds, a.dh, s) : 0;
  }
  // The place on the rails p metres from the beginning of the ways under a train, in _sx, _sy, _sz; before the first and behind
  // the last of them the track is thought to go straight on. Where the rails of two ways do not meet the wheels pass over
  // evenly. Returns the piece of the polyline (of way _sj).
  _onRails(t, p) {
    let j = t.n - 1; while (j > 0 && p < t.cD[j]) j--;
    this._sj = j;
    let ex = 0, ey = 0, ez = 0;
    for (let k = 1; k < t.n; k++) {
      const x = t.cX[k], h = t.cH[k], z = t.cZ[k], m = Math.max(Math.abs(x), Math.abs(h), Math.abs(z)); if (m < 0.01) continue;
      const d = p - t.cD[k], r = Math.min(AHEAD - 5, Math.max(8, m * 12)); if (d >= r || d <= -r) continue;
      const f = (d < 0 ? 0.5 : -0.5) * (1 - smooth(Math.abs(d) / r));
      ex += f * x; ey += f * h; ez += f * z;
    }
    const seg = t.cSeg[j]; let s = t.cA[j] + t.cDir[j] * (p - t.cD[j]), o = 0;
    if (s < 0) { o = s; s = 0; } else if (s > seg.len) { o = s - seg.len; s = seg.len; }
    const i = this._pieceAt(seg, s), q = s - seg.cum[i] + o;
    this._sx = seg.px[i] + seg.dx[i] * q + ex; this._sz = seg.pz[i] + seg.dz[i] * q + ez;
    if (seg.dh === null) { this._sy = (seg.on !== null && seg.on[i] ? this._deck(seg, i, s) : this._gy(this._sx, this._sz)) + Y_RAIL; return i; }
    this._sy = along(seg.ds, seg.dh, s) + ey;
    if (o) { const a = o < 0 ? 0 : seg.dh.length - 2, l = seg.ds[a + 1] - seg.ds[a]; if (l > 0.5) this._sy += (seg.dh[a + 1] - seg.dh[a]) / l * o; }
    return i;
  }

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
      wmr(mesh.instanceMatrix.array, idx * 16, c.x - bx, c.y, c.z - bz, c.hx, c.hz, c.pit, c.rol, c.scale);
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
      const breathe = Math.sin(time * 1.6 + p.id) * 0.012 * idleK;
      const y0 = p.gy + Math.abs(Math.cos(p.ph)) * 0.035 * p.amp * S;
      // the joints: the hips lean slightly forward when walking, the right arm is raised when looking at a phone
      const lean = 0.06 * p.amp + breathe, armL = sw * 0.5 + Math.sin(time * 1.1 + p.id * 2 - 1) * 0.04 * idleK;
      let armR = -sw * 0.5 + Math.sin(time * 1.1 + p.id * 2 + 1) * 0.04 * idleK; if (p.phone) armR = -1.15 * idleK + armR * p.amp;
      J[0] = -Math.sin(lean); J[1] = Math.cos(lean);
      J[2] = Math.sin(-sw * 0.6); J[3] = Math.cos(sw * 0.6); J[4] = -J[2]; J[5] = J[3];
      J[6] = Math.sin(armL); J[7] = Math.cos(armL); J[8] = Math.sin(armR); J[9] = Math.cos(armR);
      for (let k = 0; k < BODY.length; k += 11) {
        const j = BODY[k], sa = J[j], ca = J[j + 1], jx = BODY[k + 1] * W, ly = BODY[k + 3] * S, lz = BODY[k + 4] * S, fz = ly * sa + lz * ca, q = BODY[k + 10];
        const X = BODY[k + 5] * W + BODY[k + 6] * S, Y = BODY[k + 7] * S, Z = BODY[k + 8] * W + BODY[k + 9] * S, o = nb * 16;
        ba[o] = c * X; ba[o + 1] = 0; ba[o + 2] = -s * X; ba[o + 3] = 0;                                    // (as wm does)
        ba[o + 4] = s * sa * Y; ba[o + 5] = ca * Y; ba[o + 6] = c * sa * Y; ba[o + 7] = 0;
        ba[o + 8] = s * ca * Z; ba[o + 9] = -sa * Z; ba[o + 10] = c * ca * Z; ba[o + 11] = 0;
        ba[o + 12] = x + c * jx + s * fz; ba[o + 13] = y0 + BODY[k + 2] * S + ly * ca - lz * sa; ba[o + 14] = z - s * jx + c * fz; ba[o + 15] = 1;
        this._col(bc, nb++, q === 0 ? p.shirt : q === 1 ? p.pants : q === 2 ? p.shoe : p.skin);
      }
      // head + hair cap
      const hd = p.phone ? 0.3 * idleK : 0, shd = Math.sin(hd), chd = Math.cos(hd), fwd = (0.02 - J[0] * 0.2 + shd * 0.05) * S;
      for (let h = 0; h < 2; h++) {
        const f = h ? fwd - 0.022 * S : fwd;
        wm(ha, nh * 16, x + s * f, y0 + (h ? 1.632 : 1.6) * S, z + c * f, s, c, shd, chd, (h ? 0.113 : 0.105) * S, (h ? 0.108 : 0.122) * S, (h ? 0.118 : 0.112) * S);
        this._col(hc, nh++, h ? p.hair : p.skin);
      }
    }
    this.pedBox.count = nb; this.pedHead.count = nh;
    if (nb) { this.pedBox.instanceMatrix.needsUpdate = true; this.pedBox.instanceColor.needsUpdate = true; }
    if (nh) { this.pedHead.instanceMatrix.needsUpdate = true; this.pedHead.instanceColor.needsUpdate = true; }

    // trains
    const ta = this.trainMesh.instanceMatrix.array, tc = this.trainMesh.instanceColor.array;
    const ka = this.cabMesh.instanceMatrix.array, kc = this.cabMesh.instanceColor.array;
    const te = this.trainMesh.geometry.attributes.ends, ke = this.cabMesh.geometry.attributes.ends;
    let nt = 0, nk = 0, nb1 = 0, nb2 = 0;
    for (const t of this.trains) {
      if (!t.on) continue;
      const cl = t.clen, ls = cl / TRAIN_CAR, b = BOGIE * ls, end = t.ended ? t.E : Infinity;     // (the 20 m model is scaled along the track to the length of the cars of this formation)
      for (let k = 0; k < t.ncars; k++) {
        const m = t.T - (k + 0.5) * cl;                                    // its middle
        if (m - cl * 0.5 - 1 > end) continue;                              // gone from sight …
        if (m + cl * 0.5 + 1 < t.B) break;                                 // … or not yet to be seen
        this._onRails(t, m + b); const fx = this._sx, fy = this._sy, fz = this._sz;
        this._onRails(t, m - b);
        let hx = fx - this._sx, hz = fz - this._sz; const l = len2(hx, hz) || 1, pit = (fy - this._sy) / l, pl = 1 / Math.sqrt(1 + pit * pit);
        hx /= l; hz /= l;
        const x = (fx + this._sx) / 2 - bx, y = (fy + this._sy) / 2, z = (fz + this._sz) / 2 - bz;
        if (t.kind) {                                                    // on a beam or in a guideway
          const M = t.kind === 1 ? this.beamMesh : this.wayMesh, q = t.kind === 1 ? nb1++ : nb2++, l1 = cl / M.base, E = M.geometry.attributes.ends.array;
          wm(M.instanceMatrix.array, q * 16, x, y, z, hx, hz, -pit * pl, pl, 1, 1, l1); E[q * 2] = Math.max((t.B - m) / l1, -13); E[q * 2 + 1] = Math.min((end - m) / l1, 13);
          this._col(M.instanceColor.array, q, t.col); continue;
        }
        const z0 = Math.max((t.B - m) / ls, -13), z1 = Math.min((end - m) / ls, 13);     // the ends of the track, seen from the car
        wm(ta, nt * 16, x, y, z, hx, hz, -pit * pl, pl, 1, 1, ls); te.array[nt * 2] = z0; te.array[nt * 2 + 1] = z1;
        this._col(tc, nt++, t.col);
        if (k === 0) { wm(ka, nk * 16, x, y, z, hx, hz, -pit * pl, pl, 1, 1, ls); ke.array[nk * 2] = z0; ke.array[nk * 2 + 1] = z1; this._col(kc, nk++, t.col); }
        if (k === t.ncars - 1) { wm(ka, nk * 16, x, y, z, -hx, -hz, pit * pl, pl, 1, 1, ls); ke.array[nk * 2] = -z1; ke.array[nk * 2 + 1] = -z0; this._col(kc, nk++, t.col); }
      }
    }
    this.trainMesh.count = nt; this.cabMesh.count = nk; this.beamMesh.count = nb1; this.wayMesh.count = nb2;
    for (const m of [this.beamMesh, this.wayMesh]) if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.ends.needsUpdate = true; }
    if (nt) { this.trainMesh.instanceMatrix.needsUpdate = true; this.trainMesh.instanceColor.needsUpdate = true; te.needsUpdate = true; }
    if (nk) { this.cabMesh.instanceMatrix.needsUpdate = true; this.cabMesh.instanceColor.needsUpdate = true; ke.needsUpdate = true; }
  }

  _col(arr, idx, col) { const o = idx * 3; arr[o] = col[0]; arr[o + 1] = col[1]; arr[o + 2] = col[2]; }
}
