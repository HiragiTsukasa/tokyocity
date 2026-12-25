// レインボーブリッジ between its anchorages. The survey model keeps the towers, their foundations and the main cables; all the rest is built from the published
// scan of the western part (sheets 09LD3843 and 09LD3833, s < -232): cross-section, nodes of the trusses, promenade, platforms around the tower legs, stair towers. The eastern
// part is not published: its mirror image, with the spacing of the hangers of the survey model. Offsets o: north negative; s: along the bridge, 0 near the middle of the main span.
import { beam, rod, chord, wall, strip, stations, lerp, quadOut } from './kit.mjs';
const OA = -13.9, OB = 15.2, TOWERS = [-278.25, 291.4]; export const AX = .65, SM = 6.58; // truss planes, middle of the towers; axis between the trusses, middle between the towers
// nodes of the trusses: hangers of the survey model, upper chord where the first entry is 1
export const side = [-390.6, -379.4, -368.1, -357.6, -347, -336.4, -325.9, -314.9, -303.8, -293.3], east = [306.1, 317, 327.8, 338.9, 349.7, 360.9, 371.8, 382.1, 393.9, 404.3];
const main = [-275.9, ...Array.from({ length: 55 }, (_, k) => -263.2 + 9.99 * k), 288.8];
const YU = 1.72, YL = 10.62; // axes of the chords below the upper roadway (truss 8.9 m high)
const road = [-11.25, 12.55]; // roadway of the lower deck; the promenade reaches from 11.9 to 14.15 m from the axis
export function rainbow(h, { P, keep, profile }) {
  const { B, F, W, C } = h, s0 = side[0], s1 = east[9], long = w => Math.max(...w.P.map(p => p[0])) - Math.min(...w.P.map(p => p[0])) > 600;
  const up = profile(W, w => w.c === 'motorway' && long(w), { win: 14, s0: -400, s1: 420 }).y, lo = profile(W, w => (w.c === 'rail' || w.c === 'road') && long(w), { win: 14, s0: -400, s1: 420 }).y, cab = h.cableAt;
  keep(B, F, 'deck', () => false); keep(B, F, 'roof', () => false); keep(B, F, 'pier', r => r.y1 < 10); keep(B, F, 'superstructure', r => r.H > 100 || r.y0 > 110); keep(B, F, 'cable', r => r.L > 100); // towers with their cross beam, foundations, main cables
  const st = P(B, 'superstructure', 'steel', C.super, 'photo'), ca = P(B, 'cable', 'cable', C.cable, 'photo'), dk = P(B, 'deck', 'steel', C.side), rail = P(B, 'railing', 'steel', '#aeb6b4', 'assumed'), S = stations(s0, s1, 10), S2 = stations(s0, s1, 20), O = (e, v) => AX + e * v;
  B.rigid = true; // measured: not bent onto the lines afterwards
  // ---- decks
  wall(dk, F, S, s => up(s) - .001, s => up(s) - 1.1, -11.05, 12.35, { roof: false }); strip(P(B, 'top', 'asphalt', C.top), F, S, up, -11.05, 12.35);
  for (const [a, b, t] of [[-11.05, -10.75, .9], [12.05, 12.35, .9], [-.6, -.3, 1.05], [1.6, 1.9, 1.05]]) wall(dk, F, S2, s => up(s) + t, up, a, b, { under: false }); // parapets, and the two at the central gap
  for (const [a, b] of [[-14.4, -11.05], [12.35, 15.7]]) wall(dk, F, S2, s => up(s) - 1.12, s => up(s) - 1.2, a, b); // plate between deck and truss
  wall(dk, F, S, s => lo(s) - .001, s => lo(s) - .9, ...road, { roof: false }); strip(P(B, 'top', 'asphalt', C.top), F, S, lo, ...road);
  // ---- trusses: Warren without posts
  const U = s => up(s) - YU, L = s => up(s) - YL, runs = [[side, 0], [main, 0], [east, 1]];
  for (const o of [OA, OB]) for (const [N, first] of runs) { const top = N.filter((_, i) => (i + first) % 2 === 1), low = N.filter((_, i) => (i + first) % 2 === 0), a = N === main ? N[1] : N[0], b = N === main ? N[N.length - 2] : N[N.length - 1];
    chord(st, stations(a, b, 10).map(s => F.at(s, o, U(s))), 1.05, .95); chord(st, stations(low[0], low[low.length - 1], 10).map(s => F.at(s, o, L(s))), 1.15, .95);
    for (let i = 0; i + 1 < N.length; i++) { const t = (i + first) % 2 === 1, p = N[i], q = N[i + 1]; beam(st, F.at(p, o, t ? U(p) - .3 : L(p) + .3), F.at(q, o, t ? L(q) + .3 : U(q) - .3), .85, .5, false); }
    const e = o < 0 ? -1 : 1, bar = (a, b, v0, v1) => wall(st, F, [a, b], s => up(s) - 5.58, s => up(s) - 5.72, Math.min(o - e * v0, o - e * v1), Math.max(o - e * v0, o - e * v1), { ends: false });
    for (const s of top) bar(Math.max(N[0], s - 4.5), Math.min(N[N.length - 1], s + 4.5), -.42, .42); for (const s of low) bar(Math.max(N[0], s - 5.7), Math.min(N[N.length - 1], s + 5.7), .65, 1.35); // struts at half height: in the plane of the truss around the upper nodes, beside it around the lower ones
    wall(st, F, stations(low[0], low[low.length - 1], 20), s => up(s) - 10.25, s => up(s) - 10.33, Math.min(o + e * .65, o + e * 1.55), Math.max(o + e * .65, o + e * 1.55)); } // catwalk outside the lower chord
  for (const [N] of runs) for (const s of N) { const yb = lo(s) - .85, yc = L(s) - .3; beam(st, F.at(s, OA, (yb + yc) / 2), F.at(s, OB, (yb + yc) / 2), .5, Math.max(.8, yb - yc), false); beam(st, F.at(s, OA, up(s) - 1.9), F.at(s, OB, up(s) - 1.9), .5, 1.6, false); }
  // ---- hangers at every node of the upper and lower chord
  for (const o of [OA, OB]) for (const [N] of runs) for (const s of N) { if (N === main && (s < -270 || s > 280)) continue; const y = cab(s, o); if (y && y > U(s) + 1.5) rod(ca, F.at(s, o, U(s)), F.at(s, o, y), .09, 3); }
  // ---- promenade on both sides: strip inside the truss, platform around the tower leg, strip
  const K = '#94938c', wt = P(B, 'top', 'asphalt', K), flat = TOWERS.map((t, i) => { const c = i ? 2 * SM + 279.05 : -279.05; return [c, lo(c) + .22]; });
  const yw = s => { for (const [c, y] of flat) { const d = Math.abs(s - c); if (d <= 7.6) return y; if (d < 15) return lerp(y, lo(s) + .2, (d - 7.6) / 7.4); } return lo(s) + .2; };
  const X = (i, u) => i ? 2 * SM + 279.05 - u : -279.05 + u; // u: along the bridge from the middle of the platform, towards the main span
  const cut = [[s0, X(0, -5)], [X(0, 4.85), X(1, 4.85)], [X(1, -5), s1]], open = [[X(0, -7.6), X(0, -5)], [X(0, 4.85), X(0, 7.5)], [X(1, 7.5), X(1, 4.85)], [X(1, -5), X(1, -7.6)]];
  const fence = (e, v, T, y, hh, bars, step) => { const n = Math.max(1, Math.round((T[T.length - 1] - T[0]) / step)); for (let i = 0; i <= n; i++) { const s = lerp(T[0], T[T.length - 1], i / n); rod(rail, F.at(s, O(e, v), y(s)), F.at(s, O(e, v), y(s) + hh), .045, 3); } for (const b of bars) chord(rail, T.map(s => F.at(s, O(e, v), y(s) + b)), .05, .07, false); };
  const along = (a, b) => [...new Set([a, ...S2.filter(s => s > a + 1 && s < b - 1), ...flat.flatMap(([c]) => [c - 15, c - 7.6, c + 7.6, c + 15]).filter(s => s > a + .5 && s < b - .5), b])].sort((p, q) => p - q);
  for (const e of [-1, 1]) { const R = v => [Math.min(O(e, v[0]), O(e, v[1])), Math.max(O(e, v[0]), O(e, v[1]))];
    for (const [a, b] of cut) { const T = along(a, b); wall(dk, F, T, s => yw(s) - .001, s => lo(s) - .5, ...R([11.9, 14.15]), { roof: false }); strip(wt, F, T, yw, ...R([11.9, 14.15])); wall(dk, F, T, s => yw(s) + .22, s => yw(s), ...R([11.75, 11.98]), { under: false }); fence(e, 11.86, T, s => yw(s) + .2, .85, [.45, .85], 3.33); for (const q of [a, b]) if (q > s0 + 1 && q < s1 - 1) for (const t of [.45, 1.05]) beam(rail, F.at(q, O(e, 11.9), yw(q) + t), F.at(q, O(e, 13.65), yw(q) + t), .05, .07, false);
      // outer railing, open where the way leads out to the platform
      let c = a; for (const [p, q] of [...open.filter(([p, q]) => p >= a - .1 && q <= b + .1), [b, b]]) { if (p - c > 1) fence(e, 13.65, along(c, p), yw, 1.3, [.3, .65, 1, 1.3], 3.33); c = q; } }
    // platforms: pairs [outer edge, inner edge] around the leg
    const G = [[[-7.6, 14.05], [-5, 14.05]], [[-7.6, 15.55], [-4.9, 15.55]], [[-7.6, 18.25], [-3.3, 17.15]], [[-3.8, 22.15], [-2, 18.6]], [[4, 22.15], [1.5, 18.6]], [[7.45, 18.65], [3, 17.95]], [[7.5, 16.25], [4.8, 16.25]], [[7.5, 14.05], [4.8, 14.05]]];
    flat.forEach(([, y], i) => { const at = (q, d) => F.at(X(i, q[0]), O(e, q[1]), y + d), c = F.at(X(i, 0), O(e, 16.5), y); for (let k = 0; k + 1 < G.length; k++) { const [a, b] = G[k], [p, q] = G[k + 1]; quadOut(wt, at(a, 0), at(p, 0), at(q, 0), at(b, 0), [0, 1, 0]); quadOut(dk, at(a, -.4), at(p, -.4), at(q, -.4), at(b, -.4), [0, -1, 0]);
        for (const [u, v, out] of [[a, p, 1], [b, q, -1]]) { const A = at(u, 0), D = at(v, 0), n = [(A[0] + D[0]) / 2 - c[0], 0, (A[2] + D[2]) / 2 - c[2]].map(t => t * out); quadOut(dk, at(u, -.4), at(v, -.4), D, A, n); if (out < 0 && k >= 2 && k <= 4) continue; const len = Math.hypot(A[0] - D[0], A[2] - D[2]), m = Math.max(1, Math.round(len / 1.8)); for (let j = 0; j <= m; j++) { const z = t => lerp(A[t], D[t], j / m); rod(rail, [z(0), y, z(2)], [z(0), y + 1.3, z(2)], .045, 3); } for (const t of [.3, .65, 1, 1.3]) beam(rail, at(u, t), at(v, t), .05, .07, false); } }
      // brackets below the platform
      for (const u of [-3, 0, 3]) beam(st, F.at(X(i, u), O(e, 16), y - .75), F.at(X(i, u), O(e, 21.6), y - .55), .3, .6); });
    // stair towers between the decks beside the ends of the side spans: open steelwork, floors at the measured heights
    flat.forEach(([, y0], i) => { const q = u => i ? 2 * SM - u : u, y = d => y0 + d, box = (a, b, v0, v1, d) => { const [m, n] = [q(a), q(b)].sort((p, r) => p - r); wall(rail, F, [m, n], () => y(d), () => y(d - .1), ...R([v0, v1])); for (const v of [v0, v1]) for (const t of [.55, 1.1]) beam(rail, F.at(m, O(e, v), y(d + t)), F.at(n, O(e, v), y(d + t)), .04, .05, false); };
      for (const u of [-297.4, -292.2, -287]) for (const v of [15.3, 18.9]) beam(st, F.at(q(u), O(e, v), y(-5.6)), F.at(q(u), O(e, v), y(u < -290 ? 7.5 : 5.4)), .22, .22, false, [F.dx, 0, F.dz]);
      box(-296.6, -290, 18.2, 19.4, -5.4); box(-298, -288, 16.2, 19.2, -3.35); box(-297.4, -294, 15.2, 18.9, -1); box(-297.4, -290.6, 16.3, 18.9, 1.4); box(-290.7, -286.9, 14.7, 19.2, 4.35); box(-296, -294.2, 15.2, 18.9, 6.7); box(-295.2, -290.4, 14.7, 18.9, 7.5);
      for (const [a, b, d0, d1, v] of [[-294, -290.6, -3.35, -1, 17.8], [-294, -290.7, -1, 1.4, 16], [-294.4, -290.7, 1.4, 4.35, 17.8], [-290.7, -294.2, 4.35, 6.7, 16]]) { const o = O(e, v); beam(rail, F.at(q(a), o, y(d0) - .05), F.at(q(b), o, y(d1) - .05), .8, .14); for (const t of [-.42, .42]) beam(rail, F.at(q(a), o + t, y(d0) + .95), F.at(q(b), o + t, y(d1) + .95), .04, .05, false); } }); }
  B.measured = (B.measured || []).filter(t => !/truss|deck/i.test(t)); B.measured.push('scan of the western part: truss planes 29.1 m apart, chords 8.9 m apart, nodes, both decks, plate beside the upper deck, promenade 2.2 m wide with barrier and railing, platforms around the tower legs, floors of the stair towers', 'hangers: spacing of the survey model');
  B.assumed = (B.assumed || []).filter(t => !/truss|hanger/i.test(t)); B.assumed.push('eastern part of trusses, promenade, platforms and stair towers: mirror image of the western part (scan not published)', 'depth of members and plates, bars of the railings, flights of the stair towers, colour of the promenade'); }
