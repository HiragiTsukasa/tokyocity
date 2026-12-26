// Railway signals, where the map has one. OpenStreetMap holds 113 points railway=signal in and around Tokyo (26 Dec 2026), a small
// part of the real ones: the game builds those that are light signals on an open track of the map, at their real places, and
// none anywhere else (no file says where the others stand, and lines with cab signals have hardly any). What the map does not say
// is built in the commonest form: three lamps, on a mast to the left of the travel it governs.
//
//   buildSignals(pen, cell, ink)   writes them into the part of the mesh 'elevated' that is drawn from near by (js/spans.js calls it)
//
// The table below is made by .github/dev-tools/structures/shapes/signals/mk_signals.py from the points of the map and the lines of
// their tracks. © OpenStreetMap contributors, Open Database License 1.0 (a derived database, as the other map-based files of the game).
// A record: [x, z, heading, side, off, lamps, kind]
//   x, z      world metres (js/geo.js): on the line of its track, or (off > 0) where the mast itself stands, off metres from that line
//   heading   compass degrees of the travel that the signal governs (0 north, 90 east); -1: not known
//   side      -1 left of that travel, 1 right, 0 over the track on an arm
//   lamps     from the top: 3 = green, yellow, red; 4 = yellow, red, yellow, green; 14 = yellow, yellow, red, green;
//             5 = yellow, yellow, red, yellow, green; 0 = the map does not say (built with three)
//   kind      0 main signal, 1 repeater (three white lamps in a disc); + 256: heading or side by the rule of running on the left
// No three.js, no DOM, no clock, no random numbers: it runs with the cell builder.

const BESIDE = 2.35;      // a mast stands this far from the middle of its track (m): the loading gauge and half a mast
const CLEAR = 1.95;       // and no nearer than this to the middle of any other track
const ROWS = { 3: 'GYR', 4: 'YRYG', 14: 'YYRG', 5: 'YYRYG', 0: 'GYR' };

// the nearest point of a track of the cell that lies in the open: { d, x, z, ux, uz, y, rd }
function trackAt(cell, x, z, reach, not) {
  let best = null;
  for (const rd of cell.roads) {
    if ((rd.cls !== 'rail' && rd.cls !== 'transit') || rd.tunnel || rd === not) continue;
    const L = rd.line, p = L ? L.pts : rd.pts, ys = L ? L.y : rd.ey;
    if (!p || !ys) continue;
    for (let i = 0, k = 0; i + 3 < p.length; i += 2, k++) {
      const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l2 = ex * ex + ez * ez;
      if (l2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), px = ax + ex * t, pz = az + ez * t, d = Math.hypot(x - px, z - pz);
      if (d > reach || (best && d >= best.d)) continue;
      const l = Math.sqrt(l2), y = ys[k] + (ys[k + 1] - ys[k]) * t;
      if (y === y) best = { d, x: px, z: pz, ux: ex / l, uz: ez / l, y, rd };
    }
  }
  return best;
}

/**
 * The signals of the map that stand in the cell. pen: a writer with ink(colour, k), face(points, nx, ny, nz), both(…), bar(a, b, w, h,
 * faces) (the Pen of js/spans.js); ink: { pole, board, dark, green, white, plate } colours for it. Returns how many were built.
 */
export function buildSignals(pen, cell, ink) {
  let n = 0;
  for (const s of SIGNALS) {
    if (s[0] < cell.x0 || s[0] >= cell.x1 || s[1] < cell.z0 || s[1] >= cell.z1) continue;
    const T = trackAt(cell, s[0], s[1], s[4] ? s[4] + 2.5 : 2.5, null);
    if (!T) continue;
    // the travel it governs, along the track as the game has it
    let dx = T.ux, dz = T.uz;
    if (s[2] >= 0) { const a = s[2] * Math.PI / 180; if (Math.sin(a) * dx - Math.cos(a) * dz < 0) { dx = -dx; dz = -dz; } }
    const rx = -dz, rz = dx, side = s[3] || -1;                      // (to the right of the travel)
    // where the mast stands: where the map has it, else beside its track and clear of the others
    let mx = s[0], mz = s[1], y = T.y;
    if (!s[4]) {
      let tx = T.x, tz = T.z, not = T.rd;
      for (let k = 0; k < 4; k++) {
        mx = tx + rx * side * BESIDE; mz = tz + rz * side * BESIDE;
        const o = trackAt(cell, mx, mz, CLEAR, not);
        if (!o) break;
        tx = o.x; tz = o.z; not = o.rd;
      }
    }
    const over = s[3] === 0, top = y + (over ? 6.9 : 5.5), hy = over ? 6.15 : 4.75;
    pen.ink(ink.pole, 0.9); pen.bar([mx, y - 0.4, mz], [mx, top, mz], 0.17, 0.17, 5);
    // the head: beside the mast on the side of the track, or over the track on an arm; it looks at the train that comes
    let hx = mx - dx * 0.16, hz = mz - dz * 0.16;
    if (over) {
      const ax = T.x + rx * side * 1.25, az = T.z + rz * side * 1.25;
      pen.bar([mx, top - 0.2, mz], [ax, top - 0.2, az], 0.14, 0.2, 7);
      pen.bar([ax, y + hy + 0.3, az], [ax, top - 0.2, az], 0.08, 0.08, 1);
      hx = ax - dx * 0.1; hz = az - dz * 0.1;
    }
    const row = s[6] & 1 ? 'WWW' : ROWS[s[5]] || ROWS[0], m = row.length, P = 0.27, H = m * P + 0.2, hw = s[6] & 1 ? 0.31 : 0.21, cy = y + hy;
    const at = (o, v, f) => [hx + rx * o - dx * f, cy + v, hz + rz * o - dz * f];
    pen.ink(ink.board, 1);
    if (s[6] & 1) { const Q = []; for (let i = 0; i < 8; i++) { const a = Math.PI * (i + 0.5) / 4; Q.push(at(Math.cos(a) * hw, Math.sin(a) * hw, 0)); } pen.both(Q, -dx, 0, -dz); }
    else {
      pen.both([at(-hw, -H / 2, 0), at(hw, -H / 2, 0), at(hw, H / 2, 0), at(-hw, H / 2, 0)], -dx, 0, -dz);
      // the case of the lamps behind the board
      const w = hw - 0.05, h = H / 2 - 0.04, B = -0.2;
      pen.face([at(-w, -h, B), at(w, -h, B), at(w, h, B), at(-w, h, B)], dx, 0, dz);
      pen.face([at(-w, -h, 0), at(-w, -h, B), at(-w, h, B), at(-w, h, 0)], -rx, 0, -rz); pen.face([at(w, -h, 0), at(w, -h, B), at(w, h, B), at(w, h, 0)], rx, 0, rz);
      pen.face([at(-w, h, 0), at(w, h, 0), at(w, h, B), at(-w, h, B)], 0, 1, 0); pen.face([at(-w, -h, 0), at(w, -h, 0), at(w, -h, B), at(-w, -h, B)], 0, -1, 0);
    }
    const lit = s[6] & 1 ? -1 : row.lastIndexOf('G');
    for (let i = 0; i < m; i++) {
      const v = ((m - 1) / 2 - i) * (s[6] & 1 ? 0.19 : P), r = s[6] & 1 ? 0.05 : 0.07, Q = [];
      for (let j = 0; j < 6; j++) { const a = Math.PI * j / 3; Q.push(at(Math.cos(a) * r, v + Math.sin(a) * r, 0.012)); }
      pen.ink(s[6] & 1 ? ink.white : i === lit ? ink.green : ink.dark, 1); pen.face(Q, -dx, 0, -dz);
      if (!(s[6] & 1)) { pen.ink(ink.board, 1); pen.both([at(-0.085, v + 0.085, 0), at(0.085, v + 0.085, 0), at(0.075, v + 0.06, 0.17), at(-0.075, v + 0.06, 0.17)], 0, 1, 0); }     // its hood
    }
    if (!over) { pen.ink(ink.plate, 1); pen.face([at(-0.13, -H / 2 - 0.3, 0.012), at(0.13, -H / 2 - 0.3, 0.012), at(0.13, -H / 2 - 0.1, 0.012), at(-0.13, -H / 2 - 0.1, 0.012)], -dx, 0, -dz); }   // its number plate
    n++;
  }
  return n;
}

export const SIGNALS = [
  [-6577.7, 16843.4, 44, -1, 0, 0, 256],
  [-7482.8, 16699.0, 339, -1, 2.3, 0, 256],
  [-5985.8, 16474.9, 37, 1, 3.3, 0, 0],
  [-5989.5, 16472.6, 37, -1, 0, 0, 256],
  [-6201.9, 16460.1, -1, -1, 0, 0, 256],
  [-5929.9, 16387.2, 38, -1, 0, 0, 256],
  [-4988.4, 16213.0, 282, -1, 0, 0, 256],
  [-4256.3, 16181.6, 266, -1, 1.5, 0, 0],
  [-3035.2, 16049.3, 269, -1, 1.4, 0, 0],
  [-3036.1, 16043.7, 90, -1, 0, 0, 256],
  [-24453.8, 10271.8, 212, -1, 2.6, 0, 256],
  [-3489.1, 10193.4, 207, -1, 0, 0, 256],
  [-24338.8, 10031.3, 26, -1, 2.4, 0, 256],
  [-24254.1, 9882.3, 206, -1, 5.2, 0, 256],
  [-24164.6, 9583.9, 11, -1, 3.0, 0, 256],
  [-24139.1, 9465.9, 188, -1, 1.8, 0, 256],
  [-23998.7, 9093.1, 215, -1, 4.7, 0, 256],
  [-23607.7, 8720.1, 226, -1, 2.6, 0, 256],
  [-23613.9, 8713.2, 226, -1, 2.2, 0, 256],
  [-23617.7, 8709.9, 226, -1, 2.3, 0, 256],
  [-23621.0, 8706.4, 46, -1, 2.4, 0, 256],
  [-23415.7, 8517.9, 40, -1, 1.5, 0, 256],
  [-23417.6, 8516.3, 229, -1, 2.6, 0, 256],
  [-23390.9, 8505.4, 226, -1, 1.7, 0, 256],
  [-23414.2, 8491.9, 52, -1, 4.2, 0, 256],
  [-23404.0, 8491.9, 231, -1, 2.1, 0, 256],
  [-17849.3, 6582.6, 25, -1, 2.0, 0, 256],
  [-17853.7, 6580.6, 209, -1, 3.0, 0, 256],
  [-17808.0, 6531.3, 208, -1, 2.0, 0, 256],
  [-17815.0, 6527.5, 28, -1, 2.0, 0, 256],
  [-34865.9, 2375.6, 232, 0, 0, 0, 0],
  [-13938.6, 1209.2, 285, -1, 0, 0, 256],
  [-14166.6, 1164.9, 96, -1, 0, 0, 256],
  [-33867.7, 392.0, 202, -1, 0, 0, 256],
  [-31098.4, -1537.5, 347, -1, 0, 0, 0],
  [5985.9, -2384.4, 345, -1, 0, 3, 0],
  [-13153.1, -2592.2, 92, -1, 0, 0, 0],
  [-13297.3, -2597.4, 88, -1, 0, 0, 0],
  [-12861.7, -2599.8, 88, 1, 0, 0, 0],
  [5525.5, -3214.7, 113, -1, 0, 3, 0],
  [5416.5, -3258.1, 294, -1, 0, 3, 0],
  [5139.9, -3381.2, 114, -1, 0, 3, 0],
  [3939.3, -7011.8, 256, 1, 0, 3, 0],
  [3929.5, -7015.5, 80, -1, 0, 3, 0],
  [3411.2, -7280.4, 171, 1, 0, 14, 0],
  [3419.4, -7281.2, 175, 1, 0, 14, 0],
  [-28923.8, -8045.7, -1, -1, 0, 0, 256],
  [-28961.6, -8066.5, 299, -1, 0, 0, 256],
  [-29165.9, -8190.6, 135, -1, 0, 0, 256],
  [-31389.4, -9965.0, 13, -1, 0, 0, 256],
  [-31393.1, -9966.5, 34, -1, 0, 0, 256],
  [-31363.2, -10009.5, 215, -1, 0, 0, 256],
  [-22283.9, -10061.6, 111, -1, 0, 0, 256],
  [-31338.9, -10065.7, 38, -1, 0, 0, 256],
  [-31343.8, -10070.3, 42, -1, 0, 0, 256],
  [-31346.9, -10072.8, 40, -1, 0, 0, 256],
  [-31351.6, -10076.9, 46, -1, 0, 0, 256],
  [-31354.0, -10079.6, 47, -1, 0, 0, 256],
  [-31359.1, -10083.7, 48, -1, 0, 0, 256],
  [-22502.3, -10134.7, 107, -1, 0, 0, 256],
  [-22788.7, -10220.0, 290, -1, 0, 0, 256],
  [-22811.6, -10236.6, 107, -1, 0, 0, 256],
  [-31211.9, -10250.1, 34, -1, 0, 0, 256],
  [-31211.5, -10250.8, 214, -1, 0, 0, 256],
  [-23097.1, -10329.4, 109, -1, 0, 0, 256],
  [-23235.1, -10374.0, 289, -1, 0, 0, 256],
  [-31048.7, -10462.2, -1, -1, 0, 0, 256],
  [-23926.6, -10608.5, 289, -1, 0, 0, 256],
  [-42194.2, -10621.2, 309, -1, 0, 3, 0],
  [-30802.7, -10625.1, 69, -1, 0, 0, 256],
  [-30792.0, -10628.9, 252, -1, 0, 0, 256],
  [-23994.0, -10633.6, 108, -1, 0, 0, 256],
  [-42355.8, -10729.4, 119, -1, 0, 3, 0],
  [-24282.4, -10731.6, 109, -1, 0, 0, 256],
  [-24302.8, -10734.7, 289, -1, 0, 0, 256],
  [-24703.1, -10848.3, 32, -1, 0, 0, 257],
  [-29490.6, -10897.0, 237, -1, 0, 0, 256],
  [-29501.6, -10898.6, 238, -1, 0, 0, 256],
  [-24926.6, -10919.5, 128, -1, 0, 0, 256],
  [-26915.6, -11029.5, 266, -1, 0, 0, 256],
  [-26732.6, -11108.7, 48, -1, 0, 0, 256],
  [-26691.8, -11144.3, 218, -1, 0, 0, 256],
  [-27230.9, -11186.7, 310, -1, 0, 0, 256],
  [1781.0, -11364.0, 195, -1, 0, 4, 0],
  [1777.5, -11364.9, 196, 1, 0, 3, 0],
  [-27540.3, -11436.5, 310, -1, 0, 0, 256],
  [-27589.6, -11482.1, 129, -1, 0, 0, 256],
  [-27765.0, -11619.2, 309, -1, 0, 0, 256],
  [-27761.1, -11621.1, 129, -1, 0, 0, 256],
  [1849.8, -11621.7, 17, 1, 0, 3, 0],
  [1846.3, -11622.7, 17, -1, 0, 3, 0],
  [-28076.7, -11870.1, -1, -1, 0, 0, 256],
  [-28074.2, -11872.8, -1, -1, 0, 0, 256],
  [-28069.8, -11876.9, 312, -1, 0, 0, 256],
  [-28266.2, -12021.9, -1, -1, 0, 0, 256],
  [-28260.5, -12024.5, -1, -1, 0, 0, 256],
  [13509.5, -14180.7, 13, -1, 0, 0, 0],
  [13516.3, -14192.9, 13, 0, 0, 0, 0],
  [13530.4, -14237.1, 13, 0, 0, 0, 0],
];
